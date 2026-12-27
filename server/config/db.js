const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'krikbuzz.sqlite');

let dbInstance = null;

/**
 * Initializes the local SQLite database using better-sqlite3.
 * Automatically creates the `server/data/` directory and all required tables/indexes.
 * @param {string} [customPath] Optional path (e.g. ':memory:' for automated tests)
 */
function initDB(customPath) {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = customPath || process.env.DB_PATH || DEFAULT_DB_PATH;

  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      passwordHash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'fan' CHECK(role IN ('fan', 'admin')),
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matchId TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      teamsJson TEXT NOT NULL,
      innings INTEGER NOT NULL DEFAULT 1 CHECK(innings IN (1, 2)),
      status TEXT NOT NULL DEFAULT 'live' CHECK(status IN ('live', 'innings_break', 'completed')),
      battingTeam TEXT NOT NULL,
      bowlingTeam TEXT NOT NULL,
      currentScore INTEGER NOT NULL DEFAULT 0,
      wickets INTEGER NOT NULL DEFAULT 0,
      legalBalls INTEGER NOT NULL DEFAULT 0,
      currentRunRate REAL NOT NULL DEFAULT 0,
      firstInningsScore INTEGER NOT NULL DEFAULT 0,
      firstInningsWickets INTEGER NOT NULL DEFAULT 0,
      target INTEGER,
      totalOvers INTEGER NOT NULL DEFAULT 20,
      sequenceCounter INTEGER NOT NULL DEFAULT 0,
      cycleStartSeq INTEGER NOT NULL DEFAULT 1,
      cycleNumber INTEGER NOT NULL DEFAULT 1,
      resultText TEXT NOT NULL DEFAULT '',
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS balls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      matchId TEXT NOT NULL,
      seq INTEGER NOT NULL,
      cycleNumber INTEGER NOT NULL DEFAULT 1,
      innings INTEGER NOT NULL CHECK(innings IN (1, 2)),
      over INTEGER NOT NULL,
      ball INTEGER NOT NULL,
      batsman TEXT NOT NULL,
      bowler TEXT NOT NULL,
      runs INTEGER NOT NULL DEFAULT 0,
      extras INTEGER NOT NULL DEFAULT 0,
      wickets INTEGER NOT NULL DEFAULT 0,
      totalRuns INTEGER NOT NULL DEFAULT 0,
      isLegal INTEGER NOT NULL DEFAULT 1,
      eventType TEXT NOT NULL CHECK(eventType IN (
        'DOT', 'SINGLE', 'DOUBLE', 'TRIPLE', 'FOUR', 'SIX',
        'WICKET', 'WIDE', 'NO_BALL', 'BYE', 'LEG_BYE'
      )),
      commentary TEXT NOT NULL DEFAULT '',
      timestamp TEXT NOT NULL,
      UNIQUE(matchId, seq)
    );

    CREATE INDEX IF NOT EXISTS idx_balls_match_cycle_innings_over
      ON balls(matchId, cycleNumber, innings, over);

    CREATE TABLE IF NOT EXISTS predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      matchId TEXT NOT NULL,
      cycleNumber INTEGER NOT NULL DEFAULT 1,
      innings INTEGER NOT NULL CHECK(innings IN (1, 2)),
      over INTEGER NOT NULL,
      bucket TEXT NOT NULL CHECK(bucket IN ('0-5', '6-10', '11+')),
      points INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'scored')),
      createdAt TEXT NOT NULL,
      UNIQUE(userId, matchId, innings, over),
      FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS chats (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      userId INTEGER NOT NULL,
      matchId TEXT NOT NULL,
      text TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_chats_match_created
      ON chats(matchId, createdAt DESC);
  `);

  dbInstance = db;
  console.log(`SQLite connected: ${dbPath}`);
  return dbInstance;
}

function getDB() {
  if (!dbInstance) {
    return initDB();
  }
  return dbInstance;
}

function checkDBHealth() {
  try {
    const db = getDB();
    db.prepare('SELECT 1').get();
    return { ok: true, mode: 'local' };
  } catch (err) {
    return { ok: false, mode: 'local', error: err.message };
  }
}

function closeDB() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

function resetAllTables() {
  const db = getDB();
  db.exec(`
    DELETE FROM chats;
    DELETE FROM predictions;
    DELETE FROM balls;
    DELETE FROM matches;
    DELETE FROM users;
  `);
}

module.exports = {
  DEFAULT_DB_PATH,
  initDB,
  getDB,
  checkDBHealth,
  closeDB,
  resetAllTables,
};
