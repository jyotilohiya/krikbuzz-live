const { GoogleGenAI } = require('@google/genai');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const { calculateScoreboardFromBalls } = require('../utils/cricketUtils');

const INSUFFICIENT_DATA_MSG = "I don't have enough match data to answer that question.";

const UNSAFE_PATTERNS = [
  /\b(fuck|shit|bitch|asshole|bastard|dick|pussy|cunt|slut|whore|moron|idiot|stupid)\b/i,
  /\b(kill\s+you|kill\s+yourself|die\b|murder|bomb|terrorist|attack\s+you)\b/i,
  /\b(hate\s+you|racist|slur|nigger|faggot|retard)\b/i,
  /(http:\/\/|https:\/\/|www\.|bit\.ly|t\.me\/|buy\s+now|free\s+money|crypto\s+giveaway)/i,
];

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'your_google_gemini_api_key') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

function withTimeout(promise, ms = 5000) {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Gemini request timed out')), ms)
    ),
  ]);
}

/**
 * Generates one concise AI commentary line using ONLY the provided delivery data.
 * Never throws; returns null on failure so the caller keeps the fallback commentary.
 */
async function generateBallCommentary(ball) {
  const ai = getGeminiClient();
  if (!ai) return null;

  const prompt = [
    'You are a live cricket commentator. Write ONE exciting, concise commentary sentence (max 22 words) for this exact delivery.',
    'Use ONLY the facts below. Do NOT invent player stats, match totals, or other players.',
    JSON.stringify({
      innings: ball.innings,
      over: ball.over,
      ball: ball.ball,
      batsman: ball.batsman,
      bowler: ball.bowler,
      eventType: ball.eventType,
      runs: ball.runs,
      extras: ball.extras,
      wickets: ball.wickets,
      totalRuns: ball.totalRuns,
    }),
  ].join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      }),
      5000
    );
    const text = (response?.text || '').trim().replace(/^["']|["']$/g, '');
    return text || null;
  } catch (err) {
    return null;
  }
}

function fallbackModerateText(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) {
    return { allowed: false, reason: 'Empty message.' };
  }

  for (const pattern of UNSAFE_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        allowed: false,
        reason: 'Message violates community safety policy.',
      };
    }
  }

  if (/(.)\1{7,}/.test(trimmed)) {
    return { allowed: false, reason: 'Spam or repeated characters detected.' };
  }

  return { allowed: true, reason: 'Passed safety check.' };
}

async function moderateChatMessage(text) {
  const localCheck = fallbackModerateText(text);
  if (!localCheck.allowed) {
    return localCheck;
  }

  const ai = getGeminiClient();
  if (!ai) {
    return localCheck;
  }

  const prompt = [
    'Moderate this live cricket fan chat message.',
    'Reject if it contains abusive language, harassment, threats, hate speech, explicit inappropriate content, or spam.',
    'Respond ONLY with valid JSON: {"allowed": true|false, "reason": "short explanation"}',
    `Message: ${JSON.stringify(text)}`,
  ].join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        },
      }),
      5000
    );

    const raw = (response?.text || '').trim();
    const parsed = JSON.parse(raw);
    if (typeof parsed.allowed === 'boolean') {
      return {
        allowed: parsed.allowed,
        reason: parsed.reason || (parsed.allowed ? 'Allowed' : 'Rejected by AI moderation.'),
      };
    }
    return fallbackModerateText(text);
  } catch (err) {
    return fallbackModerateText(text);
  }
}

/**
 * Builds grounded match context directly from SQLite Match and Ball tables.
 */
function buildGroundedMatchContext(matchId) {
  const match = Match.findByMatchId(matchId);
  if (!match) return null;

  const balls = Ball.findByMatchCycleInnings(matchId, match.cycleNumber, match.innings);
  if (balls.length === 0) {
    return { match, balls, scoreboard: null, lastOverRuns: null };
  }

  const scoreboard = calculateScoreboardFromBalls(
    matchId,
    match.cycleNumber,
    match.innings
  );

  const latestOver = balls[balls.length - 1].over;
  const completedOver =
    scoreboard.legalBalls >= 6 && scoreboard.legalBalls % 6 === 0
      ? latestOver
      : latestOver > 1
      ? latestOver - 1
      : latestOver;

  const lastOverBalls = balls.filter((b) => b.over === completedOver);
  const lastOverRuns = lastOverBalls.reduce((sum, b) => sum + b.totalRuns, 0);

  const sortedBatsmen = [...scoreboard.batsmen].sort((a, b) => b.runs - a.runs);
  const topScorer = sortedBatsmen[0] || null;

  return {
    match,
    balls,
    scoreboard,
    topScorer,
    lastOverNumber: completedOver,
    lastOverRuns,
  };
}

function answerFromGroundedContext(question, ctx) {
  if (!ctx || !ctx.scoreboard || ctx.balls.length === 0) {
    return INSUFFICIENT_DATA_MSG;
  }

  const q = question.toLowerCase();
  const { match, scoreboard, topScorer, lastOverNumber, lastOverRuns } = ctx;

  if (q.includes('top scorer') || q.includes('highest') || q.includes('most runs')) {
    if (!topScorer) return INSUFFICIENT_DATA_MSG;
    return `The top scorer is ${topScorer.name} with ${topScorer.runs} runs off ${topScorer.balls} balls (${topScorer.fours} fours, ${topScorer.sixes} sixes).`;
  }

  if (q.includes('current score') || q.includes('what is the score') || q.includes('score?')) {
    return `${match.battingTeam} are ${scoreboard.currentScore}/${scoreboard.wickets} in ${scoreboard.overs} overs (Innings ${match.innings}).`;
  }

  if (q.includes('wicket')) {
    return `${scoreboard.wickets} wicket${scoreboard.wickets === 1 ? '' : 's'} have fallen so far for ${match.battingTeam}.`;
  }

  if (q.includes('run rate') || q.includes('crr')) {
    return `The current run rate is ${scoreboard.currentRunRate} runs per over.`;
  }

  if (q.includes('last over')) {
    return `${lastOverRuns} runs were scored in over ${lastOverNumber}.`;
  }

  if (q.includes('which team is batting') || q.includes('who is batting') || q.includes('batting team')) {
    return `${match.battingTeam} are currently batting against ${match.bowlingTeam}.`;
  }

  if (q.includes('how many balls') || q.includes('deliveries')) {
    return `${scoreboard.legalBalls} legal balls (${scoreboard.overs} overs) and ${scoreboard.totalDeliveries} total deliveries have been bowled in this innings.`;
  }

  return INSUFFICIENT_DATA_MSG;
}

async function answerMatchQuestion(matchId, question) {
  const ctx = buildGroundedMatchContext(matchId);
  if (!ctx || !ctx.scoreboard || ctx.balls.length === 0) {
    return INSUFFICIENT_DATA_MSG;
  }

  const ai = getGeminiClient();
  if (!ai) {
    return answerFromGroundedContext(question, ctx);
  }

  const facts = {
    matchId: ctx.match.matchId,
    title: ctx.match.title,
    status: ctx.match.status,
    innings: ctx.match.innings,
    battingTeam: ctx.match.battingTeam,
    bowlingTeam: ctx.match.bowlingTeam,
    target: ctx.match.target,
    currentScore: ctx.scoreboard.currentScore,
    wickets: ctx.scoreboard.wickets,
    overs: ctx.scoreboard.overs,
    legalBalls: ctx.scoreboard.legalBalls,
    totalDeliveries: ctx.scoreboard.totalDeliveries,
    currentRunRate: ctx.scoreboard.currentRunRate,
    topScorer: ctx.topScorer,
    batsmen: ctx.scoreboard.batsmen,
    bowlers: ctx.scoreboard.bowlers,
    lastOverNumber: ctx.lastOverNumber,
    lastOverRuns: ctx.lastOverRuns,
  };

  const prompt = [
    'You are the Krikbuzz Live "Ask the Match" AI assistant.',
    'Answer the user question using ONLY the verified database facts provided below.',
    'NEVER invent statistics, player names, scores, or match events.',
    `If the question cannot be answered from the provided facts, reply with EXACTLY: "${INSUFFICIENT_DATA_MSG}"`,
    '',
    'VERIFIED MATCH DATA:',
    JSON.stringify(facts),
    '',
    `USER QUESTION: ${question}`,
  ].join('\n');

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      }),
      6000
    );
    const answer = (response?.text || '').trim();
    return answer || answerFromGroundedContext(question, ctx);
  } catch (err) {
    return answerFromGroundedContext(question, ctx);
  }
}

module.exports = {
  INSUFFICIENT_DATA_MSG,
  generateBallCommentary,
  moderateChatMessage,
  fallbackModerateText,
  answerMatchQuestion,
};
