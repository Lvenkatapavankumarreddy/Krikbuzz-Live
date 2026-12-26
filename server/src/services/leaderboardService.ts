import type { PrismaClient } from '@prisma/client';
import type { LeaderboardEntryDTO } from '../models/types.js';

export class LeaderboardService {
  constructor(private readonly db: PrismaClient) {}

  async getLeaderboard(matchId: string): Promise<LeaderboardEntryDTO[]> {
    const rows = await this.db.leaderboard.findMany({
      where: { matchId },
      include: {
        user: {
          select: { id: true, name: true },
        },
      },
      orderBy: [
        { points: 'desc' },
        { correctPredictions: 'desc' },
        { totalPredictions: 'asc' },
        { userId: 'asc' },
      ],
    });

    const computed = rows.map((row) => {
      const accuracy =
        row.totalPredictions > 0
          ? Number(((row.correctPredictions / row.totalPredictions) * 100).toFixed(1))
          : 0;
      return {
        userId: row.userId,
        name: row.user?.name ?? 'Fan',
        points: row.points,
        totalPoints: row.points,
        correctPredictions: row.correctPredictions,
        totalPredictions: row.totalPredictions,
        accuracy,
      };
    });

    // Deterministic sorting: points DESC, correctPredictions DESC, accuracy DESC, userId ASC
    computed.sort(
      (a, b) =>
        b.points - a.points ||
        b.correctPredictions - a.correctPredictions ||
        b.accuracy - a.accuracy ||
        a.userId.localeCompare(b.userId),
    );

    return computed.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));
  }
}
