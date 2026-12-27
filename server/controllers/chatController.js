const Match = require('../models/Match');
const Chat = require('../models/Chat');
const { moderateChatMessage } = require('../services/geminiService');
const { broadcastChatMessage } = require('../sockets/socketHub');

const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 1000;
const userMessageTimestamps = new Map();

function checkRateLimit(userId) {
  const now = Date.now();
  const key = String(userId);
  const existing = userMessageTimestamps.get(key) || [];
  const recent = existing.filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);

  if (recent.length >= RATE_LIMIT_MAX) {
    userMessageTimestamps.set(key, recent);
    return false;
  }

  recent.push(now);
  userMessageTimestamps.set(key, recent);
  return true;
}

function resetRateLimitForTests() {
  userMessageTimestamps.clear();
}

/**
 * GET /api/matches/:id/chat
 * Returns the latest 50 chat messages for the match.
 */
async function getChatMessages(req, res) {
  try {
    const { id: matchId } = req.params;
    const match = await Match.findByMatchId(matchId);
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const messages = await Chat.findRecent(matchId, 50);
    return res.status(200).json({ messages });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to load chat messages.' });
  }
}

/**
 * POST /api/matches/:id/chat
 * Authenticated, rate-limited (5 msgs / 10s), AI-moderated chat submission.
 */
async function postChatMessage(req, res) {
  try {
    const { id: matchId } = req.params;
    const { text } = req.body || {};

    if (!text || typeof text !== 'string' || !text.trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const cleanText = text.trim();
    if (cleanText.length > 400) {
      return res.status(400).json({ error: 'Message cannot exceed 400 characters.' });
    }

    const match = await Match.findByMatchId(matchId);
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    if (!checkRateLimit(req.user.id)) {
      return res.status(429).json({
        error: 'Rate limit exceeded. Maximum 5 messages allowed per 10 seconds.',
      });
    }

    const moderation = await moderateChatMessage(cleanText);
    if (!moderation.allowed) {
      return res.status(422).json({
        error: 'Message rejected by moderation.',
        reason: moderation.reason,
      });
    }

    const formatted = await Chat.create({
      userId: req.user.id,
      matchId,
      text: cleanText,
    });

    broadcastChatMessage(matchId, formatted);
    return res.status(201).json({ message: formatted });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to send chat message.' });
  }
}

module.exports = {
  getChatMessages,
  postChatMessage,
  resetRateLimitForTests,
};
