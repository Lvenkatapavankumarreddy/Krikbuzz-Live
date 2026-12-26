import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createMockPrisma } from './helpers/mockDb.js';
import { createAppBundle, type AppBundle } from '../src/app.js';
import { setGeminiClient, resetGeminiClient } from '../src/ai/geminiClient.js';
import { chatRateLimiter } from '../src/middleware/rateLimit.js';

describe('Fan Chat Rate Limiting & AI Moderation', () => {
  let bundle: AppBundle;
  let token: string;

  beforeEach(async () => {
    chatRateLimiter.reset();
    const db = await createMockPrisma();
    bundle = createAppBundle(db, { enableCommentaryQueue: false });
    const signup = await request(bundle.app).post('/api/auth/signup').send({
      name: 'Chat Fan',
      email: 'chat@example.com',
      password: 'password123',
    });
    token = signup.body.token;
  });

  afterEach(() => {
    resetGeminiClient();
    chatRateLimiter.reset();
  });

  it('allows clean messages and rejects abusive messages with HTTP 422 without storing them', async () => {
    setGeminiClient({
      isConfigured: () => true,
      generateText: async ({ prompt }) => {
        if (prompt.toLowerCase().includes('hate')) {
          return JSON.stringify({ allowed: false, reason: 'Hate speech is not allowed' });
        }
        return JSON.stringify({ allowed: true, reason: '' });
      },
    });

    const ok = await request(bundle.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Great shot! Go India!' });
    expect(ok.status).toBe(201);
    expect(ok.body.message.text).toBe('Great shot! Go India!');

    const blocked = await request(bundle.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Some hate speech message' });
    expect(blocked.status).toBe(422);

    const history = await request(bundle.app).get('/api/matches/demo/chat');
    expect(history.body.messages).toHaveLength(1);
    expect(history.body.messages[0].text).toBe('Great shot! Go India!');
  });

  it('enforces max 5 messages per user per 10 seconds with HTTP 429', async () => {
    setGeminiClient({
      isConfigured: () => true,
      generateText: async () => JSON.stringify({ allowed: true, reason: '' }),
    });

    for (let i = 1; i <= 5; i += 1) {
      const res = await request(bundle.app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ text: `Cheer #${i}` });
      expect(res.status).toBe(201);
    }

    const sixth = await request(bundle.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Cheer #6 too fast' });
    expect(sixth.status).toBe(429);
  });

  it('returns HTTP 503 and refuses to publish unchecked messages when moderation is unavailable', async () => {
    setGeminiClient({
      isConfigured: () => false,
      generateText: async () => {
        throw new Error('Unavailable');
      },
    });

    const res = await request(bundle.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${token}`)
      .send({ text: 'Hello everyone!' });
    expect(res.status).toBe(503);

    const history = await request(bundle.app).get('/api/matches/demo/chat');
    expect(history.body.messages).toHaveLength(0);
  });
});
