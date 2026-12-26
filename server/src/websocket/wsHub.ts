import type { Server as HttpServer } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { logger } from '../config/logger.js';
import type { BallEventDTO, ScoreboardDTO, WsServerMessage } from '../models/types.js';
import { RedisPubSubAdapter } from './redisPubSub.js';

export type MissedBallsFetcher = (
  matchId: string,
  since: number,
) => Promise<Array<{ delivery: BallEventDTO; scoreboard: ScoreboardDTO }>>;

interface ClientState {
  ws: WebSocket;
  matchId: string;
  isAlive: boolean;
  mode: 'REPLAYING' | 'LIVE';
  replayedMaxSeq: number;
  pendingQueue: WsServerMessage[];
}

const MAX_BUFFERED_BYTES = 1024 * 1024; // 1 MB slow-client guard
const HEARTBEAT_INTERVAL_MS = 25_000;

export class MatchWebSocketHub {
  private wss: WebSocketServer | null = null;
  private rooms = new Map<string, Set<ClientState>>();
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private pubSub: RedisPubSubAdapter | null = null;
  private missedBallsFetcher: MissedBallsFetcher;

  constructor(missedBallsFetcher: MissedBallsFetcher) {
    this.missedBallsFetcher = missedBallsFetcher;
  }

  setMissedBallsFetcher(fetcher: MissedBallsFetcher): void {
    this.missedBallsFetcher = fetcher;
  }

  async attach(server: HttpServer, enableRedis = false): Promise<void> {
    if (enableRedis) {
      this.pubSub = new RedisPubSubAdapter();
      await this.pubSub.init();
      if (this.pubSub.isEnabled()) {
        await this.pubSub.subscribe((matchId, message) => {
          this.broadcastLocal(matchId, message);
        });
      }
    }

    this.wss = new WebSocketServer({
      server,
      path: '/ws',
      perMessageDeflate: false, // Lower CPU and lower latency for real-time fan-out
    });

    this.wss.on('connection', (ws, req) => {
      void this.handleConnection(ws, req.url ?? '/ws');
    });

    this.wss.on('error', (err) => {
      logger.error('WebSocket server error', { message: err.message });
    });

    this.heartbeatTimer = setInterval(() => {
      this.runHeartbeat();
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref?.();

    logger.info('WebSocket hub attached at /ws');
  }

  private async handleConnection(ws: WebSocket, rawUrl: string): Promise<void> {
    const parsedUrl = new URL(rawUrl, 'http://localhost');
    const matchId = (parsedUrl.searchParams.get('matchId') ?? 'demo').trim() || 'demo';
    const sinceParam = parsedUrl.searchParams.get('since');
    let since = 0;
    if (sinceParam !== null && sinceParam.trim() !== '') {
      const parsedSince = Number.parseInt(sinceParam, 10);
      if (Number.isFinite(parsedSince) && parsedSince >= 0) {
        since = parsedSince;
      }
    }

    const client: ClientState = {
      ws,
      matchId,
      isAlive: true,
      mode: 'REPLAYING',
      replayedMaxSeq: since,
      pendingQueue: [],
    };

    this.addClient(matchId, client);

    ws.on('pong', () => {
      client.isAlive = true;
    });

    ws.on('message', (data) => {
      // Optional lightweight client ping message support
      try {
        const text = data.toString();
        if (text === 'ping') {
          this.safeSend(client, JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore unexpected client payload
      }
    });

    ws.on('close', () => {
      this.removeClient(client);
    });

    ws.on('error', () => {
      this.removeClient(client);
    });

    // Fetch & replay missed deliveries without losing or duplicating live balls
    try {
      const missed = await this.missedBallsFetcher(matchId, since);
      if (ws.readyState !== WebSocket.OPEN) {
        this.removeClient(client);
        return;
      }

      const sortedMissed = [...missed].sort((a, b) => a.delivery.seq - b.delivery.seq);
      let replayedCount = 0;

      for (const item of sortedMissed) {
        if (item.delivery.seq <= client.replayedMaxSeq) continue;
        const msg: WsServerMessage = {
          type: 'ball',
          seq: item.delivery.seq,
          matchId,
          delivery: item.delivery,
          scoreboard: item.scoreboard,
          timestamp: new Date().toISOString(),
        };
        if (this.safeSend(client, JSON.stringify(msg))) {
          client.replayedMaxSeq = item.delivery.seq;
          replayedCount += 1;
        }
      }

      // Drain any live messages buffered while replay query ran
      while (client.pendingQueue.length > 0 && ws.readyState === WebSocket.OPEN) {
        const batch = client.pendingQueue.splice(0, client.pendingQueue.length);
        const balls = batch
          .filter((m): m is Extract<WsServerMessage, { type: 'ball' }> => m.type === 'ball')
          .sort((a, b) => a.seq - b.seq);
        const others = batch.filter((m) => m.type !== 'ball');

        for (const ballMsg of balls) {
          if (ballMsg.seq <= client.replayedMaxSeq) continue;
          if (this.safeSend(client, JSON.stringify(ballMsg))) {
            client.replayedMaxSeq = ballMsg.seq;
          }
        }
        for (const otherMsg of others) {
          this.safeSend(client, JSON.stringify(otherMsg));
        }
      }

      client.mode = 'LIVE';

      const doneMsg: WsServerMessage = {
        type: 'replay_complete',
        matchId,
        since,
        replayedCount,
        latestSeq: client.replayedMaxSeq,
        timestamp: new Date().toISOString(),
      };
      this.safeSend(client, JSON.stringify(doneMsg));
    } catch (err) {
      logger.error('Failed to replay missed balls for WebSocket client', {
        matchId,
        since,
        message: err instanceof Error ? err.message : String(err),
      });
      client.mode = 'LIVE';
    }
  }

  private addClient(matchId: string, client: ClientState): void {
    let set = this.rooms.get(matchId);
    if (!set) {
      set = new Set();
      this.rooms.set(matchId, set);
    }
    set.add(client);
  }

  private removeClient(client: ClientState): void {
    const set = this.rooms.get(client.matchId);
    if (!set) return;
    set.delete(client);
    if (set.size === 0) {
      this.rooms.delete(client.matchId);
    }
  }

  private safeSend(client: ClientState, serialized: string): boolean {
    if (client.ws.readyState !== WebSocket.OPEN) return false;
    if (client.ws.bufferedAmount > MAX_BUFFERED_BYTES) {
      // Slow client protection: drop or close without blocking other clients
      return false;
    }
    try {
      client.ws.send(serialized);
      return true;
    } catch {
      this.removeClient(client);
      return false;
    }
  }

  private runHeartbeat(): void {
    for (const set of this.rooms.values()) {
      for (const client of set) {
        if (!client.isAlive) {
          client.ws.terminate();
          this.removeClient(client);
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          client.ws.ping();
        }
      }
    }
  }

  broadcast(matchId: string, message: WsServerMessage): void {
    this.broadcastLocal(matchId, message);
    if (this.pubSub?.isEnabled()) {
      void this.pubSub.publish(matchId, message).catch((err) => {
        logger.warn('Failed to publish WS event to Redis', {
          matchId,
          message: err instanceof Error ? err.message : String(err),
        });
      });
    }
  }

  broadcastLocal(matchId: string, message: WsServerMessage): void {
    const set = this.rooms.get(matchId);
    if (!set || set.size === 0) return;

    const serialized = JSON.stringify(message);

    for (const client of set) {
      if (client.mode === 'REPLAYING') {
        client.pendingQueue.push(message);
        continue;
      }

      if (message.type === 'ball') {
        if (message.seq <= client.replayedMaxSeq) continue;
        if (this.safeSend(client, serialized)) {
          client.replayedMaxSeq = message.seq;
        }
      } else {
        this.safeSend(client, serialized);
      }
    }
  }

  getConnectedCount(matchId?: string): number {
    if (matchId) return this.rooms.get(matchId)?.size ?? 0;
    let total = 0;
    for (const set of this.rooms.values()) total += set.size;
    return total;
  }

  async close(): Promise<void> {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    for (const set of this.rooms.values()) {
      for (const client of set) {
        client.ws.close(1001, 'Server shutting down');
      }
    }
    this.rooms.clear();
    if (this.wss) {
      await new Promise<void>((resolve) => this.wss?.close(() => resolve()));
      this.wss = null;
    }
    if (this.pubSub) {
      await this.pubSub.close();
      this.pubSub = null;
    }
  }
}
