import type { Request, Response, NextFunction } from 'express';
import type { MatchService } from '../services/matchService.js';
import type { DeliveryPipeline } from '../simulator/matchSimulator.js';
import { AppError } from '../utils/errors.js';

export function createMatchController(
  matchService: MatchService,
  pipeline: DeliveryPipeline,
) {
  return {
    listMatches: async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const matches = await matchService.listMatches();
        res.status(200).json({ matches });
      } catch (err) {
        next(err);
      }
    },

    getMatch: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const match = await matchService.getMatchDetails(String(req.params.id));
        res.status(200).json(match);
      } catch (err) {
        next(err);
      }
    },

    getBalls: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const sinceRaw = req.query.since;
        let since = 0;
        if (sinceRaw !== undefined && String(sinceRaw).trim() !== '') {
          const parsed = Number(sinceRaw);
          if (!Number.isInteger(parsed) || parsed < 0) {
            throw new AppError(400, 'Query param "since" must be a non-negative integer.', 'INVALID_SINCE');
          }
          since = parsed;
        }
        const balls = await matchService.getBallsSince(String(req.params.id), since);
        res.status(200).json({ balls });
      } catch (err) {
        next(err);
      }
    },

    getScorecard: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const cycleRaw = req.query.cycle;
        const cycleId =
          cycleRaw !== undefined && String(cycleRaw).trim() !== ''
            ? Number.parseInt(String(cycleRaw), 10)
            : undefined;
        const scorecard = await matchService.getScorecard(
          String(req.params.id),
          Number.isFinite(cycleId) ? cycleId : undefined,
        );
        res.status(200).json(scorecard);
      } catch (err) {
        next(err);
      }
    },

    getAnalytics: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const analytics = await matchService.getAnalytics(String(req.params.id));
        res.status(200).json(analytics);
      } catch (err) {
        next(err);
      }
    },

    simulate: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await pipeline.processNextDelivery(String(req.params.id));
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },
  };
}
