import { buildFallbackCommentary, generateBallCommentary, type CommentaryInput } from '../ai/commentary.js';
import { logger } from '../config/logger.js';

export interface CommentaryJobPayload {
  ballId: string;
  matchId: string;
  seq: number;
  input: CommentaryInput;
}

export interface CommentaryQueueDeps {
  updateJobStatus: (
    ballId: string,
    status: 'PROCESSING' | 'COMPLETED' | 'FAILED',
    attempts: number,
    lastError?: string | null,
  ) => Promise<void>;
  saveBallCommentary: (
    ballId: string,
    commentary: string,
    source: 'AI' | 'FALLBACK',
  ) => Promise<void>;
  broadcastCommentary: (payload: {
    matchId: string;
    ballId: string;
    seq: number;
    commentary: string;
    source: 'AI' | 'FALLBACK';
  }) => void;
  /** Optional predicate to preserve Gemini API quota when idle or on routine balls. */
  shouldUseAI?: (job: CommentaryJobPayload) => boolean;
}

/**
 * Non-blocking asynchronous background queue for AI commentary generation.
 * Live score and WebSocket ball broadcasts NEVER wait on this queue.
 */
export class AICommentaryQueue {
  private queue: CommentaryJobPayload[] = [];
  private active = 0;
  private readonly concurrency: number;
  private quotaBackoffUntil = 0;

  constructor(
    private readonly deps: CommentaryQueueDeps,
    concurrency = 2,
  ) {
    this.concurrency = concurrency;
  }

  enqueue(job: CommentaryJobPayload): void {
    this.queue.push(job);
    this.drain();
  }

  getPendingCount(): number {
    return this.queue.length + this.active;
  }

  private drain(): void {
    while (this.active < this.concurrency && this.queue.length > 0) {
      const job = this.queue.shift();
      if (!job) break;
      this.active += 1;
      void this.process(job).finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }

  private async process(job: CommentaryJobPayload): Promise<void> {
    const maxAttempts = 2;
    try {
      await this.deps.updateJobStatus(job.ballId, 'PROCESSING', 1, null);

      const useAI =
        Date.now() >= this.quotaBackoffUntil &&
        (this.deps.shouldUseAI ? this.deps.shouldUseAI(job) : true);

      const result = useAI
        ? await generateBallCommentary(job.input, maxAttempts)
        : { text: buildFallbackCommentary(job.input), source: 'FALLBACK' as const };

      if (useAI && result.source === 'FALLBACK') {
        // Brief backoff on repeated AI fallback to protect chat moderation & Q&A quota
        this.quotaBackoffUntil = Date.now() + 60_000;
      }

      await this.deps.saveBallCommentary(job.ballId, result.text, result.source);
      await this.deps.updateJobStatus(job.ballId, 'COMPLETED', result.source === 'AI' ? 1 : maxAttempts, null);
      this.deps.broadcastCommentary({
        matchId: job.matchId,
        ballId: job.ballId,
        seq: job.seq,
        commentary: result.text,
        source: result.source,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      logger.warn('AI commentary job failed', { ballId: job.ballId, seq: job.seq, message });
      await this.deps.updateJobStatus(job.ballId, 'FAILED', maxAttempts, message).catch(() => undefined);
    }
  }
}
