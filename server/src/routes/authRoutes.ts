import { Router } from 'express';
import { createAuthController, loginSchema, signupSchema } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import type { AuthService } from '../services/authService.js';

export function createAuthRoutes(authService: AuthService): Router {
  const router = Router();
  const ctrl = createAuthController(authService);

  router.post('/signup', validateBody(signupSchema), ctrl.signup);
  router.post('/login', validateBody(loginSchema), ctrl.login);
  router.get('/me', requireAuth, ctrl.me);

  return router;
}
