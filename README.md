# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

Krikbuzz Live is a mobile-first, full-stack live cricket match centre built with React, Node.js, Express, Socket.IO, local SQLite (`better-sqlite3`), and Google Gemini AI. It runs with **zero external database setup**—the backend automatically creates `server/data/krikbuzz.sqlite` and all required tables on startup.

---

## Features

- **Zero-Config Local SQLite Database**: Automatically creates `server/data/krikbuzz.sqlite` and initializes all 5 tables (`users`, `matches`, `balls`, `predictions`, `chats`) with WAL mode and foreign keys on startup.
- **Always-Running Demo Match (`demo`)**: Generates realistic cricket deliveries every 3 seconds on the backend, independent of browser connections, with automatic innings transitions and cycle resets.
- **Real-Time Scoreboard & Commentary**: Automatic ball-by-ball updates via Socket.IO (`/ws?matchId=demo&since=0`) with cricket-accurate scoring (extras, wides, no-balls, legal ball count, overs notation like `5.3`, and run rate).
- **Zero-Gap Reconnect Replay**: Reconnecting clients send their last `seq` and receive all missed deliveries in ascending order before seamlessly transitioning to live broadcasts without duplicates.
- **Next-Over Predictions & Leaderboard**: Authenticated fans predict run buckets (`0-5`, `6-10`, `11+`) before an over starts. Predictions lock when the over begins and score automatically (`10` pts exact, `3` pts adjacent, `0` pts otherwise).
- **Moderated Fan Chat**: Real-time fan chat with server-side rate limiting (max 5 messages per 10 seconds per user) and Google Gemini AI moderation (with a strict rule-based fallback if no Gemini key is set, rejecting abusive/spam messages with HTTP `422`).
- **Asynchronous AI Ball Commentary**: Google Gemini generates commentary in the background without blocking live ball delivery, updating the UI as soon as ready (with instant fallback commentary).
- **Database-Grounded Ask the Match**: AI assistant that answers match questions strictly from stored SQLite records and refuses to invent statistics.
- **Role-Based Auth**: JWT + bcrypt authentication with `fan` (default signup) and `admin` (env-seeded) roles.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS v4, React Router v7, Socket.IO Client, Lucide React
- **Backend**: Node.js, Express, Socket.IO, `better-sqlite3`, JWT, bcryptjs
- **Database**: Local SQLite (`server/data/krikbuzz.sqlite`, auto-created)
- **AI**: Google Gemini API (`@google/genai`) with safe local fallback
- **Testing**: Vitest, Supertest, Socket.IO Client (in-memory SQLite `:memory:`)

---

## Quick Start (Windows PowerShell)

### 1. Start the Backend
```powershell
cd server
npm install
npm run dev
```
The server starts on `http://localhost:5000`, automatically creates `server/data/krikbuzz.sqlite`, initializes all tables, seeds the `demo` match, and begins generating deliveries every 3 seconds.

*(Optional)* Copy `server/.env.example` to `server/.env` to configure `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, or a custom `JWT_SECRET`.

### 2. Start the Frontend
```powershell
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Running Automated Tests & Load Test (Windows PowerShell)

```powershell
cd server
npm test
npm run loadtest
```

Frontend production build:
```powershell
cd client
npm run build
```

---

## API Documentation

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check (`{ "status": "ok" }`) |
| `GET` | `/api/health/db` | Public | Database connectivity & mode check (`{ "ok": true, "mode": "local" }`) |
| `POST` | `/api/auth/signup` | Public | Register a new `fan` user |
| `POST` | `/api/auth/login` | Public | Authenticate and receive JWT |
| `GET` | `/api/auth/me` | Bearer | Get current user profile |
| `GET` | `/api/matches` | Public | List matches with live calculated scoreboards |
| `GET` | `/api/matches/:id/balls?since=0` | Public | Fetch balls with `seq > since` in ascending order |
| `POST` | `/api/matches/:id/simulate` | Admin | Manually trigger the next delivery |
| `POST` | `/api/matches/:id/predictions` | Bearer | Submit next-over prediction (`0-5`, `6-10`, `11+`) |
| `GET` | `/api/matches/:id/predictions` | Bearer | Get current user's predictions |
| `GET` | `/api/matches/:id/leaderboard` | Public | Get sorted fan leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Fetch recent 50 moderated chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | Send chat message (5/10s rate limit + AI moderation) |
| `POST` | `/api/matches/:id/ask` | Public | Ask the Match AI (database-grounded) |

---

## Deployment (Render Free + Vercel Free)

### Backend (Render Free)
1. Push repository to GitHub.
2. Create a Web Service on Render using `render.yaml` (Root Directory: `server`, Build Command: `npm install`, Start Command: `npm start`, Health Check: `/api/health`).
3. Configure environment variables in Render: `DATABASE_MODE=local`, `JWT_SECRET` (auto-generated), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `GEMINI_API_KEY` (optional), and `CLIENT_URL` (your Vercel URL).
4. **Important Persistence Notice**: Render Free uses **ephemeral storage**, so `server/data/krikbuzz.sqlite` will **not** persist permanently across service restarts, spin-downs, or redeployments. On each restart, the server recreates `krikbuzz.sqlite` and resumes the live `demo` match automatically.

### Frontend (Vercel Free)
1. Import the GitHub repository into Vercel with Root Directory `client`.
2. Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`.
3. Set `VITE_API_URL` and `VITE_SOCKET_URL` to your Render backend URL.
