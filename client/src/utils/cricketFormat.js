export function formatOvers(legalBalls) {
  const safe = Math.max(0, Number(legalBalls) || 0);
  return `${Math.floor(safe / 6)}.${safe % 6}`;
}

export function getBallBadge(ball) {
  if (!ball) return { label: '-', cls: 'bg-slate-800 text-slate-300' };
  switch (ball.eventType) {
    case 'FOUR':
      return { label: '4', cls: 'bg-emerald-500 text-slate-950 font-bold' };
    case 'SIX':
      return { label: '6', cls: 'bg-emerald-400 text-slate-950 font-extrabold ring-2 ring-emerald-300/40' };
    case 'WICKET':
      return { label: 'W', cls: 'bg-rose-500 text-white font-bold' };
    case 'WIDE':
      return { label: 'WD', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' };
    case 'NO_BALL':
      return { label: 'NB', cls: 'bg-amber-500/20 text-amber-300 border border-amber-500/40' };
    case 'BYE':
      return { label: 'B1', cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };
    case 'LEG_BYE':
      return { label: 'LB', cls: 'bg-sky-500/20 text-sky-300 border border-sky-500/40' };
    case 'DOT':
      return { label: '•', cls: 'bg-slate-800 text-slate-400' };
    default:
      return { label: String(ball.runs), cls: 'bg-slate-700 text-white font-semibold' };
  }
}

export function computeLiveSummary(match, balls) {
  if (!match) {
    return {
      score: 0,
      wickets: 0,
      legalBalls: 0,
      overs: '0.0',
      runRate: '0.00',
      currentBatsmen: [],
      currentBowler: null,
    };
  }

  if (!balls || balls.length === 0) {
    return {
      score: match.currentScore ?? 0,
      wickets: match.wickets ?? 0,
      legalBalls: match.legalBalls ?? 0,
      overs: formatOvers(match.legalBalls ?? 0),
      runRate: Number(match.currentRunRate ?? 0).toFixed(2),
      currentBatsmen: [],
      currentBowler: null,
    };
  }

  let score = 0;
  let wickets = 0;
  let legalBalls = 0;
  const batsmenMap = new Map();
  const bowlerMap = new Map();

  for (const b of balls) {
    score += b.totalRuns;
    wickets += b.wickets;
    if (b.isLegal) legalBalls += 1;

    const bat = batsmenMap.get(b.batsman) || { name: b.batsman, runs: 0, balls: 0, out: false };
    bat.runs += b.runs;
    if (b.isLegal) bat.balls += 1;
    if (b.wickets > 0) bat.out = true;
    batsmenMap.set(b.batsman, bat);

    const bowl = bowlerMap.get(b.bowler) || { name: b.bowler, legalBalls: 0, runs: 0, wickets: 0 };
    if (b.isLegal) bowl.legalBalls += 1;
    if (b.eventType !== 'BYE' && b.eventType !== 'LEG_BYE') bowl.runs += b.totalRuns;
    bowl.wickets += b.wickets;
    bowlerMap.set(b.bowler, bowl);
  }

  const lastBall = balls[balls.length - 1];
  const activeBatsmen = Array.from(batsmenMap.values()).filter((b) => !b.out).slice(-2);
  const currentBowler = lastBall ? bowlerMap.get(lastBall.bowler) : null;
  const runRate = legalBalls > 0 ? ((score / legalBalls) * 6).toFixed(2) : '0.00';

  return {
    score,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate,
    currentBatsmen: activeBatsmen,
    currentBowler,
  };
}
