import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { MatchService } from '../services/matchService.js';
import { answerMatchQuestion } from '../ai/qa.js';

export const askSchema = z.object({
  question: z.string().trim().min(2, 'Question is too short').max(400, 'Question is too long'),
});

export function createAskController(matchService: MatchService) {
  return {
    ask: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const ctx = await matchService.buildGroundedContext(String(req.params.id));
        const result = await answerMatchQuestion(req.body.question, ctx);
        res.status(200).json({
          answer: result.answer,
          source: result.source,
          grounded: result.grounded,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}
