# Krikbuzz Live — System Architecture

## 1. High-Level System Architecture

```text
+-------------------+         HTTPS REST API         +-------------------------+
|                   | -----------------------------> |   Express.js Server     |
|  React + Vite UI  |                                |   (Auth, Match, Chat,   |
|  (Vercel)         | <==== Socket.IO (/ws) =======> |    Predictions, Ask)    |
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

## 2. Frontend & Backend Communication

- **REST API (`/api/*`)**: Handles authentication, initial match loading, historical ball queries (`?since=`), prediction submission, leaderboard aggregation, moderated chat posting, and Ask the Match queries.
- **Socket.IO (`/ws`)**: Handles low-latency real-time push updates for `ball`, `commentary_update`, `match_update`, `leaderboard_update`, and `chat_message` events.
- **Security Boundary**: Clients cannot publish `chat_message` events over WebSocket; all chat messages must go through `POST /api/matches/:id/chat` so rate limiting and AI moderation cannot be bypassed.

---

## 3. SQLite Database Structure & Indexes

`server/config/db.js` automatically creates `server/data/krikbuzz.sqlite`, enables WAL mode (`PRAGMA journal_mode = WAL`) and foreign keys (`PRAGMA foreign_keys = ON`), and creates:

- **`users`**: `id` (PK), `name`, `email` (`UNIQUE`), `passwordHash`, `role` (`fan` | `admin`), `createdAt`.
- **`matches`**: `id` (PK), `matchId` (`UNIQUE`), `title`, `teamsJson`, `innings`, `status`, `battingTeam`, `bowlingTeam`, `currentScore`, `wickets`, `legalBalls`, `currentRunRate`, `firstInningsScore`, `firstInningsWickets`, `target`, `totalOvers`, `sequenceCounter`, `cycleStartSeq`, `cycleNumber`, `resultText`, `createdAt`, `updatedAt`.
- **`balls`**: `id` (PK), `matchId`, `seq`, `cycleNumber`, `innings`, `over`, `ball`, `batsman`, `bowler`, `runs`, `extras`, `wickets`, `totalRuns`, `isLegal`, `eventType`, `commentary`, `timestamp`.
  - **Unique Constraint**: `UNIQUE(matchId, seq)` guarantees no duplicate sequence numbers per match.
  - **Index**: `idx_balls_match_cycle_innings_over` on `(matchId, cycleNumber, innings, over)`.
- **`predictions`**: `id` (PK), `userId` (FK → `users.id`), `matchId`, `cycleNumber`, `innings`, `over`, `bucket`, `points`, `status`, `createdAt`.
  - **Unique Constraint**: `UNIQUE(userId, matchId, innings, over)` enforces one prediction per user per innings and over.
- **`chats`**: `id` (PK), `userId` (FK → `users.id`), `matchId`, `text`, `createdAt`.
  - **Index**: `idx_chats_match_created` on `(matchId, createdAt DESC)`.

---

## 4. Authentication & Authorization Flow

1. **Signup (`POST /api/auth/signup`)**: Validates name/email/password, hashes password with `bcryptjs` (10 salt rounds), and hardcodes `role: 'fan'` on the server regardless of client input.
2. **Login (`POST /api/auth/login`)**: Verifies password hash via `bcrypt.compare`, returns a signed JWT (`7d` expiry) containing `{ id, role }`.
3. **Admin Seeding**: `seedAdmin()` reads `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment variables on startup.
4. **Route Protection**: `protect` verifies the Bearer JWT and attaches `req.user`; `adminOnly` enforces `req.user.role === 'admin'` on `POST /api/matches/:id/simulate`.

---

## 5. Ball Simulator & Sequence Number Management

- **Continuous Execution**: `DemoSimulatorRunner` runs on a 3-second `setInterval` started in `server.js`, independent of any connected browser.
- **Atomic Sequence Allocation**:
  Ball generation executes inside `db.transaction(() => { ... })`, incrementing `sequenceCounter` with `UPDATE matches SET sequenceCounter = sequenceCounter + 1 WHERE matchId = ? RETURNING sequenceCounter`, inserting the `Ball` row, and updating `matches`. SQLite's serialized write transaction guarantees two deliveries can never receive the same `seq`.
- **Event-Sourced Scoreboard**: Every ball is persisted to `balls`. `calculateScoreboardFromBalls()` aggregates `currentScore`, `wickets`, `legalBalls`, `overs` (`Math.floor(legalBalls/6).legalBalls%6`), and `currentRunRate` (`(runs / legalBalls) * 6`) directly from stored `balls` rows.
- **Demo Match Reset Strategy**: When Innings 2 concludes (`status: 'completed'`), the next simulator tick increments `cycleNumber`, sets `cycleStartSeq = sequenceCounter + 1`, resets innings/score fields to Innings 1, and clears `demo` predictions for the new cycle—**without** resetting `sequenceCounter` or deleting historical `balls` rows.

---

## 6. WebSocket Replay & Reconnect Mechanism

1. **Join & Buffer First**: When a client connects to `/ws?matchId=demo&since=N` (or emits `subscribe`), the server immediately joins the socket to `match:demo` and sets `syncState.syncing = true` with `buffer = []`.
2. **Replay History**: The server queries SQLite (`Ball.findSince(matchId, since)`) and emits missed balls in ascending `seq` order. Live balls arriving during this query are pushed into `syncState.buffer`.
3. **Drain & Deduplicate**: The server sorts `syncState.buffer` by `seq`, emits only balls with `seq > lastDeliveredSeq`, and sets `syncState.syncing = false`.
4. **Client Guard**: `LiveMatchContext` also maintains a `seenSeqsRef` `Set` and `lastSeqRef` so duplicate sequences can never enter React state.

---

## 7. Prediction Locking & Scoring

- **Locking**: `submitPrediction` checks `Ball.existsInOver(matchId, cycleNumber, innings, over)`. As soon as the first delivery of an over is persisted, predictions for that over are rejected with `400`.
- **Scoring**: When the 6th legal ball of an over is bowled, `scoreOverPredictions` sums `totalRuns` for that over, maps to `'0-5'`, `'6-10'`, or `'11+'`, awards `10` points (exact), `3` points (adjacent bucket), or `0` points, and broadcasts `leaderboard_update`.

---

## 8. AI Commentary, Moderation & Grounded Ask the Match

- **Async AI Commentary**: `broadcastBall()` fires immediately. `generateBallCommentary()` runs asynchronously in the background with a 5-second timeout; on success it updates the `balls` row and emits `commentary_update`.
- **AI Chat Moderation**: `POST /api/matches/:id/chat` enforces a 5-messages-per-10-seconds sliding-window rate limiter (`429`) and checks text with Gemini structured JSON moderation + a strict rule-based fallback (`422` on violations).
- **Grounded Ask the Match**: `buildGroundedMatchContext()` aggregates exact stats from SQLite (`balls` + `matches`). If no balls exist or the question is outside the dataset, the assistant responds: `"I don't have enough match data to answer that question."`

---

## 9. Scaling to 100,000 Simultaneous Fans

A single Node.js + SQLite process is ideal for single-node deployments and hackathons, but cannot hold 100,000 concurrent WebSocket connections or multi-node writes:
1. **Horizontal WebSocket Tier + Redis Pub/Sub Adapter**: Run 10–20 stateless Socket.IO nodes behind an L7 load balancer connected via `@socket.io/redis-adapter`.
2. **Client-Server Database Migration**: Move from embedded SQLite to a clustered database (e.g., PostgreSQL with read replicas) once multiple API/WebSocket writers are needed.
3. **Decoupled Simulator Worker**: Run `DemoSimulatorRunner` in a dedicated single-leader worker process that writes to the DB and publishes new balls to Redis Pub/Sub.
4. **Redis-Backed Rate Limiting & Replay Cache**: Store rate-limit counters and the latest 200 balls per match in a Redis Sorted Set (`ZADD`/`ZRANGEBYSCORE`) so reconnecting fans do not hit the primary database.
5. **AI Queue**: Offload Gemini commentary and moderation calls to a worker queue (e.g., BullMQ) with circuit breakers.
