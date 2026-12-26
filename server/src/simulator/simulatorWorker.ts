import { logger } from '../config/logger.js';
import type { DeliveryPipeline } from './matchSimulator.js';

export interface SimulatorStatusDTO {
  matchId: string;
  running: boolean;
  paused: boolean;
  intervalMs: number;
  lastTickAt: string | null;
  totalTicks: number;
  lastError: string | null;
}

/**
 * Singleton always-running cricket simulator worker.
 * Guarantees no overlapping delivery ticks and supports pause/resume from Admin dashboard.
 */
export class AlwaysLiveSimulator {
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  private paused = false;
  private ticking = false;
  private lastTickAt: string | null = null;
  private totalTicks = 0;
  private lastError: string | null = null;

  constructor(
    private readonly pipeline: DeliveryPipeline,
    private readonly matchId: string,
    private readonly intervalMs: number,
  ) {}

  start(): void {
    if (this.running) {
      this.paused = false;
      return;
    }
    this.running = true;
    this.paused = false;
    this.lastError = null;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.timer.unref?.();
    logger.info('Always-live cricket simulator started', {
      matchId: this.matchId,
      intervalMs: this.intervalMs,
    });
  }

  pause(): void {
    this.paused = true;
    logger.info('Cricket simulator paused', { matchId: this.matchId });
  }

  resume(): void {
    if (!this.running) {
      this.start();
      return;
    }
    this.paused = false;
    logger.info('Cricket simulator resumed', { matchId: this.matchId });
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.running = false;
    this.paused = false;
    logger.info('Cricket simulator stopped', { matchId: this.matchId });
  }

  async tick(): Promise<void> {
    if (this.paused || this.ticking) return;
    this.ticking = true;
    try {
      await this.pipeline.processNextDelivery(this.matchId);
      this.lastTickAt = new Date().toISOString();
      this.totalTicks += 1;
      this.lastError = null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('already being processed')) {
        this.lastError = msg;
        logger.error('Simulator tick failed', { matchId: this.matchId, message: msg });
      }
    } finally {
      this.ticking = false;
    }
  }

  getStatus(): SimulatorStatusDTO {
    return {
      matchId: this.matchId,
      running: this.running && !this.paused,
      paused: this.paused,
      intervalMs: this.intervalMs,
      lastTickAt: this.lastTickAt,
      totalTicks: this.totalTicks,
      lastError: this.lastError,
    };
  }
}
