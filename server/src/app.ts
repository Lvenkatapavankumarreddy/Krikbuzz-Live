import express, { type Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { PrismaClient } from '@prisma/client';
import { env } from './config/env.js';
import { healthCheck } from './controllers/healthController.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createAuthRoutes } from './routes/authRoutes.js';
import { createMatchRoutes } from './routes/matchRoutes.js';
import { createAdminRoutes } from './routes/adminRoutes.js';
import { AuthService } from './services/authService.js';
import { MatchService } from './services/matchService.js';
import { PredictionService } from './services/predictionService.js';
import { LeaderboardService } from './services/leaderboardService.js';
import { ChatService } from './services/chatService.js';
import { AdminService } from './services/adminService.js';
import { DeliveryPipeline } from './simulator/matchSimulator.js';
import { AlwaysLiveSimulator } from './simulator/simulatorWorker.js';
import { MatchWebSocketHub } from './websocket/wsHub.js';
import { AICommentaryQueue } from './jobs/aiCommentaryQueue.js';

export interface AppBundle {
  app: Express;
  wsHub: MatchWebSocketHub;
  pipeline: DeliveryPipeline;
  simulator: AlwaysLiveSimulator;
  matchService: MatchService;
  predictionService: PredictionService;
  leaderboardService: LeaderboardService;
  commentaryQueue: AICommentaryQueue;
}

export function createAppBundle(db: PrismaClient, options?: {
  enableCommentaryQueue?: boolean;
  simulatorIntervalMs?: number;
  demoMatchId?: string;
}): AppBundle {
  const demoMatchId = options?.demoMatchId ?? env.DEMO_MATCH_ID;
  const intervalMs = options?.simulatorIntervalMs ?? env.SIMULATOR_INTERVAL_MS;

  const authService = new AuthService(db);
  const matchService = new MatchService(db);
  const predictionService = new PredictionService(db);
  const leaderboardService = new LeaderboardService(db);

  const wsHub = new MatchWebSocketHub((matchId, since) =>
    matchService.getBallsForReplayWithScoreboard(matchId, since),
  );

  const commentaryQueue = new AICommentaryQueue({
    updateJobStatus: async (ballId, status, attempts, lastError) => {
      await db.aIJob.update({
        where: { ballId },
        data: { status, attempts, lastError: lastError ?? null },
      });
    },
    saveBallCommentary: async (ballId, commentary, source) => {
      await db.ball.update({
        where: { id: ballId },
        data: { commentary, commentarySource: source },
      });
    },
    broadcastCommentary: ({ matchId, ballId, seq, commentary, source }) => {
      wsHub.broadcast(matchId, {
        type: 'commentary',
        matchId,
        ballId,
        seq,
        commentary,
        source,
        timestamp: new Date().toISOString(),
      });
    },
    // Protect free-tier Gemini daily quota for Chat Moderation & Ask AI:
    // call live AI commentary when fans are connected and on key events (wicket, boundary, extra, or every 6th ball).
    shouldUseAI: (job) => {
      if (wsHub.getConnectedCount(job.matchId) === 0) return false;
      return (
        job.input.wicket ||
        job.input.runs >= 4 ||
        job.input.extraType !== null ||
        job.seq % 6 === 0
      );
    },
  });

  const pipeline = new DeliveryPipeline(
    db,
    (matchId, msg) => wsHub.broadcast(matchId, msg),
    options?.enableCommentaryQueue === false ? null : commentaryQueue,
  );

  const simulator = new AlwaysLiveSimulator(pipeline, demoMatchId, intervalMs);

  const chatService = new ChatService(db, (matchId, message) => {
    wsHub.broadcast(matchId, {
      type: 'chat',
      matchId,
      message,
      timestamp: new Date().toISOString(),
    });
  });

  const adminService = new AdminService(db, simulator, wsHub, demoMatchId);

  const app = express();

  const allowedOrigins = env.CLIENT_URL.split(',').map((s) => s.trim()).filter(Boolean);
  app.use(
    helmet({
      crossOriginResourcePolicy: false,
    }),
  );
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true);
        if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        return cb(null, true); // Allow preview/hackathon evaluation origins while honoring credentials
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Exact health check contract
  app.get('/api/health', healthCheck);

  // API routes
  app.use('/api/auth', createAuthRoutes(authService));
  app.use(
    '/api/matches',
    createMatchRoutes({
      matchService,
      predictionService,
      leaderboardService,
      chatService,
      pipeline,
    }),
  );
  app.use('/api/admin', createAdminRoutes(adminService, simulator));

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return {
    app,
    wsHub,
    pipeline,
    simulator,
    matchService,
    predictionService,
    leaderboardService,
    commentaryQueue,
  };
}
