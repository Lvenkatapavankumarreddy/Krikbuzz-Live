/**
 * 50-client Real-Time WebSocket Load Test for Krikbuzz Live.
 *
 * Usage:
 *   node scripts/load-test-ws.mjs
 *   WS_URL=ws://localhost:4000/ws?matchId=demo&since=0 CLIENTS=50 DURATION_MS=15000 node scripts/load-test-ws.mjs
 */
import WebSocket from 'ws';

const WS_URL = process.env.WS_URL ?? 'ws://localhost:4000/ws?matchId=demo&since=0';
const CLIENT_COUNT = Number.parseInt(process.env.CLIENTS ?? '50', 10);
const DURATION_MS = Number.parseInt(process.env.DURATION_MS ?? '15000', 10);

async function run() {
  console.log(`Connecting ${CLIENT_COUNT} WebSocket clients to ${WS_URL} for ${DURATION_MS}ms...`);

  const stats = Array.from({ length: CLIENT_COUNT }, (_, id) => ({
    id,
    connected: false,
    seqs: [],
    duplicates: 0,
    outOfOrder: 0,
    latencies: [],
    seen: new Set(),
    lastSeq: -1,
  }));

  const sockets = await Promise.all(
    stats.map(
      (s) =>
        new Promise((resolve) => {
          const ws = new WebSocket(WS_URL);
          const timeout = setTimeout(() => {
            ws.terminate();
            resolve(ws);
          }, 8000);

          ws.on('open', () => {
            clearTimeout(timeout);
            s.connected = true;
            resolve(ws);
          });

          ws.on('error', () => {
            clearTimeout(timeout);
            resolve(ws);
          });

          ws.on('message', (raw) => {
            const receivedAt = Date.now();
            try {
              const msg = JSON.parse(raw.toString());
              if (msg.type === 'ball' && typeof msg.seq === 'number') {
                if (s.seen.has(msg.seq)) {
                  s.duplicates += 1;
                } else {
                  s.seen.add(msg.seq);
                }
                if (s.lastSeq !== -1 && msg.seq < s.lastSeq) {
                  s.outOfOrder += 1;
                }
                s.lastSeq = Math.max(s.lastSeq, msg.seq);
                s.seqs.push(msg.seq);

                if (msg.timestamp) {
                  const ts = Date.parse(msg.timestamp);
                  if (Number.isFinite(ts) && receivedAt >= ts) {
                    s.latencies.push(receivedAt - ts);
                  }
                }
              }
            } catch {
              // Ignore invalid payload
            }
          });
        }),
    ),
  );

  const connectedCount = stats.filter((s) => s.connected).length;
  console.log(`Connected: ${connectedCount}/${CLIENT_COUNT}. Listening for deliveries...`);

  await new Promise((resolve) => setTimeout(resolve, DURATION_MS));

  for (const ws of sockets) {
    try {
      ws.close();
    } catch {
      // Ignore close errors
    }
  }

  // Analyze global set of observed seqs
  const allSeqs = new Set();
  for (const s of stats) {
    for (const seq of s.seqs) allSeqs.add(seq);
  }
  const sortedGlobalSeqs = [...allSeqs].sort((a, b) => a - b);

  let totalMissing = 0;
  let totalDuplicates = 0;
  let totalOutOfOrder = 0;
  const allLatencies = [];

  for (const s of stats) {
    if (!s.connected) continue;
    totalDuplicates += s.duplicates;
    totalOutOfOrder += s.outOfOrder;
    for (const seq of sortedGlobalSeqs) {
      if (!s.seen.has(seq)) totalMissing += 1;
    }
    allLatencies.push(...s.latencies);
  }

  allLatencies.sort((a, b) => a - b);
  const avgLatency =
    allLatencies.length > 0
      ? (allLatencies.reduce((a, b) => a + b, 0) / allLatencies.length).toFixed(1)
      : 'n/a';
  const p95Latency =
    allLatencies.length > 0
      ? allLatencies[Math.floor(allLatencies.length * 0.95)]
      : 'n/a';
  const maxLatency = allLatencies.length > 0 ? allLatencies[allLatencies.length - 1] : 'n/a';

  console.log('\n=== Krikbuzz Live 50-Client Load Test Report ===');
  console.log(`Connected clients : ${connectedCount}/${CLIENT_COUNT}`);
  console.log(`Unique balls seen : ${sortedGlobalSeqs.length}`);
  console.log(`Missing deliveries: ${totalMissing}`);
  console.log(`Duplicate msgs    : ${totalDuplicates}`);
  console.log(`Out-of-order msgs : ${totalOutOfOrder}`);
  console.log(`Avg latency (ms)  : ${avgLatency}`);
  console.log(`P95 latency (ms)  : ${p95Latency}`);
  console.log(`Max latency (ms)  : ${maxLatency}`);

  const ok =
    connectedCount === CLIENT_COUNT &&
    totalMissing === 0 &&
    totalDuplicates === 0 &&
    totalOutOfOrder === 0 &&
    (maxLatency === 'n/a' || Number(maxLatency) < 1000);

  if (!ok) {
    console.warn('\nWARNING: Load test reported issues or did not meet <1s SLA.');
    process.exitCode = 1;
  } else {
    console.log('\nPASS: All connected clients received all deliveries in order under 1 second.');
  }
}

run().catch((err) => {
  console.error('Load test crashed:', err);
  process.exit(1);
});
