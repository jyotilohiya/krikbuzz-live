const Match = require('../models/Match');
const { answerMatchQuestion } = require('../services/geminiService');

/**
 * POST /api/matches/:id/ask
 * Answers fan questions strictly grounded in stored database match data.
 */
async function askMatch(req, res) {
  try {
    const { id: matchId } = req.params;
    const { question } = req.body || {};

    if (!question || typeof question !== 'string' || !question.trim()) {
      return res.status(400).json({ error: 'Question is required.' });
    }

    const match = await Match.findByMatchId(matchId);
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const answer = await answerMatchQuestion(matchId, question.trim());
    return res.status(200).json({ answer });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to answer match question.' });
  }
}

module.exports = { askMatch };
