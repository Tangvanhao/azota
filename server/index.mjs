import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const PORT = Number(process.env.PORT || 3001);
const CAPACITY_TARGET = Number(process.env.AZOTA_CAPACITY || 1000);
const MAX_SSE_CONNECTIONS = Number(process.env.AZOTA_MAX_CONNECTIONS || 2000);
const MAX_SESSIONS = Number(process.env.AZOTA_MAX_SESSIONS || 5000);
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const SSE_BACKPRESSURE_LIMIT = 64 * 1024; // 64KB per slow client
const MAX_SUBMISSIONS_IN_SNAPSHOT = 100;
const MAX_PRESENCE_IN_SSE = 60;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg']);

// ==================== IN-MEMORY STATE & O(1) INDEXES ====================
let state = {
  initialized: false,
  exams: [],
  folders: [],
  submissions: [],
  accounts: [],
  updatedAt: new Date().toISOString(),
};

const accountsById = new Map();
const accountsByEmail = new Map();
const accountsByPhone = new Map();
const examsById = new Map();
const submissionsById = new Map();

// Active authenticated sessions: token -> { token, userId, role, fullName, createdAt, lastActiveAt }
const authSessions = new Map();

// Live exam proctoring presence: sessionId -> info
const livePresence = new Map();

// Connected SSE clients partitioned by role for O(teachers) proctoring/submission broadcasts
const teacherClients = new Set();
const studentClients = new Set();
const allClients = new Set();

// Runtime telemetry
const metrics = {
  startedAt: Date.now(),
  peakOnline: 0,
  peakLoggedIn: 0,
  totalLogins: 0,
  totalRequests: 0,
  backpressureDrops: 0,
};

// ==================== PASSWORD HASHING (NON-BLOCKING SCRYPT) ====================
function hashPasswordSync(password) {
  const salt = crypto.randomBytes(12).toString('hex');
  const derived = crypto.scryptSync(password, salt, 32).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function hashPasswordAsync(password) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(12).toString('hex');
    crypto.scrypt(password, salt, 32, (err, derived) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt}$${derived.toString('hex')}`);
    });
  });
}

function verifyPasswordAsync(password, stored) {
  return new Promise((resolve) => {
    if (!stored || typeof stored !== 'string') return resolve(false);
    if (!stored.startsWith('scrypt$')) {
      // Legacy plaintext fallback (migrated on login)
      return resolve(stored === password);
    }
    const parts = stored.split('$');
    if (parts.length !== 3) return resolve(false);
    const [, salt, hashHex] = parts;
    crypto.scrypt(password, salt, 32, (err, derived) => {
      if (err) return resolve(false);
      const expected = Buffer.from(hashHex, 'hex');
      if (expected.length !== derived.length) return resolve(false);
      resolve(crypto.timingSafeEqual(expected, derived));
    });
  });
}

function sanitizeAccount(acc) {
  if (!acc) return null;
  const { password: _pw, passwordHash: _ph, ...safe } = acc;
  return safe;
}

function rebuildIndexes() {
  accountsById.clear();
  accountsByEmail.clear();
  accountsByPhone.clear();
  examsById.clear();
  submissionsById.clear();

  for (const acc of state.accounts) {
    if (!acc || !acc.id) continue;
    // Migrate legacy plaintext password to scrypt hash in memory
    if (acc.password && !acc.passwordHash) {
      acc.passwordHash = acc.password.startsWith('scrypt$')
        ? acc.password
        : hashPasswordSync(acc.password);
      delete acc.password;
    }
    accountsById.set(acc.id, acc);
    if (acc.email) accountsByEmail.set(acc.email.trim().toLowerCase(), acc);
    if (acc.phone && acc.phone.trim()) accountsByPhone.set(acc.phone.trim(), acc);
  }
  for (const ex of state.exams) {
    if (ex && ex.id) examsById.set(ex.id, ex);
  }
  for (const sub of state.submissions) {
    if (sub && sub.id) submissionsById.set(sub.id, sub);
  }
}

function indexAccount(acc) {
  accountsById.set(acc.id, acc);
  if (acc.email) accountsByEmail.set(acc.email.trim().toLowerCase(), acc);
  if (acc.phone && acc.phone.trim()) accountsByPhone.set(acc.phone.trim(), acc);
}

// ==================== SESSION MANAGEMENT (SUPPORTS 1,000+ CONCURRENT LOGINS) ====================
function createAuthSession(account) {
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  authSessions.set(token, {
    token,
    userId: account.id,
    role: account.role,
    fullName: account.fullName,
    createdAt: now,
    lastActiveAt: now,
  });

  // Evict oldest sessions if exceeding MAX_SESSIONS
  if (authSessions.size > MAX_SESSIONS) {
    const excess = authSessions.size - MAX_SESSIONS;
    let removed = 0;
    for (const key of authSessions.keys()) {
      authSessions.delete(key);
      removed++;
      if (removed >= excess) break;
    }
  }

  metrics.totalLogins++;
  if (authSessions.size > metrics.peakLoggedIn) {
    metrics.peakLoggedIn = authSessions.size;
  }
  markClientsDirty();
  return token;
}

function getBearerToken(req, reqUrl) {
  const auth = req.headers.authorization || '';
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim();
  }
  return reqUrl?.searchParams.get('token') || '';
}

function resolveSession(token) {
  if (!token) return null;
  const sess = authSessions.get(token);
  if (!sess) return null;
  const now = Date.now();
  if (now - sess.lastActiveAt > SESSION_TTL_MS) {
    authSessions.delete(token);
    return null;
  }
  sess.lastActiveAt = now;
  return sess;
}

// ==================== NON-BLOCKING ATOMIC DISK PERSISTENCE ====================
function ensureDataDirSync() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStoreFromDisk() {
  try {
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        state = {
          initialized: Boolean(parsed.initialized),
          exams: Array.isArray(parsed.exams) ? parsed.exams : [],
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch (err) {
    console.error('[AzotaSync] Failed to read store.json:', err.message);
  }
  rebuildIndexes();
}

let saveTimer = null;
let saveInFlight = false;
let savePending = false;

async function flushSaveToDisk() {
  if (saveInFlight) {
    savePending = true;
    return;
  }
  saveInFlight = true;
  savePending = false;
  try {
    await fsp.mkdir(DATA_DIR, { recursive: true });
    const tmpFile = `${STORE_FILE}.tmp`;
    // Compact JSON is ~40% smaller and much faster to serialize than pretty-printed JSON
    const serialized = JSON.stringify(state);
    await fsp.writeFile(tmpFile, serialized, 'utf-8');
    await fsp.rename(tmpFile, STORE_FILE);
  } catch (err) {
    console.error('[AzotaSync] Failed to persist store.json:', err.message);
  } finally {
    saveInFlight = false;
    if (savePending) {
      scheduleSave();
    }
  }
}

function scheduleSave() {
  state.updatedAt = new Date().toISOString();
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    flushSaveToDisk();
  }, 1000);
}

// ==================== COALESCED / SCALABLE SSE ENGINE ====================
function getActivePresenceList() {
  const now = Date.now();
  const active = [];
  for (const [sid, info] of livePresence.entries()) {
    if (now - info.lastSeen > 35000) {
      livePresence.delete(sid);
    } else {
      active.push(info);
    }
  }
  return active;
}

function getClientStats() {
  const total = allClients.size;
  if (total > metrics.peakOnline) metrics.peakOnline = total;
  return {
    total,
    teachers: teacherClients.size,
    students: studentClients.size,
    loggedInUsers: authSessions.size,
    activeSessions: livePresence.size,
    capacity: CAPACITY_TARGET,
    peakOnline: metrics.peakOnline,
  };
}

function removeClient(client) {
  if (!allClients.has(client)) return;
  allClients.delete(client);
  teacherClients.delete(client);
  studentClients.delete(client);
  markClientsDirty();
}

function safeWriteSSE(client, chunk) {
  const res = client.res;
  if (res.writableEnded || res.destroyed) {
    removeClient(client);
    return false;
  }
  if (res.writableLength > SSE_BACKPRESSURE_LIMIT) {
    // Drop severely backed-up slow client to protect server RAM
    metrics.backpressureDrops++;
    try {
      res.destroy();
    } catch {}
    removeClient(client);
    return false;
  }
  try {
    res.write(chunk);
    return true;
  } catch {
    removeClient(client);
    return false;
  }
}

function broadcastToSet(targetSet, eventName, payload) {
  if (targetSet.size === 0) return;
  const chunk = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of targetSet) {
    safeWriteSSE(client, chunk);
  }
}

function broadcastAll(eventName, payload) {
  broadcastToSet(allClients, eventName, payload);
}

function broadcastTeachers(eventName, payload) {
  broadcastToSet(teacherClients, eventName, payload);
}

// Coalesce high-frequency updates so 1,000 simultaneous logins / heartbeats never cause O(N²) storms
let clientsDirty = false;
let presenceDirty = false;
let pendingSubmissionsForTeachers = [];

function markClientsDirty() {
  clientsDirty = true;
}

function markPresenceDirty() {
  presenceDirty = true;
}

// Flush coalesced client stats every 1,000ms
setInterval(() => {
  if (clientsDirty) {
    clientsDirty = false;
    broadcastAll('clients_update', { clients: getClientStats() });
  }
}, 1000);

// Flush coalesced presence updates to TEACHERS ONLY every 1,500ms
setInterval(() => {
  if (presenceDirty) {
    presenceDirty = false;
    const active = getActivePresenceList();
    broadcastTeachers('presence_update', {
      activeSessions: active.slice(0, MAX_PRESENCE_IN_SSE),
      totalActiveSessions: active.length,
    });
  }
  if (pendingSubmissionsForTeachers.length > 0) {
    const batch = pendingSubmissionsForTeachers.splice(0, 50);
    if (batch.length === 1) {
      broadcastTeachers('submission_created', batch[0]);
    } else {
      broadcastTeachers('submissions_batch', {
        submissions: batch.map((b) => b.submission),
        count: batch.length,
      });
    }
  }
}, 1500);

// Periodic stale presence pruning, expired session cleanup & SSE keep-alive pings (every 15s)
setInterval(() => {
  const beforePresence = livePresence.size;
  const active = getActivePresenceList();
  if (active.length !== beforePresence) {
    markPresenceDirty();
    markClientsDirty();
  }

  // Prune expired sessions
  const now = Date.now();
  let sessionsPruned = false;
  for (const [token, sess] of authSessions.entries()) {
    if (now - sess.lastActiveAt > SESSION_TTL_MS) {
      authSessions.delete(token);
      sessionsPruned = true;
    }
  }
  if (sessionsPruned) markClientsDirty();

  // Lightweight SSE keep-alive ping
  const pingChunk = ': ping\n\n';
  for (const client of allClients) {
    safeWriteSSE(client, pingChunk);
  }
}, 15000);

// ==================== HTTP HELPERS (WITH GZIP COMPRESSION) ====================
function sendJson(req, res, statusCode, body) {
  const raw = Buffer.from(JSON.stringify(body), 'utf-8');
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const baseHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  };

  if (raw.length > 1024 && acceptEnc.includes('gzip')) {
    zlib.gzip(raw, (err, compressed) => {
      if (err) {
        res.writeHead(statusCode, baseHeaders);
        res.end(raw);
        return;
      }
      res.writeHead(statusCode, {
        ...baseHeaders,
        'Content-Encoding': 'gzip',
        Vary: 'Accept-Encoding',
      });
      res.end(compressed);
    });
    return;
  }

  res.writeHead(statusCode, baseHeaders);
  res.end(raw);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 15 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (total === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf-8')));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

// Static file cache in memory for ultra-fast serving under 1,000 concurrent page loads
const staticFileCache = new Map();

function serveStaticFile(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Azota API server is running. Frontend dist/ not built yet.');
    return;
  }

  const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  let filePath = path.join(DIST_DIR, safePath === '/' ? 'index.html' : safePath);

  if (!filePath.startsWith(DIST_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isAsset = pathname.startsWith('/assets/');
  const acceptEnc = String(req.headers['accept-encoding'] || '');
  const canGzip = COMPRESSIBLE_EXTS.has(ext) && acceptEnc.includes('gzip');

  let cached = staticFileCache.get(filePath);
  if (!cached) {
    try {
      const buf = fs.readFileSync(filePath);
      const gz = COMPRESSIBLE_EXTS.has(ext) && buf.length > 1024 ? zlib.gzipSync(buf) : null;
      cached = { buf, gz };
      if (staticFileCache.size < 100) {
        staticFileCache.set(filePath, cached);
      }
    } catch {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
  }

  const headers = {
    'Content-Type': contentType,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  };

  if (canGzip && cached.gz) {
    headers['Content-Encoding'] = 'gzip';
    headers['Vary'] = 'Accept-Encoding';
    res.writeHead(200, headers);
    res.end(cached.gz);
  } else {
    res.writeHead(200, headers);
    res.end(cached.buf);
  }
}

ensureDataDirSync();
loadStoreFromDisk();

// ==================== HTTP SERVER (TUNED FOR 1,000+ CONCURRENT CONNECTIONS) ====================
const server = http.createServer(async (req, res) => {
  metrics.totalRequests++;
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  // ==================== REAL-TIME SSE STREAM ====================
  if (method === 'GET' && pathname === '/api/events') {
    if (allClients.size >= MAX_SSE_CONNECTIONS) {
      return sendJson(req, res, 503, {
        error: 'Hệ thống đang đạt giới hạn kết nối tối đa. Vui lòng thử lại sau giây lát.',
      });
    }

    const token = getBearerToken(req, reqUrl);
    const session = resolveSession(token);
    const role = session
      ? session.role
      : reqUrl.searchParams.get('role') === 'teacher'
      ? 'teacher'
      : 'student';
    const userName = session?.fullName || reqUrl.searchParams.get('name') || 'Khách';
    const clientId = `${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;

    req.socket.setNoDelay(true);
    req.socket.setKeepAlive(true, 15000);

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    const client = {
      id: clientId,
      res,
      role,
      userName,
      userId: session?.userId || null,
      connectedAt: Date.now(),
    };
    allClients.add(client);
    if (role === 'teacher') teacherClients.add(client);
    else studentClients.add(client);

    const activeList = role === 'teacher' ? getActivePresenceList() : [];
    const initialSubmissions =
      role === 'teacher'
        ? state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT)
        : session
        ? state.submissions
            .filter(
              (s) =>
                s.studentId === session.userId ||
                s.studentName.toLowerCase() === userName.toLowerCase()
            )
            .slice(0, 50)
        : state.submissions.slice(0, 20);

    // Lightweight initial snapshot (no passwords, capped lists)
    safeWriteSSE(
      client,
      `event: connected\ndata: ${JSON.stringify({
        clientId,
        initialized: state.initialized,
        exams: state.exams,
        folders: state.folders,
        submissions: initialSubmissions,
        totalSubmissions: state.submissions.length,
        activeSessions: activeList.slice(0, MAX_PRESENCE_IN_SSE),
        totalActiveSessions: livePresence.size,
        clients: getClientStats(),
        serverTime: new Date().toISOString(),
      })}\n\n`
    );

    markClientsDirty();

    req.on('close', () => {
      removeClient(client);
    });
    return;
  }

  // ==================== REST API ROUTES ====================
  try {
    // Health & Concurrency Metrics
    if (method === 'GET' && (pathname === '/api/health' || pathname === '/api/metrics')) {
      const mem = process.memoryUsage();
      return sendJson(req, res, 200, {
        ok: true,
        clients: getClientStats(),
        examsCount: state.exams.length,
        submissionsCount: state.submissions.length,
        accountsCount: state.accounts.length,
        activeExamSessions: livePresence.size,
        capacity: CAPACITY_TARGET,
        maxConnections: MAX_SSE_CONNECTIONS,
        metrics: {
          peakOnline: metrics.peakOnline,
          peakLoggedIn: metrics.peakLoggedIn,
          totalLogins: metrics.totalLogins,
          totalRequests: metrics.totalRequests,
          backpressureDrops: metrics.backpressureDrops,
          uptimeSec: Math.floor((Date.now() - metrics.startedAt) / 1000),
          memoryMB: Math.round(mem.rss / 1024 / 1024),
          heapUsedMB: Math.round(mem.heapUsed / 1024 / 1024),
        },
      });
    }

    // ==================== AUTH ENDPOINTS (1,000+ CONCURRENT USERS) ====================
    if (method === 'POST' && pathname === '/api/auth/login') {
      const body = await readJsonBody(req);
      const identifier = String(body.identifier || '').trim().toLowerCase();
      const password = String(body.password || '');
      if (!identifier || !password) {
        return sendJson(req, res, 400, {
          ok: false,
          error: 'Vui lòng nhập đầy đủ Email/SĐT và mật khẩu.',
        });
      }

      const acc = accountsByEmail.get(identifier) || accountsByPhone.get(identifier);
      if (!acc) {
        return sendJson(req, res, 401, {
          ok: false,
          error: 'Email/Số điện thoại hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.',
        });
      }

      const valid = await verifyPasswordAsync(password, acc.passwordHash || acc.password);
      if (!valid) {
        return sendJson(req, res, 401, {
          ok: false,
          error: 'Email/Số điện thoại hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.',
        });
      }

      const token = createAuthSession(acc);
      return sendJson(req, res, 200, {
        ok: true,
        token,
        user: sanitizeAccount(acc),
        clients: getClientStats(),
      });
    }

    if (method === 'POST' && pathname === '/api/auth/register') {
      const body = await readJsonBody(req);
      const fullName = String(body.fullName || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const phone = String(body.phone || '').trim();
      const password = String(body.password || '');
      const role = body.role === 'teacher' ? 'teacher' : 'student';

      if (!fullName) {
        return sendJson(req, res, 400, { ok: false, error: 'Vui lòng nhập họ và tên.' });
      }
      if (!email || !email.includes('@')) {
        return sendJson(req, res, 400, { ok: false, error: 'Vui lòng nhập địa chỉ email hợp lệ.' });
      }
      if (password.length < 6) {
        return sendJson(req, res, 400, {
          ok: false,
          error: 'Mật khẩu phải có ít nhất 6 ký tự.',
        });
      }
      if (accountsByEmail.has(email)) {
        return sendJson(req, res, 409, {
          ok: false,
          error: 'Email này đã được đăng ký. Vui lòng đăng nhập.',
        });
      }

      const passwordHash = await hashPasswordAsync(password);
      const newAcc = {
        id: `acc_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
        fullName,
        email,
        phone,
        passwordHash,
        role,
        className: String(body.className || '').trim() || (role === 'student' ? '12A1' : ''),
        schoolName: String(body.schoolName || '').trim(),
        createdAt: new Date().toISOString(),
      };

      state.accounts.unshift(newAcc);
      indexAccount(newAcc);
      state.initialized = true;
      scheduleSave();

      const token = createAuthSession(newAcc);
      return sendJson(req, res, 200, {
        ok: true,
        token,
        user: sanitizeAccount(newAcc),
        clients: getClientStats(),
      });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const token = getBearerToken(req, reqUrl);
      const sess = resolveSession(token);
      if (!sess) {
        return sendJson(req, res, 401, { ok: false, error: 'Phiên đăng nhập không hợp lệ.' });
      }
      const acc = accountsById.get(sess.userId);
      if (!acc) {
        authSessions.delete(token);
        return sendJson(req, res, 401, { ok: false, error: 'Tài khoản không tồn tại.' });
      }
      return sendJson(req, res, 200, {
        ok: true,
        user: sanitizeAccount(acc),
        clients: getClientStats(),
      });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const token = getBearerToken(req, reqUrl);
      if (token && authSessions.delete(token)) {
        markClientsDirty();
      }
      return sendJson(req, res, 200, { ok: true });
    }

    // Quick Demo Login endpoint
    if (method === 'POST' && pathname === '/api/auth/demo') {
      const body = await readJsonBody(req);
      const targetRole = body.role === 'teacher' ? 'teacher' : 'student';
      const acc = state.accounts.find((a) => a.role === targetRole);
      if (!acc) {
        return sendJson(req, res, 404, { ok: false, error: 'Không tìm thấy tài khoản mẫu.' });
      }
      const token = createAuthSession(acc);
      return sendJson(req, res, 200, {
        ok: true,
        token,
        user: sanitizeAccount(acc),
        clients: getClientStats(),
      });
    }

    if (method === 'GET' && pathname === '/api/state') {
      return sendJson(req, res, 200, {
        initialized: state.initialized,
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT),
        totalSubmissions: state.submissions.length,
        activeSessions: getActivePresenceList().slice(0, MAX_PRESENCE_IN_SSE),
        totalActiveSessions: livePresence.size,
        clients: getClientStats(),
      });
    }

    // Paginated submissions API for handling 1,000+ submissions smoothly
    if (method === 'GET' && pathname === '/api/submissions') {
      const page = Math.max(1, Number(reqUrl.searchParams.get('page') || 1));
      const limit = Math.min(200, Math.max(1, Number(reqUrl.searchParams.get('limit') || 50)));
      const examId = reqUrl.searchParams.get('examId') || 'all';
      const search = (reqUrl.searchParams.get('search') || '').trim().toLowerCase();

      let list = state.submissions;
      if (examId !== 'all') {
        list = list.filter((s) => s.examId === examId);
      }
      if (search) {
        list = list.filter(
          (s) =>
            s.studentName.toLowerCase().includes(search) ||
            s.studentClass.toLowerCase().includes(search) ||
            s.examTitle.toLowerCase().includes(search)
        );
      }
      const total = list.length;
      const start = (page - 1) * limit;
      return sendJson(req, res, 200, {
        ok: true,
        items: list.slice(start, start + limit),
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    }

    // Paginated live presence API for teachers monitoring 1,000 students taking exams
    if (method === 'GET' && pathname === '/api/presence') {
      const page = Math.max(1, Number(reqUrl.searchParams.get('page') || 1));
      const limit = Math.min(100, Math.max(1, Number(reqUrl.searchParams.get('limit') || 30)));
      const search = (reqUrl.searchParams.get('search') || '').trim().toLowerCase();
      let active = getActivePresenceList();
      if (search) {
        active = active.filter(
          (s) =>
            s.studentName.toLowerCase().includes(search) ||
            s.studentClass.toLowerCase().includes(search) ||
            s.examCode.toLowerCase().includes(search)
        );
      }
      const total = active.length;
      const start = (page - 1) * limit;
      return sendJson(req, res, 200, {
        ok: true,
        items: active.slice(start, start + limit),
        total,
        page,
        limit,
      });
    }

    // Bootstrap initial seed data once when server store is empty
    if (method === 'POST' && pathname === '/api/bootstrap') {
      const body = await readJsonBody(req);
      if (!state.initialized) {
        const seedAccounts = Array.isArray(body.accounts) ? body.accounts : [];
        const hashedAccounts = [];
        for (const a of seedAccounts) {
          const copy = { ...a };
          if (copy.password && !copy.passwordHash) {
            copy.passwordHash = await hashPasswordAsync(copy.password);
            delete copy.password;
          }
          hashedAccounts.push(copy);
        }
        state = {
          initialized: true,
          exams: Array.isArray(body.exams) ? body.exams : [],
          folders: Array.isArray(body.folders) ? body.folders : [],
          submissions: Array.isArray(body.submissions) ? body.submissions : [],
          accounts: hashedAccounts,
          updatedAt: new Date().toISOString(),
        };
        rebuildIndexes();
        scheduleSave();
        broadcastAll('state_sync', {
          exams: state.exams,
          folders: state.folders,
          submissions: state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT),
          totalSubmissions: state.submissions.length,
          reason: 'bootstrap',
        });
      }
      return sendJson(req, res, 200, {
        initialized: state.initialized,
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT),
        totalSubmissions: state.submissions.length,
        activeSessions: getActivePresenceList().slice(0, MAX_PRESENCE_IN_SSE),
        clients: getClientStats(),
      });
    }

    // Reset all demo data
    if (method === 'POST' && pathname === '/api/reset') {
      const body = await readJsonBody(req);
      const seedAccounts = Array.isArray(body.accounts) ? body.accounts : [];
      const hashedAccounts = [];
      for (const a of seedAccounts) {
        const copy = { ...a };
        if (copy.password && !copy.passwordHash) {
          copy.passwordHash = await hashPasswordAsync(copy.password);
          delete copy.password;
        }
        hashedAccounts.push(copy);
      }
      state = {
        initialized: true,
        exams: Array.isArray(body.exams) ? body.exams : [],
        folders: Array.isArray(body.folders) ? body.folders : [],
        submissions: Array.isArray(body.submissions) ? body.submissions : [],
        accounts: hashedAccounts,
        updatedAt: new Date().toISOString(),
      };
      livePresence.clear();
      authSessions.clear();
      rebuildIndexes();
      scheduleSave();
      broadcastAll('state_sync', {
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT),
        totalSubmissions: state.submissions.length,
        reason: 'reset',
      });
      broadcastTeachers('presence_update', { activeSessions: [], totalActiveSessions: 0 });
      markClientsDirty();
      return sendJson(req, res, 200, { ok: true });
    }

    // Save / Update Exam
    if ((method === 'POST' || method === 'PUT') && pathname === '/api/exams') {
      const body = await readJsonBody(req);
      const exam = body.exam;
      const actor = body.actor || exam?.authorName || 'Giáo viên';
      if (!exam || !exam.id) return sendJson(req, res, 400, { error: 'Missing exam object' });

      const nowIso = new Date().toISOString();
      const existing = examsById.get(exam.id) || null;
      const isNew = !existing;
      const savedExam = {
        ...exam,
        authorId: isNew
          ? exam.authorId || body.requesterId || ''
          : existing.authorId || exam.authorId || '',
        authorName: isNew
          ? exam.authorName || actor
          : existing.authorName || exam.authorName || actor,
        createdAt: isNew ? exam.createdAt || nowIso : existing.createdAt,
        updatedAt: nowIso,
      };

      if (isNew) {
        state.exams.unshift(savedExam);
      } else {
        const idx = state.exams.findIndex((e) => e.id === exam.id);
        if (idx !== -1) state.exams[idx] = savedExam;
      }
      examsById.set(savedExam.id, savedExam);
      state.initialized = true;
      scheduleSave();

      broadcastAll('exam_upserted', {
        exam: savedExam,
        isNew,
        actor,
        clientId: body.clientId || null,
      });

      return sendJson(req, res, 200, { ok: true, exam: savedExam });
    }

    // Delete Exam — STRICTLY only the creator teacher can delete it
    if (method === 'DELETE' && pathname.startsWith('/api/exams/')) {
      const examId = decodeURIComponent(pathname.slice('/api/exams/'.length));
      const clientId = reqUrl.searchParams.get('clientId') || null;
      const requesterId = (reqUrl.searchParams.get('requesterId') || '').trim();
      const requesterRole = (reqUrl.searchParams.get('requesterRole') || '').trim();
      const requesterName = (reqUrl.searchParams.get('requesterName') || '').trim();

      const target = examsById.get(examId);
      if (!target) {
        return sendJson(req, res, 404, { error: 'Không tìm thấy đề thi.' });
      }

      const isCreatorTeacher =
        requesterRole === 'teacher' &&
        Boolean(requesterId) &&
        (target.authorId
          ? target.authorId === requesterId
          : target.authorName &&
            requesterName &&
            target.authorName.trim().toLowerCase() === requesterName.toLowerCase());

      if (!isCreatorTeacher) {
        return sendJson(req, res, 403, {
          error: 'Chỉ giáo viên tạo ra đề thi này mới có quyền xóa!',
        });
      }

      state.exams = state.exams.filter((e) => e.id !== examId);
      examsById.delete(examId);
      scheduleSave();

      broadcastAll('exam_deleted', {
        examId,
        examTitle: target.title || '',
        clientId,
      });

      return sendJson(req, res, 200, { ok: true });
    }

    // Create Folder
    if (method === 'POST' && pathname === '/api/folders') {
      const body = await readJsonBody(req);
      const folder = body.folder;
      if (!folder || !folder.id) return sendJson(req, res, 400, { error: 'Missing folder' });
      if (!state.folders.some((f) => f.id === folder.id)) {
        state.folders.push(folder);
      }
      state.initialized = true;
      scheduleSave();
      broadcastAll('folders_sync', { folders: state.folders, clientId: body.clientId || null });
      return sendJson(req, res, 200, { ok: true, folder });
    }

    // Delete Folder
    if (method === 'DELETE' && pathname.startsWith('/api/folders/')) {
      const folderId = decodeURIComponent(pathname.slice('/api/folders/'.length));
      const clientId = reqUrl.searchParams.get('clientId') || null;
      state.folders = state.folders.filter((f) => f.id !== folderId);
      state.exams = state.exams.map((e) => {
        if (e.folderId === folderId) {
          const updated = { ...e, folderId: '' };
          examsById.set(updated.id, updated);
          return updated;
        }
        return e;
      });
      scheduleSave();
      broadcastAll('state_sync', {
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions.slice(0, MAX_SUBMISSIONS_IN_SNAPSHOT),
        totalSubmissions: state.submissions.length,
        reason: 'folder_deleted',
        clientId,
      });
      return sendJson(req, res, 200, { ok: true });
    }

    // Submit Exam (Coalesced broadcast to TEACHERS ONLY — never floods 999 other students!)
    if (method === 'POST' && pathname === '/api/submissions') {
      const body = await readJsonBody(req);
      const submission = body.submission;
      if (!submission || !submission.id) {
        return sendJson(req, res, 400, { error: 'Missing submission' });
      }
      if (!submissionsById.has(submission.id)) {
        state.submissions.unshift(submission);
        submissionsById.set(submission.id, submission);
      }
      if (body.sessionId && livePresence.delete(body.sessionId)) {
        markPresenceDirty();
        markClientsDirty();
      }
      state.initialized = true;
      scheduleSave();

      pendingSubmissionsForTeachers.push({
        submission,
        clientId: body.clientId || null,
      });
      return sendJson(req, res, 200, { ok: true, submission });
    }

    // Live Student Exam Proctoring Presence Heartbeat (O(1) Map write + coalesced flush)
    if (method === 'POST' && pathname === '/api/presence') {
      const body = await readJsonBody(req);
      const { sessionId, status } = body;
      if (!sessionId) return sendJson(req, res, 400, { error: 'Missing sessionId' });

      if (status === 'leave') {
        if (livePresence.delete(sessionId)) {
          markPresenceDirty();
          markClientsDirty();
        }
      } else {
        const isNewSession = !livePresence.has(sessionId);
        livePresence.set(sessionId, {
          sessionId,
          studentName: body.studentName || 'Học sinh',
          studentClass: body.studentClass || 'Tự do',
          examId: body.examId || '',
          examTitle: body.examTitle || '',
          examCode: body.examCode || '',
          answeredCount: Number(body.answeredCount || 0),
          totalQuestions: Number(body.totalQuestions || 0),
          tabSwitches: Number(body.tabSwitches || 0),
          remainingSeconds: Number(body.remainingSeconds || 0),
          durationMinutes: Number(body.durationMinutes || 0),
          startedAt: body.startedAt || new Date().toISOString(),
          lastSeen: Date.now(),
        });
        markPresenceDirty();
        if (isNewSession) markClientsDirty();
      }

      return sendJson(req, res, 200, { ok: true });
    }

    // Legacy account sync route (kept for backward compatibility, no full-list broadcast)
    if (method === 'POST' && pathname === '/api/accounts') {
      const body = await readJsonBody(req);
      const account = body.account;
      if (!account || !account.email) {
        return sendJson(req, res, 400, { error: 'Missing account' });
      }
      const normEmail = account.email.trim().toLowerCase();
      if (accountsByEmail.has(normEmail)) {
        return sendJson(req, res, 409, { error: 'Email này đã tồn tại trên hệ thống.' });
      }
      const stored = { ...account };
      if (stored.password && !stored.passwordHash) {
        stored.passwordHash = await hashPasswordAsync(stored.password);
        delete stored.password;
      }
      state.accounts.unshift(stored);
      indexAccount(stored);
      state.initialized = true;
      scheduleSave();
      return sendJson(req, res, 200, { ok: true, account: sanitizeAccount(stored) });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(req, res, 404, { error: 'API endpoint not found' });
    }

    serveStaticFile(req, res, pathname);
  } catch (err) {
    console.error('[AzotaSync] Request error:', err);
    sendJson(req, res, 500, { error: err.message || 'Internal Server Error' });
  }
});

// Tune Node.js HTTP server for 1,000+ concurrent keep-alive & SSE sockets
server.maxConnections = MAX_SSE_CONNECTIONS + 500;
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 0; // Required for long-lived SSE streams

server.listen(PORT, '0.0.0.0', () => {
  console.log(
    `[AzotaSync] High-concurrency server running at http://0.0.0.0:${PORT} (target capacity: ${CAPACITY_TARGET}+ concurrent users)`
  );
});
