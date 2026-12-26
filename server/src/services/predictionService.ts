import type { PrismaClient, Prisma } from '@prisma/client';
import { AppError } from '../utils/errors.js';
import {
  getBucketForRuns,
  isValidBucket,
  scorePredictionBucket,
  type PredictionBucket,
} from '../utils/buckets.js';
import { LeaderboardService } from './leaderboardService.js';
import type { LeaderboardEntryDTO } from '../models/types.js';

export class PredictionService {
  private readonly leaderboardService: LeaderboardService;

  constructor(private readonly db: PrismaClient) {
    this.leaderboardService = new LeaderboardService(db);
  }

  async submitPrediction(input: {
    userId: string;
    matchId: string;
    innings: number;
    over: number;
    bucket: string;
  }) {
    if (!isValidBucket(input.bucket)) {
      throw new AppError(400, 'Invalid bucket. Allowed values: "0-5", "6-10", "11+".', 'INVALID_BUCKET');
    }

    if (!Number.isInteger(input.innings) || input.innings < 1 || input.innings > 2) {
      throw new AppError(400, 'Innings must be 1 or 2.', 'INVALID_INNINGS');
    }

    if (!Number.isInteger(input.over) || input.over < 1) {
      throw new AppError(400, 'Over must be a positive integer (1-indexed).', 'INVALID_OVER');
    }

    return this.db.$transaction(async (tx) => {
      const match = await tx.match.findUnique({ where: { id: input.matchId } });
      if (!match) {
        throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
      }

      if (input.over > match.maxOvers) {
        throw new AppError(
          400,
          `Over must be between 1 and ${match.maxOvers} for this ${match.format} match.`,
          'INVALID_OVER',
        );
      }

      if (match.status === 'COMPLETED') {
        throw new AppError(409, 'Predictions are closed because the match is completed.', 'MATCH_COMPLETED');
      }

      if (input.innings < match.currentInnings) {
        throw new AppError(409, 'Predictions are locked for completed innings.', 'PREDICTION_LOCKED');
      }

      if (input.innings > match.currentInnings) {
        throw new AppError(409, 'Cannot predict a future innings before it begins.', 'INNINGS_NOT_STARTED');
      }

      const currentInnings = await tx.innings.findUnique({
        where: {
          matchId_cycleId_inningsNumber: {
            matchId: match.id,
            cycleId: match.currentCycle,
            inningsNumber: input.innings,
          },
        },
      });

      if (!currentInnings || currentInnings.status !== 'IN_PROGRESS') {
        throw new AppError(409, 'Predictions are locked because this innings is not in progress.', 'PREDICTION_LOCKED');
      }

      // Over is locked the moment its first delivery (including wide/no-ball) exists OR if legalBalls already passed it
      const completedOvers = Math.floor(currentInnings.legalBalls / 6);
      if (input.over <= completedOvers) {
        throw new AppError(409, `Predictions are locked for over ${input.over} (already completed).`, 'PREDICTION_LOCKED');
      }

      const firstBallOfOver = await tx.ball.findFirst({
        where: {
          matchId: match.id,
          cycleId: match.currentCycle,
          inningsId: currentInnings.id,
          over: input.over,
        },
        select: { id: true },
      });

      if (firstBallOfOver) {
        throw new AppError(
          409,
          `Predictions are locked for over ${input.over} because the over has already started.`,
          'PREDICTION_LOCKED',
        );
      }

      // Prevent duplicate predictions atomically
      const existing = await tx.prediction.findUnique({
        where: {
          userId_matchId_cycleId_innings_over: {
            userId: input.userId,
            matchId: match.id,
            cycleId: match.currentCycle,
            innings: input.innings,
            over: input.over,
          },
        },
      });

      if (existing) {
        throw new AppError(
          409,
          `You have already submitted a prediction for innings ${input.innings}, over ${input.over}.`,
          'DUPLICATE_PREDICTION',
        );
      }

      const created = await tx.prediction.create({
        data: {
          userId: input.userId,
          matchId: match.id,
          cycleId: match.currentCycle,
          innings: input.innings,
          over: input.over,
          bucket: input.bucket,
          status: 'PENDING',
        },
      });

      return created;
    });
  }

  async getUserPredictions(userId: string, matchId: string, cycleId?: number) {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    return this.db.prediction.findMany({
      where: {
        userId,
        matchId,
        ...(cycleId !== undefined ? { cycleId } : { cycleId: match.currentCycle }),
      },
      orderBy: [{ innings: 'desc' }, { over: 'desc' }],
    });
  }

  /**
   * Idempotently scores all pending predictions for a completed over and updates leaderboard rows.
   */
  async scoreCompletedOver(params: {
    tx?: Prisma.TransactionClient;
    matchId: string;
    cycleId: number;
    inningsId: string;
    inningsNumber: number;
    over: number;
  }): Promise<{
    actualRuns: number;
    actualBucket: PredictionBucket;
    scoredCount: number;
    leaderboard: LeaderboardEntryDTO[];
  }> {
    const run = async (tx: Prisma.TransactionClient) => {
      const overBalls = await tx.ball.findMany({
        where: {
          matchId: params.matchId,
          cycleId: params.cycleId,
          inningsId: params.inningsId,
          over: params.over,
        },
      });

      const actualRuns = overBalls.reduce((sum, b) => sum + b.totalRuns, 0);
      const actualBucket = getBucketForRuns(actualRuns);

      const pendingPredictions = await tx.prediction.findMany({
        where: {
          matchId: params.matchId,
          cycleId: params.cycleId,
          innings: params.inningsNumber,
          over: params.over,
          status: 'PENDING',
        },
      });

      let scoredCount = 0;

      for (const pred of pendingPredictions) {
        const points = scorePredictionBucket(pred.bucket as PredictionBucket, actualBucket);
        const isCorrect = points === 10;

        // Conditional update prevents double-scoring under concurrent execution
        const updated = await tx.prediction.updateMany({
          where: {
            id: pred.id,
            status: 'PENDING',
          },
          data: {
            actualBucket,
            actualRuns,
            points,
            status: 'SCORED',
            scoredAt: new Date(),
          },
        });

        if (updated.count === 1) {
          scoredCount += 1;
          await tx.leaderboard.upsert({
            where: {
              userId_matchId: {
                userId: pred.userId,
                matchId: params.matchId,
              },
            },
            create: {
              userId: pred.userId,
              matchId: params.matchId,
              points,
              correctPredictions: isCorrect ? 1 : 0,
              totalPredictions: 1,
            },
            update: {
              points: { increment: points },
              correctPredictions: { increment: isCorrect ? 1 : 0 },
              totalPredictions: { increment: 1 },
            },
          });
        }
      }

      return { actualRuns, actualBucket, scoredCount };
    };

    const outcome = params.tx
      ? await run(params.tx)
      : await this.db.$transaction(async (tx) => run(tx));

    const leaderboard = await this.leaderboardService.getLeaderboard(params.matchId);
    return { ...outcome, leaderboard };
  }
}
