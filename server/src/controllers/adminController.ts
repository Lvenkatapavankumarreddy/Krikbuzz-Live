import type { Request, Response, NextFunction } from 'express';
import type { AdminService } from '../services/adminService.js';
import type { AlwaysLiveSimulator } from '../simulator/simulatorWorker.js';

export function createAdminController(
  adminService: AdminService,
  simulator: AlwaysLiveSimulator,
) {
  return {
    getOverview: async (_req: Request, res: Response, next: NextFunction) => {
      try {
        const overview = await adminService.getOverview();
        res.status(200).json(overview);
      } catch (err) {
        next(err);
      }
    },

    pauseSimulator: (_req: Request, res: Response) => {
      simulator.pause();
      res.status(200).json({ simulator: simulator.getStatus() });
    },

    startSimulator: (_req: Request, res: Response) => {
      simulator.resume();
      res.status(200).json({ simulator: simulator.getStatus() });
    },
  };
}
