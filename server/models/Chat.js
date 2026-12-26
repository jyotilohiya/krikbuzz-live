const { getDB } = require('../config/db');

const Chat = {
  create({ userId, matchId, text }) {
    const db = getDB();
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO chats (userId, matchId, text, createdAt)
         VALUES (?, ?, ?, ?)`
      )
      .run(Number(userId), matchId, text, now);

    const row = db
      .prepare(
        `SELECT c.id, c.matchId, CAST(c.userId AS TEXT) AS userId, u.name AS username, c.text, c.createdAt
         FROM chats c
         LEFT JOIN users u ON u.id = c.userId
         WHERE c.id = ?`
      )
      .get(info.lastInsertRowid);

    return {
      id: String(row.id),
      matchId: row.matchId,
      userId: row.userId,
      username: row.username || 'Fan',
      text: row.text,
      createdAt: row.createdAt,
    };
  },

  findRecent(matchId, limit = 50) {
    const db = getDB();
    const rows = db
      .prepare(
        `SELECT c.id, c.matchId, CAST(c.userId AS TEXT) AS userId, u.name AS username, c.text, c.createdAt
         FROM chats c
         LEFT JOIN users u ON u.id = c.userId
         WHERE c.matchId = ?
         ORDER BY c.id DESC
         LIMIT ?`
      )
      .all(matchId, limit);

    return rows.reverse().map((row) => ({
      id: String(row.id),
      matchId: row.matchId,
      userId: row.userId || '',
      username: row.username || 'Fan',
      text: row.text,
      createdAt: row.createdAt,
    }));
  },
};

module.exports = Chat;
