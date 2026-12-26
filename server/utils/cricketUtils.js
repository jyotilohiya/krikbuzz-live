const Ball = require('../models/Ball');

/**
 * Formats legal ball count into standard cricket overs notation (e.g., 33 -> "5.3").
 */
function formatOvers(legalBalls) {
  const safeBalls = Math.max(0, Number(legalBalls) || 0);
  const completedOvers = Math.floor(safeBalls / 6);
  const ballsInCurrentOver = safeBalls % 6;
  return `${completedOvers}.${ballsInCurrentOver}`;
}

/**
 * Calculates run rate from actual total runs and legal deliveries.
 */
function calculateRunRate(totalRuns, legalBalls) {
  if (!legalBalls || legalBalls <= 0) return 0;
  return Number(((totalRuns / legalBalls) * 6).toFixed(2));
}

/**
 * Maps total runs in an over to the prediction bucket.
 */
function getPredictionBucket(runsInOver) {
  if (runsInOver <= 5) return '0-5';
  if (runsInOver <= 10) return '6-10';
  return '11+';
}

/**
 * Scores a user prediction against the actual bucket.
 * 10 pts = exact match, 3 pts = adjacent bucket, 0 pts = otherwise.
 */
function scorePredictionBucket(predictedBucket, actualBucket) {
  const order = ['0-5', '6-10', '11+'];
  const predIdx = order.indexOf(predictedBucket);
  const actualIdx = order.indexOf(actualBucket);

  if (predIdx === -1 || actualIdx === -1) return 0;
  const diff = Math.abs(predIdx - actualIdx);
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

/**
 * Recalculates scoreboard totals directly from stored Ball rows in SQLite.
 */
function calculateScoreboardFromBalls(matchId, cycleNumber, innings) {
  const balls = Ball.findByMatchCycleInnings(matchId, cycleNumber, innings);

  let currentScore = 0;
  let wickets = 0;
  let legalBalls = 0;

  const batsmanMap = new Map();
  const bowlerMap = new Map();

  for (const b of balls) {
    currentScore += b.totalRuns;
    wickets += b.wickets;
    if (b.isLegal) {
      legalBalls += 1;
    }

    const bat = batsmanMap.get(b.batsman) || {
      name: b.batsman,
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      out: false,
    };
    bat.runs += b.runs;
    if (b.isLegal) {
      bat.balls += 1;
    }
    if (b.eventType === 'FOUR') bat.fours += 1;
    if (b.eventType === 'SIX') bat.sixes += 1;
    if (b.wickets > 0) bat.out = true;
    batsmanMap.set(b.batsman, bat);

    const bowl = bowlerMap.get(b.bowler) || {
      name: b.bowler,
      legalBalls: 0,
      runsConceded: 0,
      wickets: 0,
    };
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.eventType !== 'BYE' && b.eventType !== 'LEG_BYE') {
      bowl.runsConceded += b.totalRuns;
    }
    bowl.wickets += b.wickets;
    bowlerMap.set(b.bowler, bowl);
  }

  const currentRunRate = calculateRunRate(currentScore, legalBalls);

  return {
    currentScore,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    currentRunRate,
    batsmen: Array.from(batsmanMap.values()),
    bowlers: Array.from(bowlerMap.values()).map((bw) => ({
      ...bw,
      overs: formatOvers(bw.legalBalls),
      economy: calculateRunRate(bw.runsConceded, bw.legalBalls),
    })),
    totalDeliveries: balls.length,
  };
}

module.exports = {
  formatOvers,
  calculateRunRate,
  getPredictionBucket,
  scorePredictionBucket,
  calculateScoreboardFromBalls,
};
