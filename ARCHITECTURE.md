# Krikbuzz Live — System Architecture

## 1. High-Level System Architecture

```text
+-------------------+         HTTPS REST API         +-------------------------+
|                   | -----------------------------> |   Express.js Server     |
|  React + Vite UI  |                                |   (Auth, Match, Chat,   |
|  (Vercel Free)    | <==== Socket.IO (/ws) =======> |    Predictions, Ask)    |
+-------------------+      WebSocket + Replay        +------------+------------+
                                                                  |
                         +----------------------------------------+----------------------------------------+
                         |                                        |                                        |
                         v                                        v                                        v
            +------------+------------+              +------------+------------+              +------------+------------+
            |   Demo Ball Simulator   |              |  SQLite (better-sqlite3)|              |    Google Gemini API    |
            |   (3s Background Loop)  |              |  server/data/           |              |  (Async Commentary,     |
            +-------------------------+              |  krikbuzz.sqlite (WAL)  |              |   Moderation, Ask AI)   |
                                                     +-------------------------+              +-------------------------+
```

---

## 2. Local SQLite Database Layer (`better-sqlite3`)

`server/config/db.js` automatically creates `server/data/krikbuzz.sqlite`, enables WAL mode (`PRAGMA journal_mode = WAL`) and foreign keys (`PRAGMA foreign_keys = ON`), and creates all tables and indexes on startup:

- **`users`**: `id` (PK), `name`, `email` (`UNIQUE`), `passwordHash`, `role` (`fan` | `admin`), `createdAt`.
- **`matches`**: `id` (PK), `matchId` (`UNIQUE`), `title`, `teamsJson`, `innings`, `status`, `battingTeam`, `bowlingTeam`, `currentScore`, `wickets`, `legalBalls`, `currentRunRate`, `firstInningsScore`, `firstInningsWickets`, `target`, `totalOvers`, `sequenceCounter`, `cycleStartSeq`, `cycleNumber`, `resultText`, `createdAt`, `updatedAt`.
- **`balls`**: `id` (PK), `matchId`, `seq`, `cycleNumber`, `innings`, `over`, `ball`, `batsman`, `bowler`, `runs`, `extras`, `wickets`, `totalRuns`, `isLegal`, `eventType`, `commentary`, `timestamp`.
  - **Unique Constraint**: `UNIQUE(matchId, seq)`.
  - **Index**: `idx_balls_match_cycle_innings_over` on `(matchId, cycleNumber, innings, over)`.
- **`predictions`**: `id` (PK), `userId` (FK → `users.id`), `matchId`, `cycleNumber`, `innings`, `over`, `bucket`, `points`, `status`, `createdAt`.
  - **Unique Constraint**: `UNIQUE(userId, matchId, innings, over)`.
- **`chats`**: `id` (PK), `userId` (FK → `users.id`), `matchId`, `text`, `createdAt`.
  - **Index**: `idx_chats_match_created` on `(matchId, createdAt DESC)`.

---

## 3. Atomic Sequence Numbers & Transactions

In `server/simulator/ballSimulator.js`, every delivery executes inside `db.transaction(() => { ... })()`:
1. `UPDATE matches SET sequenceCounter = sequenceCounter + 1, updatedAt = ? WHERE matchId = ? RETURNING sequenceCounter`
2. `INSERT INTO balls (...)`
3. `calculateScoreboardFromBalls(...)` (aggregated directly from stored `balls` rows)
4. `UPDATE matches SET currentScore = ?, wickets = ?, legalBalls = ?, ...`

---

## 4. WebSocket Replay & Reconnect Mechanism

1. Client connects to `/ws?matchId=demo&since=N` (or emits `subscribe`).
2. Server joins `match:demo` and sets `syncState.syncing = true` with `buffer = []` *before* querying SQLite.
3. Server queries `Ball.findSince(matchId, since)` (`seq > since ORDER BY seq ASC`) and emits replayed balls. Live balls arriving during the query are pushed to `syncState.buffer`.
4. Server drains `syncState.buffer` in ascending `seq` order, deduplicating against `lastDeliveredSeq`, then switches to direct live delivery.

---

## 5. Scaling to 100,000 Simultaneous Fans

To scale beyond a single Render Free instance:
1. **Horizontal WebSocket Tier + Redis Pub/Sub Adapter**: Run multiple Socket.IO instances behind a load balancer using `@socket.io/redis-adapter`.
2. **Client-Server Database**: Migrate from embedded SQLite to a clustered database with read replicas when multiple API/WebSocket writers are needed.
3. **Decoupled Simulator Worker**: Run `DemoSimulatorRunner` in a dedicated single-leader worker process that writes to the DB and publishes new balls to Redis Pub/Sub.
4. **Redis-Backed Rate Limiting & Replay Cache**: Move rate-limit counters and the latest 200 balls per match into Redis (`ZADD`/`ZRANGEBYSCORE`) so reconnects do not hit the primary database.
5. **AI Queue**: Offload Gemini commentary and moderation to a background queue (e.g., BullMQ).
