import { Router } from 'express';
import { createAdminController } from '../controllers/adminController.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import type { AdminService } from '../services/adminService.js';
import type { AlwaysLiveSimulator } from '../simulator/simulatorWorker.js';

export function createAdminRoutes(
  adminService: AdminService,
  simulator: AlwaysLiveSimulator,
): Router {
  const router = Router();
  const ctrl = createAdminController(adminService, simulator);

  router.use(requireAuth, requireRole('admin'));

  router.get('/overview', ctrl.getOverview);
  router.post('/simulator/pause', ctrl.pauseSimulator);
  router.post('/simulator/start', ctrl.startSimulator);

  return router;
}
