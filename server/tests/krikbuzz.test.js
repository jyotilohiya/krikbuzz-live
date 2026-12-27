const fs = require('fs');
const path = require('path');
const http = require('http');
const request = require('supertest');
const { io: ioClient } = require('socket.io-client');

const createApp = require('../app');
const { initDB, closeDB, resetAllTables } = require('../config/db');
const seedAdmin = require('../utils/seedAdmin');
const { ensureDemoMatch, generateNextBall } = require('../simulator/ballSimulator');
const {
  initSocketHub,
  broadcastBall,
  broadcastMatchUpdate,
  broadcastLeaderboardUpdate,
} = require('../sockets/socketHub');
const { resetRateLimitForTests } = require('../controllers/chatController');
const { INSUFFICIENT_DATA_MSG } = require('../services/geminiService');
const Ball = require('../models/Ball');

let httpServer;
let baseUrl;
let app;
let hooks;

beforeAll(async () => {
  process.env.DATABASE_MODE = 'local';
  process.env.JWT_SECRET = 'test_jwt_secret_for_vitest';
  process.env.ADMIN_EMAIL = 'admin@krikbuzz.test';
  process.env.ADMIN_PASSWORD = 'AdminPassword123!';
  delete process.env.GEMINI_API_KEY;

  initDB(':memory:');

  hooks = {
    onBallCreated: (ball) => broadcastBall(ball),
    onMatchUpdated: (match) => broadcastMatchUpdate(match),
    onPredictionsScored: ({ matchId }) => broadcastLeaderboardUpdate(matchId),
  };

  app = createApp(() => hooks);
  httpServer = http.createServer(app);
  initSocketHub(httpServer, '*');

  await new Promise((resolve) => {
    httpServer.listen(0, () => {
      const { port } = httpServer.address();
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

afterAll(async () => {
  if (httpServer) await new Promise((resolve) => httpServer.close(resolve));
  closeDB();
});

beforeEach(async () => {
  resetAllTables();
  resetRateLimitForTests();
  await seedAdmin();
  await ensureDemoMatch();
});

async function signupFan(email = 'fan@example.com', name = 'Cricket Fan') {
  return request(app).post('/api/auth/signup').send({
    email,
    password: 'password123',
    name,
    role: 'admin',
  });
}

async function loginAdmin() {
  const res = await request(app).post('/api/auth/login').send({
    email: 'admin@krikbuzz.test',
    password: 'AdminPassword123!',
  });
  return res.body.token;
}

describe('Health & Authentication', () => {
  it('GET /api/health and /api/health/db return ok', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });

    const dbRes = await request(app).get('/api/health/db');
    expect(dbRes.status).toBe(200);
    expect(dbRes.body).toEqual({ ok: true, mode: 'local' });
  });

  it('signs up a fan and forces role=fan', async () => {
    const res = await signupFan();
    expect(res.status).toBe(201);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe('fan');
    expect(res.body.user.email).toBe('fan@example.com');
  });

  it('prevents duplicate email registration', async () => {
    await signupFan('dup@example.com');
    const res = await signupFan('dup@example.com');
    expect(res.status).toBe(409);
  });

  it('logs in valid user and rejects invalid password', async () => {
    await signupFan('login@example.com');
    const good = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'password123',
    });
    expect(good.status).toBe(200);
    expect(good.body.token).toBeTruthy();

    const bad = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'wrongpassword',
    });
    expect(bad.status).toBe(401);
  });

  it('protects routes and enforces admin-only simulate endpoint', async () => {
    const unauth = await request(app).post('/api/matches/demo/simulate');
    expect(unauth.status).toBe(401);

    const fanRes = await signupFan('fan1@example.com');
    const fanForbidden = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanRes.body.token}`);
    expect(fanForbidden.status).toBe(403);

    const adminToken = await loginAdmin();
    const adminOk = await request(app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminOk.status).toBe(200);
    expect(adminOk.body.ball.seq).toBe(1);
  });
});

describe('Live Feed, Sequence Numbers & Cricket Scoring', () => {
  it('stores balls with increasing sequence numbers and calculates scoreboard accurately', async () => {
    await generateNextBall('demo', hooks);
    await generateNextBall('demo', hooks);
    await generateNextBall('demo', hooks);

    const ballsRes = await request(app).get('/api/matches/demo/balls?since=1');
    expect(ballsRes.status).toBe(200);
    expect(ballsRes.body.balls.map((b) => b.seq)).toEqual([2, 3]);

    const allBalls = Ball.findSince('demo', 0);
    const expectedScore = allBalls.reduce((s, b) => s + b.totalRuns, 0);
    const expectedLegal = allBalls.filter((b) => b.isLegal).length;

    const matchesRes = await request(app).get('/api/matches');
    const demo = matchesRes.body.matches.find((m) => m.matchId === 'demo');
    expect(demo.currentScore).toBe(expectedScore);
    expect(demo.legalBalls).toBe(expectedLegal);
  });

  it('handles legal vs illegal deliveries correctly', async () => {
    Ball.create({
      matchId: 'demo',
      seq: 1,
      cycleNumber: 1,
      innings: 1,
      over: 1,
      ball: 0,
      batsman: 'Rohit Sharma',
      bowler: 'Mohammed Siraj',
      runs: 0,
      extras: 1,
      wickets: 0,
      totalRuns: 1,
      isLegal: false,
      eventType: 'WIDE',
    });
    Ball.create({
      matchId: 'demo',
      seq: 2,
      cycleNumber: 1,
      innings: 1,
      over: 1,
      ball: 1,
      batsman: 'Rohit Sharma',
      bowler: 'Mohammed Siraj',
      runs: 4,
      extras: 0,
      wickets: 0,
      totalRuns: 4,
      isLegal: true,
      eventType: 'FOUR',
    });

    const matchesRes = await request(app).get('/api/matches');
    const demo = matchesRes.body.matches.find((m) => m.matchId === 'demo');
    expect(demo.scoreboard.currentScore).toBe(5);
    expect(demo.scoreboard.legalBalls).toBe(1);
    expect(demo.scoreboard.overs).toBe('0.1');
  });
});

describe('WebSocket Broadcast & Reconnect Replay', () => {
  it('broadcasts to multiple clients and replays missed balls on reconnect without duplicates', async () => {
    const client1Balls = [];
    const client2Balls = [];

    const c1 = ioClient(baseUrl, { path: '/ws', query: { matchId: 'demo', since: 0 } });
    const c2 = ioClient(baseUrl, { path: '/ws', query: { matchId: 'demo', since: 0 } });

    c1.on('ball', (p) => client1Balls.push(p.seq));
    c2.on('ball', (p) => client2Balls.push(p.seq));

    await Promise.all([
      new Promise((r) => c1.on('sync_complete', r)),
      new Promise((r) => c2.on('sync_complete', r)),
    ]);

    await generateNextBall('demo', hooks);
    await generateNextBall('demo', hooks);

    await new Promise((r) => setTimeout(r, 150));
    expect(client1Balls).toEqual([1, 2]);
    expect(client2Balls).toEqual([1, 2]);

    c2.disconnect();
    await generateNextBall('demo', hooks);
    await generateNextBall('demo', hooks);

    const c2Reconnected = ioClient(baseUrl, {
      path: '/ws',
      query: { matchId: 'demo', since: 2 },
    });
    const replayed = [];
    c2Reconnected.on('ball', (p) => replayed.push(p.seq));

    await new Promise((r) => c2Reconnected.on('sync_complete', r));
    expect(replayed).toEqual([3, 4]);

    c1.disconnect();
    c2Reconnected.disconnect();
  });
});

describe('Predictions & Leaderboard', () => {
  it('validates, locks, scores predictions and updates leaderboard', async () => {
    const fanRes = await signupFan('pred@example.com', 'Predictor One');
    const token = fanRes.body.token;

    const badBucket = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '99+' });
    expect(badBucket.status).toBe(400);

    const okPred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(okPred.status).toBe(201);

    const dupPred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dupPred.status).toBe(409);

    let legalCount = 0;
    while (legalCount < 6) {
      const { ball } = await generateNextBall('demo', hooks);
      if (ball.isLegal) legalCount += 1;
    }

    const fan2 = await signupFan('pred2@example.com', 'Late Fan');
    const lockedPred = await request(app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2.body.token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(lockedPred.status).toBe(400);

    const lbRes = await request(app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    expect(lbRes.body.leaderboard.length).toBe(1);
    expect(lbRes.body.leaderboard[0].username).toBe('Predictor One');
    expect([0, 3, 10]).toContain(lbRes.body.leaderboard[0].totalPoints);
  });
});

describe('Fan Chat, Rate Limiting & Moderation', () => {
  it('enforces moderation (422) and rate limiting (5 msgs / 10s -> 429)', async () => {
    const modFan = await signupFan('modfan@example.com', 'Mod Fan');
    const abusive = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${modFan.body.token}`)
      .send({ text: 'You are an idiot, kill you!' });
    expect(abusive.status).toBe(422);

    const fanRes = await signupFan('chatter@example.com', 'Chatty Fan');
    const token = fanRes.body.token;

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Great shot #${i}!` });
      expect(res.status).toBe(201);
    }

    const rateLimited = await request(app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Message 6!' });
    expect(rateLimited.status).toBe(429);
  });
});

describe('Ask the Match (Database-Grounded AI)', () => {
  it('answers from stored balls and refuses unknown questions without inventing stats', async () => {
    const emptyAsk = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(emptyAsk.status).toBe(200);
    expect(emptyAsk.body.answer).toBe(INSUFFICIENT_DATA_MSG);

    Ball.create({
      matchId: 'demo',
      seq: 1,
      cycleNumber: 1,
      innings: 1,
      over: 1,
      ball: 1,
      batsman: 'Rohit Sharma',
      bowler: 'Mohammed Siraj',
      runs: 6,
      extras: 0,
      wickets: 0,
      totalRuns: 6,
      isLegal: true,
      eventType: 'SIX',
    });

    const topScorerRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who is the top scorer?' });
    expect(topScorerRes.status).toBe(200);
    expect(topScorerRes.body.answer).toContain('Rohit Sharma');
    expect(topScorerRes.body.answer).toContain('6 runs');

    const unknownRes = await request(app)
      .post('/api/matches/demo/ask')
      .send({ question: 'Who won the 1992 Cricket World Cup?' });
    expect(unknownRes.status).toBe(200);
    expect(unknownRes.body.answer).toBe(INSUFFICIENT_DATA_MSG);
  });
});

describe('SQLite File Auto-Creation', () => {
  it('automatically creates the SQLite file on disk when initialized with a file path', async () => {
    closeDB();
    const tempFile = path.join(__dirname, '..', 'data', `test-sqlite-${Date.now()}.sqlite`);
    try {
      initDB(tempFile);
      expect(fs.existsSync(tempFile)).toBe(true);
    } finally {
      closeDB();
      for (const suffix of ['', '-wal', '-shm']) {
        try {
          if (fs.existsSync(`${tempFile}${suffix}`)) fs.unlinkSync(`${tempFile}${suffix}`);
        } catch {}
      }
      initDB(':memory:');
    }
  });
});
