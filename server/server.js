require('dotenv').config();
const http = require('http');
const { initDB, closeDB } = require('./config/db');
const createApp = require('./app');
const Ball = require('./models/Ball');
const seedAdmin = require('./utils/seedAdmin');
const { ensureDemoMatch, demoSimulator } = require('./simulator/ballSimulator');
const { generateBallCommentary } = require('./services/geminiService');
const {
  initSocketHub,
  broadcastBall,
  broadcastMatchUpdate,
  broadcastCommentaryUpdate,
  broadcastLeaderboardUpdate,
} = require('./sockets/socketHub');

const PORT = process.env.PORT || 5000;

function createSimulatorHooks() {
  return {
    onBallCreated: (ball) => broadcastBall(ball),
    onMatchUpdated: (match) => broadcastMatchUpdate(match),
    onPredictionsScored: ({ matchId }) => broadcastLeaderboardUpdate(matchId),
    onCommentaryNeeded: (ball) => {
      generateBallCommentary(ball)
        .then((aiText) => {
          if (!aiText) return;
          const updated = Ball.updateCommentary(ball.id, aiText);
          if (updated) {
            broadcastCommentaryUpdate(updated);
          }
        })
        .catch(() => {
          // Fallback commentary is already persisted on the ball
        });
    },
  };
}

async function startServer() {
  initDB();
  await seedAdmin();
  await ensureDemoMatch();

  const hooks = createSimulatorHooks();
  const app = createApp(() => hooks);
  const httpServer = http.createServer(app);

  initSocketHub(httpServer, process.env.CLIENT_URL || '*');

  demoSimulator.setHooks(hooks);
  demoSimulator.start(3000);

  httpServer.listen(PORT, () => {
    console.log(`Krikbuzz Live server running on port ${PORT}`);
  });

  const shutdown = () => {
    demoSimulator.stop();
    httpServer.close(() => {
      closeDB();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
