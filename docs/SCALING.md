# Scaling Krikbuzz Live to 100,000 Concurrent Fans

> **Note:** Automated tests in this repository verify **50 concurrent WebSocket clients** in a local test environment. Scaling to 100,000 concurrent fans requires the multi-node infrastructure described below and has not been benchmarked at that scale yet.

## 1. WebSocket Connection Capacity
A single Node.js process can comfortably hold ~10,000–25,000 mostly-idle WebSocket connections depending on memory, OS file descriptor limits (`ulimit -n`), and payload serialization cost. To serve **100,000 concurrent fans**:
- Run **8–12 stateless WebSocket gateway instances** behind an L7 load balancer supporting WebSockets (ALB / Envoy / Cloudflare).
- Keep broadcast payloads compact and pre-serialize JSON once per delivery per room (already implemented in `MatchWebSocketHub.broadcastLocal`).
- Use `perMessageDeflate: false` to avoid CPU spikes during high fan-out bursts (already configured).

## 2. Horizontal Scaling & Redis Pub/Sub
- This repository includes `RedisPubSubAdapter` (`server/src/websocket/redisPubSub.ts`) enabled via `REDIS_URL`.
- When a delivery is committed, the simulator instance broadcasts locally and publishes to `krikbuzz:match:<matchId>`.
- Every other API/WS instance receives the event and fans it out to its locally connected clients.
- Each instance tags messages with an `origin` instance ID to prevent echo duplicates.

## 3. Simulator Coordination (Single Writer)
- Only **one** worker should generate deliveries for `"demo"` at a time.
- In production multi-instance deployments:
  - Set `SIMULATOR_AUTO_START="false"` on Web/WS gateway instances.
  - Run a **dedicated single simulator worker** with `SIMULATOR_AUTO_START="true"` OR acquire a distributed lock (PostgreSQL advisory lock / Redis `SET NX PX` lease with heartbeat).
  - The transactional `match.latestSeq + 1` update with `UNIQUE(matchId, seq)` acts as the final database safety net.

## 4. Database Read & Write Pressure
- **Writes:** One delivery every 3 seconds (~0.33 writes/sec per match) is minimal even with prediction scoring and leaderboard updates.
- **Reads:** The bottleneck at 100k fans is cold loads (`GET /api/matches/demo`, `/scorecard`, `/balls?since=`) during reconnect storms after a wicket or deploy.
- **Mitigations:**
  - Cache the serialized match snapshot and recent 200 balls in Redis with 1–3s TTL or event-driven invalidation.
  - Add PostgreSQL read replicas for analytics/scorecard history.
  - Serve ball history replay windows (`?since=`) from a Redis sorted set (`ZRANGEBYSCORE`) for hot sequences, falling back to PostgreSQL for older sequences.

## 5. Shared Rate Limiting
- Single-instance chat limiting uses an in-memory sliding window (`SlidingWindowRateLimiter`).
- Across multiple nodes, migrate chat and AI rate limits to Redis atomic Lua scripts or sorted sets keyed by `userId` so users cannot multiply their quota by connecting to different instances.

## 6. AI Job Queues
- Commentary generation already runs asynchronously outside the WebSocket delivery critical path.
- At scale, move from the in-process `AICommentaryQueue` to a persistent Redis-backed queue (e.g., BullMQ) with dead-letter queues, retry backoff, and strict concurrency caps to respect Gemini API RPM/TPM limits.

## 7. Key Bottlenecks & Failure Points
| Bottleneck | Impact | Mitigation |
| --- | --- | --- |
| Reconnect storm ("thundering herd") | Simultaneous `/ws?since=` DB hits | Jittered exponential backoff (client) + Redis replay cache |
| Slow mobile clients | Memory bloat on server socket buffers | `bufferedAmount` guard (already implemented) + heartbeat termination |
| Gemini API latency/outage | Blocked chat moderation or delayed commentary | Fail-closed `503` for chat moderation, factual fallback for commentary, deterministic DB engine for common Q&A |
| Single simulator crash | Live match stalls | Managed restart policy + leader-election lease |
