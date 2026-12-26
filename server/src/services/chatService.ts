import type { PrismaClient } from '@prisma/client';
import { AppError } from '../utils/errors.js';
import { chatRateLimiter } from '../middleware/rateLimit.js';
import { moderateChatMessage } from '../ai/moderation.js';

export interface ChatBroadcastFn {
  (matchId: string, message: {
    id: string;
    userId: string;
    userName: string;
    text: string;
    createdAt: string;
  }): void;
}

export class ChatService {
  constructor(
    private readonly db: PrismaClient,
    private readonly onBroadcast: ChatBroadcastFn,
  ) {}

  async getMessages(matchId: string, limit = 50) {
    const match = await this.db.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const safeLimit = Math.min(Math.max(1, limit), 100);
    const messages = await this.db.chatMessage.findMany({
      where: { matchId, moderationStatus: 'APPROVED' },
      include: {
        user: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    return messages.reverse().map((m) => ({
      id: m.id,
      userId: m.userId,
      userName: m.user?.name ?? 'Fan',
      text: m.text,
      moderationStatus: m.moderationStatus,
      createdAt: m.createdAt.toISOString(),
    }));
  }

  async postMessage(input: { userId: string; userName: string; matchId: string; text: string }) {
    const match = await this.db.match.findUnique({ where: { id: input.matchId }, select: { id: true } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const trimmed = input.text.trim();
    if (!trimmed) {
      throw new AppError(400, 'Message text cannot be empty', 'EMPTY_MESSAGE');
    }
    if (trimmed.length > 300) {
      throw new AppError(400, 'Message text cannot exceed 300 characters', 'MESSAGE_TOO_LONG');
    }

    // 1. Mandatory backend rate limit: max 5 messages per user per 10 seconds
    const rate = chatRateLimiter.consume(input.userId);
    if (!rate.allowed) {
      await this.db.moderationLog
        .create({
          data: {
            userId: input.userId,
            matchId: input.matchId,
            textPreview: trimmed.slice(0, 120),
            allowed: false,
            reason: 'Rate limit exceeded (max 5 messages per 10 seconds)',
            source: 'RATE_LIMIT',
          },
        })
        .catch(() => undefined);

      throw new AppError(
        429,
        'Rate limit exceeded: maximum 5 messages per 10 seconds. Please slow down.',
        'CHAT_RATE_LIMITED',
      );
    }

    // 2. Mandatory server-side AI moderation BEFORE storing or broadcasting
    let modResult;
    try {
      modResult = await moderateChatMessage(trimmed);
    } catch (err) {
      await this.db.moderationLog
        .create({
          data: {
            userId: input.userId,
            matchId: input.matchId,
            textPreview: trimmed.slice(0, 120),
            allowed: false,
            reason: err instanceof Error ? err.message.slice(0, 180) : 'Moderation unavailable',
            source: 'UNAVAILABLE',
          },
        })
        .catch(() => undefined);
      throw err;
    }

    if (!modResult.allowed) {
      await this.db.moderationLog
        .create({
          data: {
            userId: input.userId,
            matchId: input.matchId,
            textPreview: trimmed.slice(0, 120),
            allowed: false,
            reason: modResult.reason || 'Blocked by AI moderation',
            source: 'AI',
          },
        })
        .catch(() => undefined);

      throw new AppError(
        422,
        `Your message was not published because it violates our community guidelines.${modResult.reason ? ` (${modResult.reason})` : ''}`,
        'MODERATION_REJECTED',
        { moderation: modResult },
      );
    }

    // 3. Persist accepted message and broadcast to match room
    const saved = await this.db.chatMessage.create({
      data: {
        userId: input.userId,
        matchId: input.matchId,
        text: trimmed,
        moderationStatus: 'APPROVED',
      },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    await this.db.moderationLog
      .create({
        data: {
          userId: input.userId,
          matchId: input.matchId,
          textPreview: trimmed.slice(0, 120),
          allowed: true,
          reason: '',
          source: 'AI',
        },
      })
      .catch(() => undefined);

    const dto = {
      id: saved.id,
      userId: saved.userId,
      userName: saved.user?.name ?? input.userName,
      text: saved.text,
      createdAt: saved.createdAt.toISOString(),
    };

    this.onBroadcast(input.matchId, dto);
    return dto;
  }
}
