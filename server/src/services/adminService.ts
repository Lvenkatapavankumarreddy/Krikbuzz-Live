import type { PrismaClient } from '@prisma/client';
import { MatchService } from './matchService.js';
import type { AlwaysLiveSimulator } from '../simulator/simulatorWorker.js';
import type { MatchWebSocketHub } from '../websocket/wsHub.js';

export class AdminService {
  private readonly matchService: MatchService;

  constructor(
    private readonly db: PrismaClient,
    private readonly simulator: AlwaysLiveSimulator,
    private readonly wsHub: MatchWebSocketHub,
    private readonly demoMatchId: string,
  ) {
    this.matchService = new MatchService(db);
  }

  async getOverview() {
    const match = await this.matchService.getMatchDetails(this.demoMatchId).catch(() => null);
    const recentDeliveries = await this.matchService
      .getBallsSince(this.demoMatchId, Math.max(0, (match?.latestSeq ?? 0) - 20))
      .catch(() => []);

    const [users, moderationLogs, totalPredictions, scoredPredictions, totalChatMessages] =
      await Promise.all([
        this.db.user.findMany({
          select: { id: true, name: true, email: true, role: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        }),
        this.db.moderationLog.findMany({
          include: { user: { select: { id: true, name: true, email: true } } },
          orderBy: { createdAt: 'desc' },
          take: 40,
        }),
        this.db.prediction.count({ where: { matchId: this.demoMatchId } }),
        this.db.prediction.count({ where: { matchId: this.demoMatchId, status: 'SCORED' } }),
        this.db.chatMessage.count({ where: { matchId: this.demoMatchId } }),
      ]);

    const blockedModerationCount = moderationLogs.filter((m) => !m.allowed).length;

    return {
      match,
      simulator: this.simulator.getStatus(),
      connectedClients: this.wsHub.getConnectedCount(this.demoMatchId),
      stats: {
        totalUsers: users.length,
        totalPredictions,
        scoredPredictions,
        pendingPredictions: Math.max(0, totalPredictions - scoredPredictions),
        totalChatMessages,
        blockedModerationCount,
      },
      recentDeliveries: recentDeliveries.reverse().slice(0, 15),
      users: users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        createdAt: u.createdAt.toISOString(),
      })),
      moderationLogs: moderationLogs.map((log) => ({
        id: log.id,
        userId: log.userId,
        userName: log.user?.name ?? 'User',
        textPreview: log.textPreview,
        allowed: log.allowed,
        reason: log.reason,
        source: log.source,
        createdAt: log.createdAt.toISOString(),
      })),
    };
  }
}
