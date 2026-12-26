const { getDB } = require('../config/db');

function formatMatch(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    matchId: row.matchId,
    title: row.title,
    teams: JSON.parse(row.teamsJson),
    innings: row.innings,
    status: row.status,
    battingTeam: row.battingTeam,
    bowlingTeam: row.bowlingTeam,
    currentScore: row.currentScore,
    wickets: row.wickets,
    legalBalls: row.legalBalls,
    currentRunRate: row.currentRunRate,
    firstInningsScore: row.firstInningsScore,
    firstInningsWickets: row.firstInningsWickets,
    target: row.target,
    totalOvers: row.totalOvers,
    sequenceCounter: row.sequenceCounter,
    cycleStartSeq: row.cycleStartSeq,
    cycleNumber: row.cycleNumber,
    resultText: row.resultText,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const Match = {
  findAll() {
    const db = getDB();
    const rows = db.prepare('SELECT * FROM matches ORDER BY id ASC').all();
    return rows.map(formatMatch);
  },

  findByMatchId(matchId) {
    const db = getDB();
    const row = db.prepare('SELECT * FROM matches WHERE matchId = ?').get(matchId);
    return formatMatch(row);
  },

  create(data) {
    const db = getDB();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO matches (
        matchId, title, teamsJson, innings, status, battingTeam, bowlingTeam,
        currentScore, wickets, legalBalls, currentRunRate,
        firstInningsScore, firstInningsWickets, target, totalOvers,
        sequenceCounter, cycleStartSeq, cycleNumber, resultText, createdAt, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      data.matchId,
      data.title || 'Krikbuzz Premier Clash',
      JSON.stringify(data.teams),
      data.innings ?? 1,
      data.status || 'live',
      data.battingTeam,
      data.bowlingTeam,
      data.currentScore ?? 0,
      data.wickets ?? 0,
      data.legalBalls ?? 0,
      data.currentRunRate ?? 0,
      data.firstInningsScore ?? 0,
      data.firstInningsWickets ?? 0,
      data.target ?? null,
      data.totalOvers ?? 20,
      data.sequenceCounter ?? 0,
      data.cycleStartSeq ?? 1,
      data.cycleNumber ?? 1,
      data.resultText ?? '',
      now,
      now
    );
    return this.findByMatchId(data.matchId);
  },

  /**
   * Atomically increments and returns the next sequenceCounter for a match.
   */
  incrementSequenceCounter(matchId) {
    const db = getDB();
    const now = new Date().toISOString();
    const row = db
      .prepare(
        `UPDATE matches
         SET sequenceCounter = sequenceCounter + 1, updatedAt = ?
         WHERE matchId = ?
         RETURNING sequenceCounter`
      )
      .get(now, matchId);
    return row ? row.sequenceCounter : null;
  },

  updateByMatchId(matchId, fields) {
    const db = getDB();
    const allowed = [
      'innings',
      'status',
      'battingTeam',
      'bowlingTeam',
      'currentScore',
      'wickets',
      'legalBalls',
      'currentRunRate',
      'firstInningsScore',
      'firstInningsWickets',
      'target',
      'sequenceCounter',
      'cycleStartSeq',
      'cycleNumber',
      'resultText',
    ];
    const keys = Object.keys(fields).filter((k) => allowed.includes(k));
    if (keys.length === 0) return this.findByMatchId(matchId);

    const sets = keys.map((k) => `${k} = ?`).join(', ');
    const values = keys.map((k) => fields[k]);
    const now = new Date().toISOString();

    db.prepare(`UPDATE matches SET ${sets}, updatedAt = ? WHERE matchId = ?`).run(
      ...values,
      now,
      matchId
    );
    return this.findByMatchId(matchId);
  },
};

module.exports = Match;
