const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/authRoutes');
const createMatchRouter = require('./routes/matchRoutes');
const { checkDBHealth } = require('./config/db');

function createApp(getSimulatorHooks) {
  const app = express();

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  app.get('/api/health/db', async (req, res) => {
    const health = await checkDBHealth();
    res.status(health.ok ? 200 : 503).json(health);
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/matches', createMatchRouter(getSimulatorHooks));

  app.use((req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

module.exports = createApp;
