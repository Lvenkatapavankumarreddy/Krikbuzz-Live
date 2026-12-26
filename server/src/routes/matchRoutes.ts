import { Router } from 'express';
import { createMatchController } from '../controllers/matchController.js';
import { createPredictionController, predictionSchema } from '../controllers/predictionController.js';
import { createLeaderboardController } from '../controllers/leaderboardController.js';
import { createChatController, chatMessageSchema } from '../controllers/chatController.js';
import { createAskController, askSchema } from '../controllers/askController.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { aiRateLimiter, createRateLimitMiddleware } from '../middleware/rateLimit.js';
import type { MatchService } from '../services/matchService.js';
import type { PredictionService } from '../services/predictionService.js';
import type { LeaderboardService } from '../services/leaderboardService.js';
import type { ChatService } from '../services/chatService.js';
import type { DeliveryPipeline } from '../simulator/matchSimulator.js';

export function createMatchRoutes(deps: {
  matchService: MatchService;
  predictionService: PredictionService;
  leaderboardService: LeaderboardService;
  chatService: ChatService;
  pipeline: DeliveryPipeline;
}): Router {
  const router = Router();
  const matchCtrl = createMatchController(deps.matchService, deps.pipeline);
  const predCtrl = createPredictionController(deps.predictionService);
  const lbCtrl = createLeaderboardController(deps.leaderboardService);
  const chatCtrl = createChatController(deps.chatService);
  const askCtrl = createAskController(deps.matchService);

  const askRateLimit = createRateLimitMiddleware(
    aiRateLimiter,
    (req) => req.user?.sub ?? req.ip ?? 'anonymous',
    'Too many AI questions. Please wait a minute and try again.',
  );

  router.get('/', matchCtrl.listMatches);
  router.get('/:id', matchCtrl.getMatch);
  router.get('/:id/balls', matchCtrl.getBalls);
  router.get('/:id/scorecard', matchCtrl.getScorecard);
  router.get('/:id/analytics', matchCtrl.getAnalytics);

  router.get('/:id/predictions', requireAuth, predCtrl.getMyPredictions);
  router.post(
    '/:id/predictions',
    requireAuth,
    validateBody(predictionSchema),
    predCtrl.createPrediction,
  );

  router.get('/:id/leaderboard', lbCtrl.getLeaderboard);

  router.get('/:id/chat', chatCtrl.getMessages);
  router.post('/:id/chat', requireAuth, validateBody(chatMessageSchema), chatCtrl.postMessage);

  router.post('/:id/ask', optionalAuth, askRateLimit, validateBody(askSchema), askCtrl.ask);

  // Admin-only simulation endpoint
  router.post('/:id/simulate', requireAuth, requireRole('admin'), matchCtrl.simulate);

  return router;
}
