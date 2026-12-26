const { getDB } = require('../config/db');

function formatUser(row) {
  if (!row) return null;
  return {
    id: String(row.id),
    _id: String(row.id),
    name: row.name,
    email: row.email,
    passwordHash: row.passwordHash,
    role: row.role,
    createdAt: row.createdAt,
  };
}

const User = {
  findByEmail(email) {
    const db = getDB();
    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(String(email).trim().toLowerCase());
    return formatUser(row);
  },

  findById(id) {
    const db = getDB();
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(Number(id));
    return formatUser(row);
  },

  create({ name, email, passwordHash, role = 'fan' }) {
    const db = getDB();
    const now = new Date().toISOString();
    const info = db
      .prepare(
        `INSERT INTO users (name, email, passwordHash, role, createdAt)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(name.trim(), email.trim().toLowerCase(), passwordHash, role, now);

    return this.findById(info.lastInsertRowid);
  },

  updateRole(id, role) {
    const db = getDB();
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, Number(id));
    return this.findById(id);
  },
};

module.exports = User;
