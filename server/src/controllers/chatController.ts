import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { ChatService } from '../services/chatService.js';

export const chatMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(300, 'Message cannot exceed 300 characters'),
});

export function createChatController(chatService: ChatService) {
  return {
    getMessages: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const limitRaw = Number.parseInt(String(req.query.limit ?? '50'), 10);
        const limit = Number.isFinite(limitRaw) ? limitRaw : 50;
        const messages = await chatService.getMessages(String(req.params.id), limit);
        res.status(200).json({ messages });
      } catch (err) {
        next(err);
      }
    },

    postMessage: async (req: Request, res: Response, next: NextFunction) => {
      try {
        const message = await chatService.postMessage({
          userId: req.user!.sub,
          userName: req.user!.name,
          matchId: String(req.params.id),
          text: req.body.text,
        });
        res.status(201).json({ message });
      } catch (err) {
        next(err);
      }
    },
  };
}
