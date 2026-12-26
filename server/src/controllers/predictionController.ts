import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { PredictionService } from '../services/predictionService.js';

export const predictionSchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

export function createPredictionController(predictionService: PredictionService) {
  return {
    createPrediction: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const prediction = await predictionService.submitPrediction({
          userId: req.user!.sub,
          matchId: String(req.params.id),
          innings: req.body.innings,
          over: req.body.over,
          bucket: req.body.bucket,
        });
        res.status(201).json({ prediction });
      } catch (err) {
        next(err);
      }
    },

    getMyPredictions: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const predictions = await predictionService.getUserPredictions(
          req.user!.sub,
          String(req.params.id),
        );
        res.status(200).json({ predictions });
      } catch (err) {
        next(err);
      }
    },
  };
}
