const http = require('http');
const { io: ioClient } = require('socket.io-client');
const createApp = require('../app');
const { initDB, closeDB } = require('../config/db');
const { ensureDemoMatch, generateNextBall } = require('../simulator/ballSimulator');
const { initSocketHub, broadcastBall } = require('../sockets/socketHub');

const CLIENT_COUNT = 50;
const BALLS_TO_BROADCAST = 5;

async function runLoadTest() {
  process.env.DATABASE_MODE = 'local';
  process.env.JWT_SECRET = 'loadtest_secret';
  initDB(':memory:');
  await ensureDemoMatch();

  const hooks = {
    onBallCreated: (ball) => broadcastBall(ball),
  };

  const app = createApp(() => hooks);
  const httpServer = http.createServer(app);
  initSocketHub(httpServer, '*');

  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  const url = `http://127.0.0.1:${port}`;

  console.log(`Connecting ${CLIENT_COUNT} simultaneous WebSocket clients to ${url}...`);

  const clients = [];
  const receivedPerClient = new Map();
  const latenciesMs = [];

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const socket = ioClient(url, {
          path: '/ws',
          query: { matchId: 'demo', since: 0 },
          transports: ['websocket'],
        });
        receivedPerClient.set(idx, []);
        socket.on('ball', (payload) => {
          const recvAt = Date.now();
          receivedPerClient.get(idx).push(payload.seq);
          if (payload.ball && payload.ball._sentAt) {
            latenciesMs.push(recvAt - payload.ball._sentAt);
          }
        });
        socket.on('sync_complete', () => resolve());
        socket.on('connect_error', reject);
        clients.push(socket);
      });
    })
  );

  console.log(`All ${CLIENT_COUNT} clients connected & synced. Broadcasting ${BALLS_TO_BROADCAST} balls...`);

  for (let i = 0; i < BALLS_TO_BROADCAST; i += 1) {
    const sentAt = Date.now();
    await generateNextBall('demo', {
      onBallCreated: (ball) => broadcastBall({ ...ball, _sentAt: sentAt }),
    });
    await new Promise((r) => setTimeout(r, 100));
  }

  await new Promise((r) => setTimeout(r, 500));

  let missingCount = 0;
  let duplicateCount = 0;
  for (let idx = 0; idx < CLIENT_COUNT; idx += 1) {
    const seqs = receivedPerClient.get(idx);
    const unique = new Set(seqs);
    if (unique.size !== seqs.length) duplicateCount += seqs.length - unique.size;
    if (unique.size !== BALLS_TO_BROADCAST) missingCount += BALLS_TO_BROADCAST - unique.size;
  }

  latenciesMs.sort((a, b) => a - b);
  const avg = latenciesMs.reduce((s, v) => s + v, 0) / (latenciesMs.length || 1);
  const p95 = latenciesMs[Math.floor(latenciesMs.length * 0.95)] || 0;
  const max = latenciesMs[latenciesMs.length - 1] || 0;

  console.log('--- 50-Client WebSocket Load Test Results ---');
  console.log(`Clients: ${CLIENT_COUNT}`);
  console.log(`Total Deliveries Expected: ${CLIENT_COUNT * BALLS_TO_BROADCAST}`);
  console.log(`Total Deliveries Measured: ${latenciesMs.length}`);
  console.log(`Missing: ${missingCount}, Duplicates: ${duplicateCount}`);
  console.log(`Latency -> Avg: ${avg.toFixed(2)}ms | P95: ${p95}ms | Max: ${max}ms`);

  clients.forEach((c) => c.disconnect());
  await new Promise((resolve) => httpServer.close(resolve));
  closeDB();

  if (missingCount > 0 || duplicateCount > 0) {
    process.exit(1);
  }
}

runLoadTest().catch((err) => {
  console.error('Load test failed:', err);
  process.exit(1);
});
