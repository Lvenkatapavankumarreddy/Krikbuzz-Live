import { Redis } from 'ioredis';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import type { WsServerMessage } from '../models/types.js';

const CHANNEL_PREFIX = 'krikbuzz:match:';

export interface PubSubAdapter {
  isEnabled(): boolean;
  publish(matchId: string, message: WsServerMessage): Promise<void>;
  subscribe(handler: (matchId: string, message: WsServerMessage) => void): Promise<void>;
  close(): Promise<void>;
}

export class RedisPubSubAdapter implements PubSubAdapter {
  private pub: Redis | null = null;
  private sub: Redis | null = null;
  private enabled = false;
  private readonly instanceId = `${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

  constructor(private readonly redisUrl = env.REDIS_URL) {}

  async init(): Promise<void> {
    if (!this.redisUrl) {
      this.enabled = false;
      return;
    }
    try {
      this.pub = new Redis(this.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
      this.sub = new Redis(this.redisUrl, { maxRetriesPerRequest: 2, lazyConnect: true });
      this.pub.on('error', (err: Error) => logger.warn('Redis pub error', { message: err.message }));
      this.sub.on('error', (err: Error) => logger.warn('Redis sub error', { message: err.message }));
      await this.pub.connect();
      await this.sub.connect();
      this.enabled = true;
      logger.info('Redis Pub/Sub connected for multi-instance WebSocket scaling');
    } catch (err) {
      logger.warn('Redis Pub/Sub unavailable, continuing in single-instance mode', {
        message: err instanceof Error ? err.message : String(err),
      });
      await this.close();
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  async publish(matchId: string, message: WsServerMessage): Promise<void> {
    if (!this.enabled || !this.pub) return;
    const envelope = JSON.stringify({ origin: this.instanceId, matchId, message });
    await this.pub.publish(`${CHANNEL_PREFIX}${matchId}`, envelope);
  }

  async subscribe(handler: (matchId: string, message: WsServerMessage) => void): Promise<void> {
    if (!this.enabled || !this.sub) return;
    await this.sub.psubscribe(`${CHANNEL_PREFIX}*`);
    this.sub.on('pmessage', (_pattern: string, _channel: string, raw: string) => {
      try {
        const parsed = JSON.parse(raw) as {
          origin?: string;
          matchId?: string;
          message?: WsServerMessage;
        };
        if (parsed.origin === this.instanceId) return; // Already delivered locally
        if (parsed.matchId && parsed.message) {
          handler(parsed.matchId, parsed.message);
        }
      } catch {
        logger.warn('Ignored malformed Redis pubsub message');
      }
    });
  }

  async close(): Promise<void> {
    this.enabled = false;
    await Promise.allSettled([
      this.pub ? this.pub.quit() : Promise.resolve(),
      this.sub ? this.sub.quit() : Promise.resolve(),
    ]);
    this.pub = null;
    this.sub = null;
  }
}
