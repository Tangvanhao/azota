/**
 * High-Concurrency Load Test: 1,000 Concurrent Logged-in Users + 1,000 Live SSE Connections
 * Usage: node server/load-test-1000.mjs [port] [totalUsers]
 */
import http from 'node:http';

const PORT = Number(process.argv[2] || process.env.PORT || 3001);
const TOTAL_USERS = Number(process.argv[3] || 1000);
const BASE_URL = `http://127.0.0.1:${PORT}`;

const agent = new http.Agent({ keepAlive: true, maxSockets: 200 });

function requestJson(method, urlPath, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? Buffer.from(JSON.stringify(body), 'utf-8') : null;
    const headers = { 'Accept-Encoding': 'gzip' };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = payload.length;
    }
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: urlPath,
        method,
        headers,
        agent,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({ status: res.statusCode, bytes: Buffer.concat(chunks).length });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function openSSE(token, idx) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: PORT,
        path: `/api/events?role=student&name=${encodeURIComponent(`HS_${idx}`)}&token=${encodeURIComponent(token)}`,
        method: 'GET',
        agent: false, // Each SSE connection holds its own socket
      },
      (res) => {
        if (res.statusCode !== 200) {
          return reject(new Error(`SSE HTTP ${res.statusCode}`));
        }
        let connected = false;
        res.on('data', (chunk) => {
          if (!connected && chunk.toString('utf-8').includes('event: connected')) {
            connected = true;
            resolve({ req, res });
          }
        });
        res.on('error', () => {});
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  async function runner() {
    while (nextIdx < items.length) {
      const i = nextIdx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, runner));
  return results;
}

async function main() {
  console.log(`\n[LoadTest] Testing ${TOTAL_USERS} concurrent logged-in users on ${BASE_URL}...`);
  const t0 = Date.now();

  // 1. Seed bootstrap if needed
  const healthBefore = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  console.log('[LoadTest] Initial health:', JSON.stringify(healthBefore));

  // 2. Concurrent login of 1,000 users (via /api/auth/demo or /api/auth/register)
  // First ensure demo accounts exist if store wasn't initialized
  if (healthBefore.accountsCount === 0) {
    await fetch(`${BASE_URL}/api/bootstrap`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        exams: [],
        folders: [],
        submissions: [],
        accounts: [
          {
            id: 'acc_load_teacher',
            fullName: 'Giáo viên LoadTest',
            email: 'teacher.loadtest@azota.vn',
            password: 'password123',
            role: 'teacher',
            createdAt: new Date().toISOString(),
          },
          {
            id: 'acc_load_student',
            fullName: 'Học sinh LoadTest',
            email: 'loadtest@azota.vn',
            password: 'password123',
            role: 'student',
            className: '12A1',
            createdAt: new Date().toISOString(),
          },
        ],
      }),
    });
  }

  const indices = Array.from({ length: TOTAL_USERS }, (_, i) => i + 1);
  let loginOk = 0;
  let loginFail = 0;
  const tokens = [];

  const tLogin = Date.now();
  await runPool(indices, 80, async (i) => {
    try {
      const res = await fetch(`${BASE_URL}/api/auth/demo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: i <= 10 ? 'teacher' : 'student' }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.token) {
        loginOk++;
        tokens.push({ idx: i, token: data.token });
      } else {
        loginFail++;
      }
    } catch {
      loginFail++;
    }
  });
  console.log(
    `[LoadTest] Login complete in ${Date.now() - tLogin}ms: ${loginOk} succeeded, ${loginFail} failed`
  );

  // 3. Open 1,000 simultaneous live SSE connections
  const tSse = Date.now();
  const sseSockets = [];
  let sseOk = 0;
  let sseFail = 0;

  await runPool(tokens, 100, async (entry) => {
    try {
      const sock = await openSSE(entry.token, entry.idx);
      sseSockets.push(sock);
      sseOk++;
    } catch {
      sseFail++;
    }
  });
  console.log(
    `[LoadTest] SSE connections established in ${Date.now() - tSse}ms: ${sseOk} active, ${sseFail} failed`
  );

  // 4. Send 200 concurrent presence heartbeats while 1,000 SSE clients are connected
  const tBeat = Date.now();
  let beatOk = 0;
  await runPool(tokens.slice(0, 200), 50, async (entry) => {
    try {
      const r = await requestJson('POST', '/api/presence', {
        sessionId: `load_sess_${entry.idx}`,
        status: 'active',
        studentName: `Học sinh #${entry.idx}`,
        studentClass: `12A${(entry.idx % 10) + 1}`,
        examId: 'exam_load',
        examTitle: 'Đề thi thử 1.000 thí sinh',
        examCode: 'AZ-LOAD1000',
        answeredCount: entry.idx % 40,
        totalQuestions: 40,
        tabSwitches: entry.idx % 25 === 0 ? 1 : 0,
        remainingSeconds: 1800,
        durationMinutes: 45,
      });
      if (r.status === 200) beatOk++;
    } catch {}
  });
  console.log(
    `[LoadTest] 200 concurrent exam heartbeats completed in ${Date.now() - tBeat}ms (${beatOk}/200 ok)`
  );

  // Wait 1.5s to let coalesced broadcasts flush, then inspect server metrics
  await new Promise((r) => setTimeout(r, 1500));
  const healthPeak = await fetch(`${BASE_URL}/api/metrics`).then((r) => r.json());
  console.log('[LoadTest] Peak server metrics:', JSON.stringify(healthPeak, null, 2));

  // Cleanup SSE sockets
  for (const s of sseSockets) {
    try {
      s.req.destroy();
      s.res.destroy();
    } catch {}
  }
  agent.destroy();

  const totalSec = ((Date.now() - t0) / 1000).toFixed(2);
  const passed = loginOk === TOTAL_USERS && sseOk >= TOTAL_USERS * 0.99;
  console.log(
    `\n[LoadTest] ${passed ? 'PASS' : 'FAIL'} — ${loginOk}/${TOTAL_USERS} logins, ${sseOk}/${TOTAL_USERS} concurrent SSE connections in ${totalSec}s\n`
  );
  process.exit(passed ? 0 : 1);
}

main().catch((err) => {
  console.error('[LoadTest] Fatal error:', err);
  process.exit(1);
});
