const { getDB } = require('../config/db');

function formatPrediction(row) {
  if (!row) return null;
  return {
    _id: String(row.id),
    id: String(row.id),
    userId: String(row.userId),
    matchId: row.matchId,
    cycleNumber: row.cycleNumber,
    innings: row.innings,
    over: row.over,
    bucket: row.bucket,
    points: row.points,
    status: row.status,
    createdAt: row.createdAt,
  };
}

const Prediction = {
  create({ userId, matchId, cycleNumber = 1, innings, over, bucket }) {
    const db = getDB();
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO predictions (userId, matchId, cycleNumber, innings, over, bucket, points, status, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, 0, 'pending', ?)`
      )
      .run(Number(userId), matchId, cycleNumber, innings, over, bucket, now);

    const row = db.prepare('SELECT * FROM predictions WHERE id = ?').get(info.lastInsertRowid);
    return formatPrediction(row);
  },

  findOne({ userId, matchId, innings, over }) {
    const db = getDB();
    const row = db
      .prepare(
        `SELECT * FROM predictions
         WHERE userId = ? AND matchId = ? AND innings = ? AND over = ?`
      )
      .get(Number(userId), matchId, innings, over);
    return formatPrediction(row);
  },

  findByUserAndMatch(userId, matchId) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT * FROM predictions
         WHERE userId = ? AND matchId = ?
         ORDER BY createdAt DESC, id DESC`
      )
      .all(Number(userId), matchId);
    return rows.map(formatPrediction);
  },

  findPendingByOver(matchId, innings, over) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT * FROM predictions
         WHERE matchId = ? AND innings = ? AND over = ? AND status = 'pending'`
      )
      .all(matchId, innings, over);
    return rows.map(formatPrediction);
  },

  markScored(id, points) {
    const db = getDB();
    db.prepare(`UPDATE predictions SET points = ?, status = 'scored' WHERE id = ?`).run(
      points,
      Number(id)
    );
    const row = db.prepare('SELECT * FROM predictions WHERE id = ?').get(Number(id));
    return formatPrediction(row);
  },

  deleteByMatch(matchId) {
    const db = getDB();
    db.prepare('DELETE FROM predictions WHERE matchId = ?').run(matchId);
  },

  getLeaderboard(matchId) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT
           CAST(p.userId AS TEXT) AS userId,
           u.name AS username,
           COALESCE(SUM(p.points), 0) AS totalPoints,
           COALESCE(SUM(CASE WHEN p.status = 'scored' AND p.points = 10 THEN 1 ELSE 0 END), 0) AS correctPredictions,
           COUNT(p.id) AS totalPredictions
         FROM predictions p
         INNER JOIN users u ON u.id = p.userId
         WHERE p.matchId = ?
         GROUP BY p.userId, u.name
         ORDER BY totalPoints DESC, correctPredictions DESC, totalPredictions ASC, u.name ASC`
      )
      .all(matchId);

    return rows.map((row, idx) => ({
      rank: idx + 1,
      userId: row.userId,
      username: row.username,
      totalPoints: row.totalPoints,
      correctPredictions: row.correctPredictions,
      totalPredictions: row.totalPredictions,
    }));
  },
};

module.exports = Prediction;
