const express = require('express');
const { protect, adminOnly } = require('../middleware/auth');
const {
  getMatches,
  getMatchBalls,
  createSimulateHandler,
} = require('../controllers/matchController');
const {
  submitPrediction,
  getMyPredictions,
  getLeaderboard,
} = require('../controllers/predictionController');
const { getChatMessages, postChatMessage } = require('../controllers/chatController');
const { askMatch } = require('../controllers/askController');

function createMatchRouter(getSimulatorHooks) {
  const router = express.Router();

  router.get('/', getMatches);
  router.get('/:id/balls', getMatchBalls);
  router.post('/:id/simulate', protect, adminOnly, createSimulateHandler(getSimulatorHooks));

  router.post('/:id/predictions', protect, submitPrediction);
  router.get('/:id/predictions', protect, getMyPredictions);
  router.get('/:id/leaderboard', getLeaderboard);

  router.get('/:id/chat', getChatMessages);
  router.post('/:id/chat', protect, postChatMessage);

  router.post('/:id/ask', askMatch);

  return router;
}

module.exports = createMatchRouter;
