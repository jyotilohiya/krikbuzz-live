const Match = require('../models/Match');
const Ball = require('../models/Ball');
const { ensureDemoMatch, generateNextBall } = require('../simulator/ballSimulator');
const { calculateScoreboardFromBalls, formatOvers } = require('../utils/cricketUtils');

/**
 * GET /api/matches
 * Returns all matches with live scoreboard details calculated from stored balls.
 */
async function getMatches(req, res) {
  try {
    await ensureDemoMatch();
    const matches = Match.findAll();

    const enriched = matches.map((m) => {
      const scoreboard = calculateScoreboardFromBalls(m.matchId, m.cycleNumber, m.innings);
      return {
        ...m,
        overs: formatOvers(m.legalBalls),
        scoreboard,
      };
    });

    return res.status(200).json({ matches: enriched });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load matches.' });
  }
}

/**
 * GET /api/matches/:id/balls?since=0
 * Returns every ball with seq > since in ascending sequence order.
 */
async function getMatchBalls(req, res) {
  try {
    const { id } = req.params;
    const since = Math.max(0, Number.parseInt(req.query.since, 10) || 0);

    const match = Match.findByMatchId(id);
    if (!match) {
      return res.status(404).json({ error: `Match "${id}" not found.` });
    }

    const balls = Ball.findSince(id, since);
    return res.status(200).json({ balls });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to fetch match deliveries.' });
  }
}

/**
 * POST /api/matches/:id/simulate
 * Admin-only endpoint to manually trigger the next ball delivery.
 */
function createSimulateHandler(getSimulatorHooks) {
  return async function simulateBall(req, res) {
    try {
      const { id } = req.params;
      const hooks = typeof getSimulatorHooks === 'function' ? getSimulatorHooks() : {};
      const result = await generateNextBall(id, hooks);
      return res.status(200).json(result);
    } catch (err) {
      if (err.message && err.message.includes('not found')) {
        return res.status(404).json({ error: err.message });
      }
      return res.status(500).json({ error: 'Failed to simulate delivery.' });
    }
  };
}

module.exports = {
  getMatches,
  getMatchBalls,
  createSimulateHandler,
};
