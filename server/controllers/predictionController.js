const Match = require('../models/Match');
const Ball = require('../models/Ball');
const Prediction = require('../models/Prediction');

const VALID_BUCKETS = ['0-5', '6-10', '11+'];

function isUniqueConstraintError(err) {
  const msg = String(err?.message || '');
  return err?.code === 'SQLITE_CONSTRAINT_UNIQUE' || msg.includes('UNIQUE constraint failed');
}

/**
 * POST /api/matches/:id/predictions
 * Submits a fan's runs-in-over prediction before the over begins.
 */
async function submitPrediction(req, res) {
  try {
    const { id: matchId } = req.params;
    const { innings, over, bucket } = req.body || {};

    if (![1, 2].includes(Number(innings))) {
      return res.status(400).json({ error: 'Innings must be 1 or 2.' });
    }

    const overNum = Number(over);
    if (!Number.isInteger(overNum) || overNum < 1) {
      return res.status(400).json({ error: 'Over must be a positive integer.' });
    }

    if (!VALID_BUCKETS.includes(bucket)) {
      return res.status(400).json({
        error: `Invalid prediction bucket. Must be one of: ${VALID_BUCKETS.join(', ')}`,
      });
    }

    const match = await Match.findByMatchId(matchId);
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    if (match.status !== 'live') {
      return res.status(400).json({ error: 'Match is not currently live for predictions.' });
    }

    if (overNum > match.totalOvers) {
      return res.status(400).json({ error: `Over cannot exceed ${match.totalOvers}.` });
    }

    const inningsNum = Number(innings);
    if (inningsNum < match.innings) {
      return res.status(400).json({ error: 'Predictions for a completed innings are locked.' });
    }

    const overAlreadyStarted = await Ball.existsInOver(
      matchId,
      match.cycleNumber,
      inningsNum,
      overNum
    );

    if (overAlreadyStarted) {
      return res.status(400).json({
        error: `Predictions for Innings ${inningsNum}, Over ${overNum} are locked because the over has already started.`,
      });
    }

    const existing = await Prediction.findOne({
      userId: req.user.id,
      matchId,
      innings: inningsNum,
      over: overNum,
    });

    if (existing) {
      return res.status(409).json({
        error: 'You have already submitted a prediction for this innings and over.',
      });
    }

    const prediction = await Prediction.create({
      userId: req.user.id,
      matchId,
      cycleNumber: match.cycleNumber,
      innings: inningsNum,
      over: overNum,
      bucket,
    });

    return res.status(201).json({ prediction });
  } catch (err) {
    if (isUniqueConstraintError(err)) {
      return res.status(409).json({
        error: 'You have already submitted a prediction for this innings and over.',
      });
    }
    return res.status(500).json({ error: 'Failed to submit prediction.' });
  }
}

/**
 * GET /api/matches/:id/predictions
 * Returns the authenticated user's predictions for a match.
 */
async function getMyPredictions(req, res) {
  try {
    const { id: matchId } = req.params;
    const predictions = await Prediction.findByUserAndMatch(req.user.id, matchId);
    return res.status(200).json({ predictions });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load predictions.' });
  }
}

/**
 * GET /api/matches/:id/leaderboard
 * Aggregates prediction points per user and returns sorted rankings.
 */
async function getLeaderboard(req, res) {
  try {
    const { id: matchId } = req.params;

    const match = await Match.findByMatchId(matchId);
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const leaderboard = await Prediction.getLeaderboard(matchId);
    return res.status(200).json({ leaderboard });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load leaderboard.' });
  }
}

module.exports = {
  submitPrediction,
  getMyPredictions,
  getLeaderboard,
};
