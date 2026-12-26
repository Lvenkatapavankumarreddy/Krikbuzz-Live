import { describe, it, expect, afterEach } from 'vitest';
import http from 'node:http';
import WebSocket from 'ws';
import { createMockPrisma } from './helpers/mockDb.js';
import { createAppBundle, type AppBundle } from '../src/app.js';

function waitForOpen(ws: WebSocket): Promise<void> {
  return new Promise((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', (err) => reject(err));
  });
}

describe('Real-Time WebSocket Hub (50-client fan-out & Replay)', () => {
  let server: http.Server | null = null;
  let bundle: AppBundle | null = null;

  afterEach(async () => {
    await bundle?.wsHub.close();
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = null;
    }
    bundle = null;
  });

  it('delivers every ball to 50 concurrent WebSocket clients under 1s with zero loss or duplicates', async () => {
    const db = await createMockPrisma();
    bundle = createAppBundle(db, { enableCommentaryQueue: false });
    server = http.createServer(bundle.app);
    await bundle.wsHub.attach(server, false);

    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };
    const wsUrl = `ws://127.0.0.1:${address.port}/ws?matchId=demo&since=0`;

    const CLIENT_COUNT = 50;
    const receivedByClient: number[][] = Array.from({ length: CLIENT_COUNT }, () => []);
    const timestampsBySeq = new Map<number, number[]>();

    const clients = await Promise.all(
      Array.from({ length: CLIENT_COUNT }, async (_, idx) => {
        const ws = new WebSocket(wsUrl);
        await waitForOpen(ws);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'ball') {
            receivedByClient[idx]!.push(msg.seq);
            const list = timestampsBySeq.get(msg.seq) ?? [];
            list.push(Date.now());
            timestampsBySeq.set(msg.seq, list);
          }
        });
        return ws;
      }),
    );

    // Wait briefly for replay_complete
    await new Promise((r) => setTimeout(r, 80));

    const BALLS = 5;
    const sentAt = new Map<number, number>();
    for (let i = 1; i <= BALLS; i += 1) {
      sentAt.set(i, Date.now());
      await bundle.pipeline.processNextDelivery('demo');
      await new Promise((r) => setTimeout(r, 25));
    }

    // Allow final frames to flush
    await new Promise((r) => setTimeout(r, 150));

    let maxLatencyMs = 0;
    for (let idx = 0; idx < CLIENT_COUNT; idx += 1) {
      expect(receivedByClient[idx]).toEqual([1, 2, 3, 4, 5]);
    }
    for (let seq = 1; seq <= BALLS; seq += 1) {
      const times = timestampsBySeq.get(seq) ?? [];
      expect(times).toHaveLength(CLIENT_COUNT);
      for (const t of times) {
        maxLatencyMs = Math.max(maxLatencyMs, t - (sentAt.get(seq) ?? t));
      }
    }
    expect(maxLatencyMs).toBeLessThan(1000);

    for (const ws of clients) ws.close();
  });

  it('replays missed balls strictly in ascending order on reconnect without duplicates', async () => {
    const db = await createMockPrisma();
    bundle = createAppBundle(db, { enableCommentaryQueue: false });
    server = http.createServer(bundle.app);
    await bundle.wsHub.attach(server, false);

    await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', () => resolve()));
    const address = server.address() as { port: number };

    // Generate 6 balls before reconnecting client arrives
    for (let i = 0; i < 6; i += 1) {
      await bundle.pipeline.processNextDelivery('demo');
    }

    const ws = new WebSocket(`ws://127.0.0.1:${address.port}/ws?matchId=demo&since=2`);
    const seqs: number[] = [];
    let replayDone = false;

    await new Promise<void>((resolve) => {
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') seqs.push(msg.seq);
        if (msg.type === 'replay_complete') {
          replayDone = true;
          resolve();
        }
      });
    });

    expect(replayDone).toBe(true);
    expect(seqs).toEqual([3, 4, 5, 6]);

    // Now emit 2 live balls and verify exact continuation without duplicates
    await bundle.pipeline.processNextDelivery('demo');
    await bundle.pipeline.processNextDelivery('demo');
    await new Promise((r) => setTimeout(r, 80));

    expect(seqs).toEqual([3, 4, 5, 6, 7, 8]);
    ws.close();
  });
});
