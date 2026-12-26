const { getDB } = require('../config/db');

function formatBall(row) {
  if (!row) return null;
  return {
    _id: String(row.id),
    id: String(row.id),
    matchId: row.matchId,
    seq: row.seq,
    cycleNumber: row.cycleNumber,
    innings: row.innings,
    over: row.over,
    ball: row.ball,
    batsman: row.batsman,
    bowler: row.bowler,
    runs: row.runs,
    extras: row.extras,
    wickets: row.wickets,
    totalRuns: row.totalRuns,
    isLegal: Boolean(row.isLegal),
    eventType: row.eventType,
    commentary: row.commentary,
    timestamp: row.timestamp,
  };
}

const Ball = {
  create(data) {
    const db = getDB();
    const ts =
      data.timestamp instanceof Date
        ? data.timestamp.toISOString()
        : data.timestamp || new Date().toISOString();

    const info = db
      .prepare(
        `INSERT INTO balls (
          matchId, seq, cycleNumber, innings, over, ball,
          batsman, bowler, runs, extras, wickets, totalRuns,
          isLegal, eventType, commentary, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        data.matchId,
        data.seq,
        data.cycleNumber ?? 1,
        data.innings,
        data.over,
        data.ball,
        data.batsman,
        data.bowler,
        data.runs ?? 0,
        data.extras ?? 0,
        data.wickets ?? 0,
        data.totalRuns ?? 0,
        data.isLegal ? 1 : 0,
        data.eventType,
        data.commentary ?? '',
        ts
      );

    const row = db.prepare('SELECT * FROM balls WHERE id = ?').get(info.lastInsertRowid);
    return formatBall(row);
  },

  findSince(matchId, since = 0) {
    const db = getDB();
    const rows = db
      .prepare('SELECT * FROM balls WHERE matchId = ? AND seq > ? ORDER BY seq ASC')
      .all(matchId, Number(since));
    return rows.map(formatBall);
  },

  findByMatchCycleInnings(matchId, cycleNumber, innings) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT * FROM balls
         WHERE matchId = ? AND cycleNumber = ? AND innings = ?
         ORDER BY seq ASC`
      )
      .all(matchId, cycleNumber, innings);
    return rows.map(formatBall);
  },

  findOverBalls(matchId, cycleNumber, innings, over) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT * FROM balls
         WHERE matchId = ? AND cycleNumber = ? AND innings = ? AND over = ?
         ORDER BY seq ASC`
      )
      .all(matchId, cycleNumber, innings, over);
    return rows.map(formatBall);
  },

  existsInOver(matchId, cycleNumber, innings, over) {
    const db = getDB();
    const row = db
      .prepare(
        `SELECT 1 FROM balls
         WHERE matchId = ? AND cycleNumber = ? AND innings = ? AND over = ?
         LIMIT 1`
      )
      .get(matchId, cycleNumber, innings, over);
    return Boolean(row);
  },

  updateCommentary(id, commentary) {
    const db = getDB();
    db.prepare('UPDATE balls SET commentary = ? WHERE id = ?').run(commentary, Number(id));
    const row = db.prepare('SELECT * FROM balls WHERE id = ?').get(Number(id));
    return formatBall(row);
  },
};

module.exports = Ball;
