const { getDB } = require('../config/db');
const Match = require('../models/Match');
const Ball = require('../models/Ball');
const Prediction = require('../models/Prediction');
const {
  calculateScoreboardFromBalls,
  getPredictionBucket,
  scorePredictionBucket,
} = require('../utils/cricketUtils');

const DEMO_MATCH_ID = 'demo';

const DEFAULT_TEAMS = {
  teamA: {
    name: 'Mumbai Strikers',
    shortName: 'MS',
    players: [
      'Rohit Sharma',
      'Ishan Kishan',
      'Suryakumar Yadav',
      'Tilak Varma',
      'Hardik Pandya',
      'Tim David',
      'Nehal Wadhera',
      'Piyush Chawla',
      'Jasprit Bumrah',
      'Gerald Coetzee',
      'Akash Madhwal',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Gerald Coetzee',
      'Hardik Pandya',
      'Piyush Chawla',
      'Akash Madhwal',
    ],
  },
  teamB: {
    name: 'Bengaluru Royals',
    shortName: 'BR',
    players: [
      'Virat Kohli',
      'Faf du Plessis',
      'Rajat Patidar',
      'Glenn Maxwell',
      'Cameron Green',
      'Dinesh Karthik',
      'Anuj Rawat',
      'Karn Sharma',
      'Mohammed Siraj',
      'Lockie Ferguson',
      'Yash Dayal',
    ],
    bowlers: [
      'Mohammed Siraj',
      'Lockie Ferguson',
      'Yash Dayal',
      'Glenn Maxwell',
      'Karn Sharma',
    ],
  },
};

const DELIVERY_OUTCOMES = [
  { eventType: 'DOT', runs: 0, extras: 0, wickets: 0, isLegal: true, weight: 28 },
  { eventType: 'SINGLE', runs: 1, extras: 0, wickets: 0, isLegal: true, weight: 30 },
  { eventType: 'DOUBLE', runs: 2, extras: 0, wickets: 0, isLegal: true, weight: 11 },
  { eventType: 'TRIPLE', runs: 3, extras: 0, wickets: 0, isLegal: true, weight: 2 },
  { eventType: 'FOUR', runs: 4, extras: 0, wickets: 0, isLegal: true, weight: 12 },
  { eventType: 'SIX', runs: 6, extras: 0, wickets: 0, isLegal: true, weight: 6 },
  { eventType: 'WICKET', runs: 0, extras: 0, wickets: 1, isLegal: true, weight: 4 },
  { eventType: 'WIDE', runs: 0, extras: 1, wickets: 0, isLegal: false, weight: 3 },
  { eventType: 'NO_BALL', runs: 0, extras: 1, wickets: 0, isLegal: false, weight: 2 },
  { eventType: 'BYE', runs: 0, extras: 1, wickets: 0, isLegal: true, weight: 1 },
  { eventType: 'LEG_BYE', runs: 0, extras: 1, wickets: 0, isLegal: true, weight: 1 },
];

const TOTAL_WEIGHT = DELIVERY_OUTCOMES.reduce((sum, item) => sum + item.weight, 0);

function pickRandomOutcome() {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const outcome of DELIVERY_OUTCOMES) {
    roll -= outcome.weight;
    if (roll <= 0) return outcome;
  }
  return DELIVERY_OUTCOMES[0];
}

function buildFallbackCommentary(ball) {
  const { batsman, bowler, eventType, totalRuns } = ball;
  switch (eventType) {
    case 'FOUR':
      return `${batsman} leans into the drive and creams ${bowler} through the covers for FOUR!`;
    case 'SIX':
      return `Massive hit! ${batsman} launches ${bowler} high over deep mid-wicket for a SIX!`;
    case 'WICKET':
      return `OUT! ${bowler} strikes! ${batsman} has to walk back to the pavilion.`;
    case 'WIDE':
      return `Wide called by the umpire. ${bowler} drifts down the leg side, 1 extra added.`;
    case 'NO_BALL':
      return `No-ball! ${bowler} oversteps the crease, 1 extra run and a free hit coming up.`;
    case 'BYE':
      return `${bowler} beats the bat and they sneak a bye (${totalRuns} extra).`;
    case 'LEG_BYE':
      return `Off the pads from ${batsman} and they cross for a leg bye.`;
    case 'SINGLE':
      return `${batsman} nudges ${bowler} into the gap for a quick single.`;
    case 'DOUBLE':
      return `Good running! ${batsman} places it into the deep and comes back for two.`;
    case 'TRIPLE':
      return `Great placement by ${batsman}, they push hard and run three.`;
    default:
      return `Solid delivery from ${bowler}, ${batsman} defends cleanly for no run.`;
  }
}

/**
 * Ensures the always-running demo match exists in SQLite.
 */
async function ensureDemoMatch() {
  let match = Match.findByMatchId(DEMO_MATCH_ID);
  if (!match) {
    match = Match.create({
      matchId: DEMO_MATCH_ID,
      title: 'Krikbuzz Premier Clash: Mumbai Strikers vs Bengaluru Royals',
      teams: DEFAULT_TEAMS,
      innings: 1,
      status: 'live',
      battingTeam: DEFAULT_TEAMS.teamA.name,
      bowlingTeam: DEFAULT_TEAMS.teamB.name,
      currentScore: 0,
      wickets: 0,
      legalBalls: 0,
      currentRunRate: 0,
      totalOvers: 20,
      sequenceCounter: 0,
      cycleStartSeq: 1,
      cycleNumber: 1,
    });
  }
  return match;
}

/**
 * Scores all pending predictions for a completed over.
 */
async function scoreOverPredictions(matchId, innings, completedOver, cycleNumber) {
  const overBalls = Ball.findOverBalls(matchId, cycleNumber, innings, completedOver);
  if (overBalls.length === 0) return [];

  const totalRunsInOver = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
  const actualBucket = getPredictionBucket(totalRunsInOver);

  const pendingPredictions = Prediction.findPendingByOver(matchId, innings, completedOver);
  const scored = [];
  for (const pred of pendingPredictions) {
    const pts = scorePredictionBucket(pred.bucket, actualBucket);
    scored.push(Prediction.markScored(pred.id, pts));
  }
  return scored;
}

/**
 * Generates and persists one ball atomically inside a SQLite transaction.
 */
async function generateNextBall(matchId = DEMO_MATCH_ID, hooks = {}) {
  const db = getDB();

  let match = Match.findByMatchId(matchId);
  if (!match && matchId === DEMO_MATCH_ID) {
    match = await ensureDemoMatch();
  }
  if (!match) {
    throw new Error(`Match "${matchId}" not found`);
  }

  // If demo match completed, start a fresh cycle without resetting sequenceCounter
  if (match.status === 'completed') {
    const resetTx = db.transaction(() => {
      const updated = Match.updateByMatchId(matchId, {
        cycleNumber: match.cycleNumber + 1,
        cycleStartSeq: match.sequenceCounter + 1,
        innings: 1,
        status: 'live',
        battingTeam: match.teams.teamA.name,
        bowlingTeam: match.teams.teamB.name,
        currentScore: 0,
        wickets: 0,
        legalBalls: 0,
        currentRunRate: 0,
        firstInningsScore: 0,
        firstInningsWickets: 0,
        target: null,
        resultText: '',
      });
      Prediction.deleteByMatch(matchId);
      return updated;
    });

    const resetMatch = resetTx();
    if (hooks.onMatchUpdated) hooks.onMatchUpdated(resetMatch);
    return { reset: true, match: resetMatch };
  }

  const battingSide =
    match.battingTeam === match.teams.teamA.name ? match.teams.teamA : match.teams.teamB;
  const bowlingSide =
    match.bowlingTeam === match.teams.teamA.name ? match.teams.teamA : match.teams.teamB;

  const currentOverIndex = Math.floor(match.legalBalls / 6);
  const overNumber = currentOverIndex + 1;
  const outcome = pickRandomOutcome();

  const batsmanIndex = Math.min(match.wickets, battingSide.players.length - 1);
  const batsman = battingSide.players[batsmanIndex];
  const bowler = bowlingSide.bowlers[currentOverIndex % bowlingSide.bowlers.length];

  const newLegalBalls = outcome.isLegal ? match.legalBalls + 1 : match.legalBalls;
  const ballInOver = outcome.isLegal ? ((newLegalBalls - 1) % 6) + 1 : match.legalBalls % 6;
  const totalRuns = outcome.runs + outcome.extras;

  // Atomic SQLite transaction: increment sequenceCounter, insert Ball, update Match scoreboard
  const txResult = db.transaction(() => {
    const seq = Match.incrementSequenceCounter(matchId);

    const ballDoc = Ball.create({
      matchId,
      seq,
      cycleNumber: match.cycleNumber,
      innings: match.innings,
      over: overNumber,
      ball: ballInOver,
      batsman,
      bowler,
      runs: outcome.runs,
      extras: outcome.extras,
      wickets: outcome.wickets,
      totalRuns,
      isLegal: outcome.isLegal,
      eventType: outcome.eventType,
      commentary: buildFallbackCommentary({
        batsman,
        bowler,
        eventType: outcome.eventType,
        totalRuns,
      }),
      timestamp: new Date().toISOString(),
    });

    const scoreboard = calculateScoreboardFromBalls(
      matchId,
      match.cycleNumber,
      match.innings
    );

    const matchPatch = {
      currentScore: scoreboard.currentScore,
      wickets: scoreboard.wickets,
      legalBalls: scoreboard.legalBalls,
      currentRunRate: scoreboard.currentRunRate,
    };

    const maxLegalBalls = match.totalOvers * 6;
    if (match.innings === 1) {
      if (scoreboard.wickets >= 10 || scoreboard.legalBalls >= maxLegalBalls) {
        matchPatch.firstInningsScore = scoreboard.currentScore;
        matchPatch.firstInningsWickets = scoreboard.wickets;
        matchPatch.target = scoreboard.currentScore + 1;
        matchPatch.innings = 2;
        matchPatch.battingTeam = match.teams.teamB.name;
        matchPatch.bowlingTeam = match.teams.teamA.name;
        matchPatch.currentScore = 0;
        matchPatch.wickets = 0;
        matchPatch.legalBalls = 0;
        matchPatch.currentRunRate = 0;
      }
    } else if (match.innings === 2) {
      if (match.target && scoreboard.currentScore >= match.target) {
        matchPatch.status = 'completed';
        matchPatch.resultText = `${match.battingTeam} won by ${10 - scoreboard.wickets} wickets!`;
      } else if (scoreboard.wickets >= 10 || scoreboard.legalBalls >= maxLegalBalls) {
        matchPatch.status = 'completed';
        if (scoreboard.currentScore === match.firstInningsScore) {
          matchPatch.resultText = 'Match tied!';
        } else {
          const margin = match.firstInningsScore - scoreboard.currentScore;
          matchPatch.resultText = `${match.bowlingTeam} won by ${margin} runs!`;
        }
      }
    }

    const updatedMatch = Match.updateByMatchId(matchId, matchPatch);
    return { ballDoc, updatedMatch, scoreboard };
  })();

  const { ballDoc, updatedMatch, scoreboard } = txResult;

  // Broadcast immediately without waiting for AI commentary
  if (hooks.onBallCreated) {
    hooks.onBallCreated(ballDoc);
  }

  // Trigger async AI commentary without blocking live feed
  if (hooks.onCommentaryNeeded) {
    hooks.onCommentaryNeeded(ballDoc);
  }

  // Score predictions when an over completes on a legal delivery
  if (outcome.isLegal && scoreboard.legalBalls > 0 && scoreboard.legalBalls % 6 === 0) {
    const scored = await scoreOverPredictions(
      matchId,
      match.innings,
      overNumber,
      match.cycleNumber
    );
    if (scored.length > 0 && hooks.onPredictionsScored) {
      hooks.onPredictionsScored({ matchId, innings: match.innings, over: overNumber });
    }
  }

  if (hooks.onMatchUpdated) {
    hooks.onMatchUpdated(updatedMatch);
  }

  return { ball: ballDoc, match: updatedMatch };
}

class DemoSimulatorRunner {
  constructor() {
    this.timer = null;
    this.isTicking = false;
    this.hooks = {};
  }

  setHooks(hooks) {
    this.hooks = hooks || {};
  }

  start(intervalMs = 3000) {
    if (this.timer) return;
    console.log(`Starting continuous demo match simulator (${intervalMs}ms interval)...`);
    this.timer = setInterval(async () => {
      if (this.isTicking) return;
      this.isTicking = true;
      try {
        await generateNextBall(DEMO_MATCH_ID, this.hooks);
      } catch (err) {
        console.error('Simulator tick error:', err.message);
      } finally {
        this.isTicking = false;
      }
    }, intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

const demoSimulator = new DemoSimulatorRunner();

module.exports = {
  DEMO_MATCH_ID,
  ensureDemoMatch,
  generateNextBall,
  scoreOverPredictions,
  buildFallbackCommentary,
  demoSimulator,
};
