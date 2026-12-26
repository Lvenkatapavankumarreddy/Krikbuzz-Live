import type { Request, Response, NextFunction } from 'express';
import type { LeaderboardService } from '../services/leaderboardService.js';

export function createLeaderboardController(leaderboardService: LeaderboardService) {
  return {
    getLeaderboard: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const leaderboard = await leaderboardService.getLeaderboard(String(req.params.id));
        res.status(200).json({ leaderboard });
      } catch (err) {
        next(err);
      }
    },
  };
}
