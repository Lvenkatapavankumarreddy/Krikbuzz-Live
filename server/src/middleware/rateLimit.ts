import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors.js';

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  consume(key: string, now = Date.now()): { allowed: boolean; remaining: number; retryAfterMs: number } {
    const cutoff = now - this.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterMs = Math.max(100, oldest + this.windowMs - now);
      this.buckets.set(key, timestamps);
      return { allowed: false, remaining: 0, retryAfterMs };
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterMs: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }

  prune(now = Date.now()): void {
    const cutoff = now - this.windowMs;
    for (const [key, list] of this.buckets.entries()) {
      const active = list.filter((ts) => ts > cutoff);
      if (active.length === 0) {
        this.buckets.delete(key);
      } else {
        this.buckets.set(key, active);
      }
    }
  }
}

export function createRateLimitMiddleware(
  limiter: SlidingWindowRateLimiter,
  keyFn: (req: Request) => string,
  errorMessage = 'Too many requests. Please slow down.',
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = keyFn(req);
    const result = limiter.consume(key);
    res.setHeader('X-RateLimit-Remaining', String(result.remaining));
    if (!result.allowed) {
      res.setHeader('Retry-After', String(Math.ceil(result.retryAfterMs / 1000)));
      next(new AppError(429, errorMessage, 'RATE_LIMITED'));
      return;
    }
    next();
  };
}

// Shared limiters
export const aiRateLimiter = new SlidingWindowRateLimiter(20, 60_000); // 20 AI questions per minute per IP/user
export const chatRateLimiter = new SlidingWindowRateLimiter(5, 10_000); // Mandatory: max 5 messages per user per 10 seconds
