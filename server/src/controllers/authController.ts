import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { AuthService } from '../services/authService.js';

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').max(150),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

export function createAuthController(authService: AuthService) {
  return {
    signup: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await authService.signup(req.body);
        res.status(201).json(result);
      } catch (err) {
        next(err);
      }
    },

    login: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const result = await authService.login(req.body);
        res.status(200).json(result);
      } catch (err) {
        next(err);
      }
    },

    me: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const user = await authService.getMe(req.user!.sub);
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
