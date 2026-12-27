# Krikbuzz Live — AI-Powered Real-Time Cricket Match Centre

> **Tagline:** Your AI-powered live cricket centre

**Krikbuzz Live** is a full-stack, mobile-first real-time cricket match centre featuring an always-running T20 cricket simulator, transactional PostgreSQL storage via Prisma, native WebSocket fan-out with race-free reconnection replay, over-run predictions with automatic scoring & leaderboard updates, AI-moderated live fan chat, grounded Gemini AI commentary & match Q&A, AI innings summaries, match analytics, and an admin control dashboard.

---

## Table of Contents
- [Problem Statement](#problem-statement)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [API Documentation](#api-documentation)
- [WebSocket Protocol & Replay](#websocket-protocol--replay)
- [Simulator & Scoring Rules](#simulator--scoring-rules)
- [AI Grounding & Moderation](#ai-grounding--moderation)
- [Local Setup](#local-setup)
- [Environment Variables](#environment-variables)
- [Testing & 50-Client Load Test](#testing--50-client-load-test)
- [Deployment](#deployment)
- [Scaling to 100,000 Fans](#scaling-to-100000-fans)
- [Known Limitations](#known-limitations)

---

## Problem Statement
Sports fans want instantaneous live scores, reliable recovery when mobile networks drop, interactive prediction games, safe community chat, and trustworthy statistics without AI hallucinations. Krikbuzz Live unifies these into one real-time platform powered by deterministic backend state and strictly grounded Gemini AI.

## Features
- **Always-Live Cricket Match Centre (`matchId = "demo"`):** Continuously simulates realistic T20 deliveries every 3 seconds with zero connected users required, looping cleanly across cycles while maintaining strictly increasing `seq` numbers.
- **Native WebSocket Hub (`/ws?matchId=demo&since=<seq>`):** Broadcasts deliveries immediately upon DB commit (never waiting on AI), with per-connection buffered replay-to-live handoff to eliminate gaps and duplicates.
- **Full Scorecard & Match Analytics:** Batting, bowling, extras, fall of wickets, strike rates, economy rates, runs-per-over bar charts, and run-rate progression powered by Recharts — all calculated from stored delivery rows.
- **Next-Over Run Predictions & Live Leaderboard:** Predict `0-5`, `6-10`, or `11+` before an over begins. Locks immediately when the first delivery (including wide/no-ball) is bowled. Exact bucket `+10 pts`, adjacent `+3 pts`, non-adjacent `0 pts`.
- **Real-Time AI-Moderated Fan Chat:** Persistent match chat with strict backend rate limiting (`5 messages / 10s / user` → HTTP `429`) and Gemini AI moderation (`HTTP 422` when blocked, `HTTP 503` fail-closed when unavailable).
- **Ask the Match (Grounded Q&A):** Deterministic database computation + strict Gemini phrasing. Refuses unsupported/out-of-scope questions and resists prompt injection.
- **Async AI Commentary & Innings Summary (G2):** Generates one grounded sentence per ball in a non-blocking background queue with retry + factual template fallback, plus 3-highlight innings summaries at innings completion.
- **Auth & Roles:** Secure bcrypt password hashing, JWT Bearer auth, role forced to `fan` on signup, admin-only simulation & control dashboard.
- **Optional Multi-Instance Redis Pub/Sub (G1):** Ready to scale WebSocket fan-out horizontally when `REDIS_URL` is configured.
- **Bonus Features:** Browser wicket notifications, installable Offline PWA (cached app shell & latest scoreboard), and Voice Ask the Match using browser SpeechRecognition.

## Tech Stack
- **Frontend:** React 18, Vite, TypeScript, Tailwind CSS, React Router, Recharts, Lucide Icons, Native WebSocket API
- **Backend:** Node.js, Express, TypeScript, `ws` native WebSocket server, Zod, JWT, bcryptjs, optional `ioredis`
- **Database:** PostgreSQL, Prisma ORM (`prisma/schema.prisma`, SQL migrations, `prisma/seed.ts`)
- **AI:** Google Gemini REST API (`GEMINI_API_KEY`, configurable `GEMINI_MODEL`)
- **Testing:** Vitest, Supertest, native `ws` integration tests, standalone 50-client load test script

---

## Architecture

```mermaid
flowchart LR
  subgraph Client["React + Vite PWA (Vercel)"]
    UI["Live Centre / Scorecard / Analytics / Chat / Ask AI"]
    WSClient["Native WebSocket Client (seq dedup + reconnect)"]
  end

  subgraph Server["Node.js + Express Backend (Render / Railway)"]
    API["REST API Routes"]
    Sim["Always-Live Simulator (3s tick)"]
    Pipe["Transactional Delivery Pipeline"]
    WSHub["Native WebSocket Hub (/ws)"]
    AIQ["Async AI Commentary Queue"]
    AI["Gemini AI Services (Commentary / Moderation / Q&A / Summary)"]
  end

  subgraph Data["Persistence & Scaling"]
    PG[("PostgreSQL (Prisma ORM)")]
    Redis[("Redis Pub/Sub (Optional)")]
    Gemini["Gemini API"]
  end

  UI -->|HTTPS REST + Bearer JWT| API
  WSClient <-->|ws://.../ws?matchId=demo&since=seq| WSHub
  Sim --> Pipe
  API -->|Admin /simulate| Pipe
  Pipe -->|Transaction| PG
  Pipe -->|Immediate broadcast| WSHub
  Pipe -->|Async enqueue| AIQ
  AIQ --> AI
  API --> AI
  AI -->|Grounded prompt| Gemini
  AIQ -->|Broadcast commentary| WSHub
  WSHub <-->|Optional fan-out| Redis
```

## Database Schema
Defined in [`server/prisma/schema.prisma`](server/prisma/schema.prisma):
- `User` (`id`, `name`, `email` unique, `passwordHash`, `role` enum `fan|admin`, `createdAt`)
- `Match` (`id`, `team1`, `team2`, `format`, `maxOvers`, `status`, `currentInnings`, `currentCycle`, `latestSeq`, `winner`, `resultText`)
- `Player` (`id`, `name`, `team`, `teamCode`, `role`, `battingOrder`)
- `Innings` (`id`, `matchId`, `cycleId`, `inningsNumber`, `battingTeam`, `bowlingTeam`, `runs`, `wickets`, `legalBalls`, `extras`, `wides`, `noBalls`, `target`, `status`, striker/non-striker/bowler pointers)
- `Ball` (`id`, `matchId`, `inningsId`, `cycleId`, `seq` unique per match, `over`, `ball`, `isLegal`, `runs`, `extras`, `extraType`, `totalRuns`, `wicket`, `dismissalType`, `batterId`, `bowlerId`, `commentary`, `commentarySource`) — indexed on `(matchId, seq)`
- `Prediction` (`id`, `userId`, `matchId`, `cycleId`, `innings`, `over`, `bucket`, `actualBucket`, `actualRuns`, `points`, `status`) — unique on `(userId, matchId, cycleId, innings, over)`
- `ChatMessage` (`id`, `userId`, `matchId`, `text`, `moderationStatus`, `createdAt`) — indexed on `(matchId, createdAt)`
- `ModerationLog` (audit trail of allowed/blocked/unavailable moderation attempts for the Admin Dashboard)
- `Leaderboard` (composite PK `userId, matchId`, `points`, `correctPredictions`, `totalPredictions`)
- `AIJob` (`ballId` unique, `status`, `attempts`, `lastError`)
- `InningsSummary` (`inningsId` unique, `highlights[]`, `summaryText`, `source`)

---

## API Documentation

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns `{ "status": "ok" }` |
| `POST` | `/api/auth/signup` | Public | `{ name, email, password }` → `{ token, user }` (always `role: "fan"`) |
| `POST` | `/api/auth/login` | Public | `{ email, password }` → `{ token, user }` |
| `GET` | `/api/auth/me` | Bearer | Returns authenticated user profile |
| `GET` | `/api/matches` | Public | Lists matches including `"demo"` with live scoreboard |
| `GET` | `/api/matches/:id` | Public | Full match details, scoreboard & innings summaries |
| `GET` | `/api/matches/:id/balls?since=<seq>` | Public | `{ balls: [...] }` with `seq > since` in ascending order |
| `GET` | `/api/matches/:id/scorecard` | Public | Calculated batting, bowling, extras & fall of wickets |
| `GET` | `/api/matches/:id/analytics` | Public | Overs breakdown, run rate progression, boundaries |
| `POST` | `/api/matches/:id/predictions` | Bearer | `{ innings, over, bucket: "0-5" \| "6-10" \| "11+" }` |
| `GET` | `/api/matches/:id/predictions` | Bearer | Current user's predictions for current cycle |
| `GET` | `/api/matches/:id/leaderboard` | Public | Ranked prediction leaderboard |
| `GET` | `/api/matches/:id/chat` | Public | Recent approved fan chat messages |
| `POST` | `/api/matches/:id/chat` | Bearer | `{ text }` → Rate limit (429), AI moderation (422 / 503), broadcast (201) |
| `POST` | `/api/matches/:id/ask` | Public/Bearer | `{ question }` → `{ answer, source, grounded }` |
| `POST` | `/api/matches/:id/simulate` | Admin | Triggers one delivery through the shared simulator pipeline |
| `GET` | `/api/admin/overview` | Admin | Simulator status, users, predictions & moderation audit |
| `POST` | `/api/admin/simulator/pause` | Admin | Pauses automatic ticks |
| `POST` | `/api/admin/simulator/start` | Admin | Resumes automatic ticks |

---

## WebSocket Protocol & Replay
Endpoint: `ws://<host>/ws?matchId=<id>&since=<seq>` (native `ws`, no Socket.IO required).

Message types:
- `ball`: `{ type: "ball", seq, matchId, delivery, scoreboard, timestamp }`
- `commentary`: `{ type: "commentary", matchId, ballId, seq, commentary, source, timestamp }`
- `chat`: `{ type: "chat", matchId, message, timestamp }`
- `leaderboard`: `{ type: "leaderboard", matchId, leaderboard, timestamp }`
- `prediction_result`: `{ type: "prediction_result", matchId, cycleId, innings, over, actualRuns, actualBucket, resultsCount, timestamp }`
- `match_status`: `{ type: "match_status", matchId, status, cycleId, inningsNumber, resultText, winner, scoreboard, timestamp }`
- `innings_summary`: `{ type: "innings_summary", matchId, cycleId, inningsNumber, highlights, summaryText, source, timestamp }`
- `replay_complete`: `{ type: "replay_complete", matchId, since, replayedCount, latestSeq, timestamp }`

**Race-Free Reconnection Mechanism:**
1. Client stores `lastSeqRef` of the highest processed `seq` and reconnects with `?matchId=demo&since=<lastSeq>`.
2. Server registers the socket in `REPLAYING` mode with a per-connection `pendingQueue`.
3. Server fetches all DB deliveries with `seq > since` in ascending order and sends them.
4. Any live deliveries generated during the DB query are buffered in `pendingQueue`, then drained in ascending `seq` order while skipping any `seq <= replayedMaxSeq`.
5. Only after draining does the socket switch to `LIVE` mode and emit `replay_complete`.
6. Client additionally deduplicates by `seq` using a `Set`.

## Simulator & Scoring Rules
- **Overs:** 1-indexed (`1..20`). Six legal balls complete one over.
- **Extras:** Wides and no-balls add penalty runs (`extras: 1`), do NOT increment `legalBalls`, and do NOT end the over.
- **Strike & Bowler Rotation:** Odd bat runs swap strike; end of over swaps strike and changes bowler (no consecutive overs by the same bowler); wickets bring in the next batter.
- **Cycles:** When innings 2 ends, match result is computed and a new cycle (`currentCycle + 1`) begins automatically while preserving `matchId = "demo"` and monotonically increasing `latestSeq`.
- **Prediction Buckets:** `0-5` → `6-10` → `11+`.
  - Same bucket: **10 pts**
  - Adjacent bucket: **3 pts**
  - Non-adjacent (`0-5` vs `11+`): **0 pts**
  - Over locks immediately on its first delivery (including a wide or no-ball).

## AI Grounding & Moderation
- **Commentary:** Sent only verified JSON for that single delivery; strict system prompt bans inventing shot types, speeds, fielders, or stats. Async background queue with 2 attempts and factual fallback.
- **Q&A:** Backend retrieves DB rows and calculates exact stats first; out-of-scope questions and prompt injections are refused with a clear unavailable-data response.
- **Moderation:** Gemini returns structured `{ allowed: boolean, reason: string }`. Blocked messages return HTTP `422` and are never stored in `chat_messages` or broadcasted. If Gemini is unconfigured or unavailable, moderation fails closed with HTTP `503`.

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Copy `.env.example` to `.env` (at root or `server/.env`) and fill in `DATABASE_URL`, `JWT_SECRET`, and `GEMINI_API_KEY`.
3. **Generate Prisma client, run migrations & seed:**
   ```bash
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
4. **Run backend & frontend:**
   ```bash
   # Terminal 1 (Backend on http://localhost:4000)
   npm run dev:server

   # Terminal 2 (Frontend on http://localhost:5173)
   npm run dev:client
   ```

## Environment Variables
| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Strong secret for signing JWT tokens |
| `GEMINI_API_KEY` | Google Gemini API key (server-side only) |
| `GEMINI_MODEL` | Gemini model ID (default: `gemini-3.5-flash-lite`) |
| `PORT` | Backend HTTP/WS port (default: `4000`) |
| `CLIENT_URL` | Allowed CORS frontend origin(s) |
| `SIMULATOR_INTERVAL_MS` | Delivery interval in ms (default: `3000`) |
| `SIMULATOR_AUTO_START` | Auto-start demo simulator (`true`/`false`) |
| `REDIS_URL` | Optional Redis URL for multi-instance WS scaling |
| `ADMIN_EMAIL` / `ADMIN_PASSWORD` | Initial admin credentials seeded by `prisma/seed.ts` |
| `VITE_API_URL` | Frontend API base URL |
| `VITE_WS_URL` | Frontend WebSocket base URL |

## Testing & 50-Client Load Test
```bash
# Run unit, REST contract, predictions, moderation, AI grounding & WS integration tests
npm test

# Run standalone 50-client load test against a running server
npm run load-test
```

## Deployment
- **Database:** Provision managed PostgreSQL (Neon, Supabase, Railway, or Render Postgres) and set `DATABASE_URL`.
- **Backend (Render / Railway):** Use the included [`render.yaml`](render.yaml). Ensure persistent Node.js hosting (do **not** use scale-to-zero serverless hosting) so the simulator and WebSocket hub stay alive continuously. Run `npm run prisma:deploy && npm run prisma:seed && npm run start`.
- **Frontend (Vercel):** Use the included [`vercel.json`](vercel.json) and configure `VITE_API_URL` (`https://your-api.onrender.com`) and `VITE_WS_URL` (`wss://your-api.onrender.com`).
- **Live Demo URL:** https://krikbuzz-live-orcin-phi.vercel.app
- **API URL:** https://krikbuzz-live-ehh8.onrender.com

## Screenshots
_Add live match centre, scorecard, analytics, predictions, and mobile screenshots here after deployment._

## Scaling to 100,000 Fans
See [`docs/SCALING.md`](docs/SCALING.md) for the complete architecture covering WebSocket connection capacity, Redis Pub/Sub horizontal scaling, single-writer simulator coordination, database read/write pressure, shared rate limiting, AI job queues, caching, and bottlenecks.

## Known Limitations
- Multi-node deployments should use Redis for shared chat rate limiting and BullMQ for persistent AI job queues (currently in-memory per instance).
- Wicket notifications use the browser Notification API while a tab is open rather than background VAPID Web Push subscriptions.
- Automated Vitest tests use a Prisma-compatible in-memory test double (`server/tests/helpers/mockDb.ts`) when a local PostgreSQL instance is not running.
