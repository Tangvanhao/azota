import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = path.join(__dirname, 'data');
const STORE_FILE = path.join(DATA_DIR, 'store.json');

const PORT = Number(process.env.PORT || 3001);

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

// In-memory store backed by JSON file persistence
let state = {
  initialized: false,
  exams: [],
  folders: [],
  submissions: [],
  accounts: [],
  updatedAt: new Date().toISOString(),
};

// Live presence map: sessionId -> { sessionId, studentName, studentClass, examId, examTitle, examCode, answeredCount, totalQuestions, tabSwitches, remainingSeconds, lastSeen }
const livePresence = new Map();

// Connected SSE clients: Set<{ id, res, role, userName }>
const sseClients = new Set();

function ensureDataDir() {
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
}

let saveTimer = null;
function scheduleSave() {
  state.updatedAt = new Date().toISOString();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      ensureDataDir();
      fs.writeFileSync(STORE_FILE, JSON.stringify(state, null, 2), 'utf-8');
    } catch (err) {
      console.error('[AzotaSync] Failed to write store.json:', err.message);
    }
  }, 150);
}

function getActivePresenceList() {
  const now = Date.now();
  const active = [];
  for (const [sid, info] of livePresence.entries()) {
    if (now - info.lastSeen > 20000) {
      livePresence.delete(sid);
    } else {
      active.push(info);
    }
  }
  return active;
}

function getClientStats() {
  let teachers = 0;
  let students = 0;
  for (const c of sseClients) {
    if (c.role === 'teacher') teachers++;
    else students++;
  }
  return { total: sseClients.size, teachers, students };
}

function broadcastEvent(eventName, payload) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.res.write(data);
    } catch {
      sseClients.delete(client);
    }
  }
}

// Periodically prune stale live exam sessions and send SSE keep-alive pings
setInterval(() => {
  const before = livePresence.size;
  const active = getActivePresenceList();
  if (active.length !== before) {
    broadcastEvent('presence_update', { activeSessions: active });
  }
  for (const client of sseClients) {
    try {
      client.res.write(': ping\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 10000);

function sendJson(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  });
  res.end(payload);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 15 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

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
    // SPA fallback so /?exam=... and /?practice=... work cleanly
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const isAsset = pathname.startsWith('/assets/');

  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

loadStoreFromDisk();

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;
  const method = req.method || 'GET';

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    });
    res.end();
    return;
  }

  // ==================== REAL-TIME SSE STREAM ====================
  if (method === 'GET' && pathname === '/api/events') {
    const role = reqUrl.searchParams.get('role') === 'student' ? 'student' : 'teacher';
    const userName = reqUrl.searchParams.get('name') || 'Người dùng';
    const clientId = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    const client = { id: clientId, res, role, userName };
    sseClients.add(client);

    // Send initial snapshot immediately upon connect
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        clientId,
        initialized: state.initialized,
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions,
        accounts: state.accounts,
        activeSessions: getActivePresenceList(),
        clients: getClientStats(),
        serverTime: new Date().toISOString(),
      })}\n\n`
    );

    broadcastEvent('clients_update', { clients: getClientStats() });

    req.on('close', () => {
      sseClients.delete(client);
      broadcastEvent('clients_update', { clients: getClientStats() });
    });
    return;
  }

  // ==================== REST API ROUTES ====================
  try {
    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        clients: getClientStats(),
        examsCount: state.exams.length,
        submissionsCount: state.submissions.length,
        activeExamSessions: getActivePresenceList().length,
      });
    }

    if (method === 'GET' && pathname === '/api/state') {
      return sendJson(res, 200, {
        ...state,
        activeSessions: getActivePresenceList(),
        clients: getClientStats(),
      });
    }

    // Bootstrap initial seed data once when server store is empty
    if (method === 'POST' && pathname === '/api/bootstrap') {
      const body = await readJsonBody(req);
      if (!state.initialized) {
        state = {
          initialized: true,
          exams: Array.isArray(body.exams) ? body.exams : [],
          folders: Array.isArray(body.folders) ? body.folders : [],
          submissions: Array.isArray(body.submissions) ? body.submissions : [],
          accounts: Array.isArray(body.accounts) ? body.accounts : [],
          updatedAt: new Date().toISOString(),
        };
        scheduleSave();
        broadcastEvent('state_sync', {
          exams: state.exams,
          folders: state.folders,
          submissions: state.submissions,
          accounts: state.accounts,
          reason: 'bootstrap',
        });
      }
      return sendJson(res, 200, {
        ...state,
        activeSessions: getActivePresenceList(),
        clients: getClientStats(),
      });
    }

    // Reset all demo data
    if (method === 'POST' && pathname === '/api/reset') {
      const body = await readJsonBody(req);
      state = {
        initialized: true,
        exams: Array.isArray(body.exams) ? body.exams : [],
        folders: Array.isArray(body.folders) ? body.folders : [],
        submissions: Array.isArray(body.submissions) ? body.submissions : [],
        accounts: Array.isArray(body.accounts) ? body.accounts : [],
        updatedAt: new Date().toISOString(),
      };
      livePresence.clear();
      scheduleSave();
      broadcastEvent('state_sync', {
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions,
        accounts: state.accounts,
        reason: 'reset',
      });
      broadcastEvent('presence_update', { activeSessions: [] });
      return sendJson(res, 200, { ok: true });
    }

    // Save / Update Exam (Teacher -> Real-Time Broadcast to ALL Students & Teachers)
    if ((method === 'POST' || method === 'PUT') && pathname === '/api/exams') {
      const body = await readJsonBody(req);
      const exam = body.exam;
      const actor = body.actor || exam?.authorName || 'Giáo viên';
      if (!exam || !exam.id) return sendJson(res, 400, { error: 'Missing exam object' });

      const nowIso = new Date().toISOString();
      const idx = state.exams.findIndex((e) => e.id === exam.id);
      const isNew = idx === -1;
      const existing = isNew ? null : state.exams[idx];
      const savedExam = {
        ...exam,
        authorId: isNew ? exam.authorId || body.requesterId || '' : existing.authorId || exam.authorId || '',
        authorName: isNew ? exam.authorName || actor : existing.authorName || exam.authorName || actor,
        createdAt: isNew ? exam.createdAt || nowIso : existing.createdAt,
        updatedAt: nowIso,
      };

      if (isNew) {
        state.exams = [savedExam, ...state.exams];
      } else {
        state.exams = state.exams.map((e) => (e.id === exam.id ? savedExam : e));
      }
      state.initialized = true;
      scheduleSave();

      broadcastEvent('exam_upserted', {
        exam: savedExam,
        isNew,
        actor,
        clientId: body.clientId || null,
      });

      return sendJson(res, 200, { ok: true, exam: savedExam });
    }

    // Delete Exam — STRICTLY only the teacher who created the exam can delete it!
    if (method === 'DELETE' && pathname.startsWith('/api/exams/')) {
      const examId = decodeURIComponent(pathname.slice('/api/exams/'.length));
      const clientId = reqUrl.searchParams.get('clientId') || null;
      const requesterId = (reqUrl.searchParams.get('requesterId') || '').trim();
      const requesterRole = (reqUrl.searchParams.get('requesterRole') || '').trim();
      const requesterName = (reqUrl.searchParams.get('requesterName') || '').trim();

      const target = state.exams.find((e) => e.id === examId);
      if (!target) {
        return sendJson(res, 404, { error: 'Không tìm thấy đề thi.' });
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
        return sendJson(res, 403, {
          error: 'Chỉ giáo viên tạo ra đề thi này mới có quyền xóa!',
        });
      }

      state.exams = state.exams.filter((e) => e.id !== examId);
      scheduleSave();

      broadcastEvent('exam_deleted', {
        examId,
        examTitle: target.title || '',
        clientId,
      });

      return sendJson(res, 200, { ok: true });
    }

    // Create Folder
    if (method === 'POST' && pathname === '/api/folders') {
      const body = await readJsonBody(req);
      const folder = body.folder;
      if (!folder || !folder.id) return sendJson(res, 400, { error: 'Missing folder' });
      if (!state.folders.some((f) => f.id === folder.id)) {
        state.folders = [...state.folders, folder];
      }
      state.initialized = true;
      scheduleSave();
      broadcastEvent('folders_sync', { folders: state.folders, clientId: body.clientId || null });
      return sendJson(res, 200, { ok: true, folder });
    }

    // Delete Folder
    if (method === 'DELETE' && pathname.startsWith('/api/folders/')) {
      const folderId = decodeURIComponent(pathname.slice('/api/folders/'.length));
      const clientId = reqUrl.searchParams.get('clientId') || null;
      state.folders = state.folders.filter((f) => f.id !== folderId);
      state.exams = state.exams.map((e) =>
        e.folderId === folderId ? { ...e, folderId: '' } : e
      );
      scheduleSave();
      broadcastEvent('state_sync', {
        exams: state.exams,
        folders: state.folders,
        submissions: state.submissions,
        accounts: state.accounts,
        reason: 'folder_deleted',
        clientId,
      });
      return sendJson(res, 200, { ok: true });
    }

    // Submit Exam (Student -> Real-Time Broadcast to Teacher Dashboard & Gradebook!)
    if (method === 'POST' && pathname === '/api/submissions') {
      const body = await readJsonBody(req);
      const submission = body.submission;
      if (!submission || !submission.id) {
        return sendJson(res, 400, { error: 'Missing submission' });
      }
      if (!state.submissions.some((s) => s.id === submission.id)) {
        state.submissions = [submission, ...state.submissions];
      }
      if (body.sessionId) {
        livePresence.delete(body.sessionId);
        broadcastEvent('presence_update', { activeSessions: getActivePresenceList() });
      }
      state.initialized = true;
      scheduleSave();

      broadcastEvent('submission_created', {
        submission,
        clientId: body.clientId || null,
      });
      return sendJson(res, 200, { ok: true, submission });
    }

    // Live Student Exam Proctoring Presence Heartbeat
    if (method === 'POST' && pathname === '/api/presence') {
      const body = await readJsonBody(req);
      const { sessionId, status } = body;
      if (!sessionId) return sendJson(res, 400, { error: 'Missing sessionId' });

      if (status === 'leave') {
        livePresence.delete(sessionId);
      } else {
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
      }

      broadcastEvent('presence_update', { activeSessions: getActivePresenceList() });
      return sendJson(res, 200, { ok: true });
    }

    // Register Account Sync
    if (method === 'POST' && pathname === '/api/accounts') {
      const body = await readJsonBody(req);
      const account = body.account;
      if (!account || !account.email) {
        return sendJson(res, 400, { error: 'Missing account' });
      }
      const exists = state.accounts.some(
        (a) => a.email.toLowerCase() === account.email.toLowerCase()
      );
      if (exists) {
        return sendJson(res, 409, { error: 'Email này đã tồn tại trên hệ thống.' });
      }
      state.accounts = [account, ...state.accounts];
      state.initialized = true;
      scheduleSave();
      broadcastEvent('accounts_sync', { accounts: state.accounts, clientId: body.clientId || null });
      return sendJson(res, 200, { ok: true, account });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API endpoint not found' });
    }

    // Static frontend files in production / Docker / Render
    serveStaticFile(req, res, pathname);
  } catch (err) {
    console.error('[AzotaSync] Request error:', err);
    sendJson(res, 500, { error: err.message || 'Internal Server Error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[AzotaSync] Real-time server running at http://0.0.0.0:${PORT}`);
});
