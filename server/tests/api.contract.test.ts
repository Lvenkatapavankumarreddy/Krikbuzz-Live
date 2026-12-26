import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createMockPrisma } from './helpers/mockDb.js';
import { createAppBundle, type AppBundle } from '../src/app.js';

describe('Required REST API Contract & Roles', () => {
  let bundle: AppBundle;

  beforeEach(async () => {
    const db = await createMockPrisma();
    bundle = createAppBundle(db, { enableCommentaryQueue: false });
  });

  it('GET /api/health returns exact { status: "ok" }', async () => {
    const res = await request(bundle.app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('handles signup, prevents role escalation, login, and invalid login', async () => {
    // Attempt to escalate role to admin via signup
    const signup = await request(bundle.app).post('/api/auth/signup').send({
      name: 'Cricket Fan',
      email: 'fan@example.com',
      password: 'examplePassword',
      role: 'admin',
    });

    expect(signup.status).toBe(201);
    expect(signup.body.token).toBeTruthy();
    expect(signup.body.user).toMatchObject({
      name: 'Cricket Fan',
      email: 'fan@example.com',
      role: 'fan', // Role escalation MUST be blocked
    });
    expect(signup.body.user.passwordHash).toBeUndefined();

    // Duplicate email rejected
    const dup = await request(bundle.app).post('/api/auth/signup').send({
      name: 'Duplicate',
      email: 'fan@example.com',
      password: 'examplePassword',
    });
    expect(dup.status).toBe(409);

    // Valid login
    const login = await request(bundle.app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'examplePassword',
    });
    expect(login.status).toBe(200);
    expect(login.body.token).toBeTruthy();
    expect(login.body.user.passwordHash).toBeUndefined();

    // Invalid login
    const bad = await request(bundle.app).post('/api/auth/login').send({
      email: 'fan@example.com',
      password: 'wrongPassword',
    });
    expect(bad.status).toBe(401);
  });

  it('GET /api/matches includes demo match and GET /api/matches/demo/balls?since= replays in ascending order', async () => {
    const matchesRes = await request(bundle.app).get('/api/matches');
    expect(matchesRes.status).toBe(200);
    expect(matchesRes.body.matches.some((m: any) => m.id === 'demo')).toBe(true);

    // Generate 5 deliveries
    for (let i = 0; i < 5; i += 1) {
      await bundle.pipeline.processNextDelivery('demo');
    }

    const replay = await request(bundle.app).get('/api/matches/demo/balls?since=2');
    expect(replay.status).toBe(200);
    expect(replay.body.balls.map((b: any) => b.seq)).toEqual([3, 4, 5]);
  });

  it('enforces admin-only access on POST /api/matches/demo/simulate', async () => {
    // Unauthenticated -> 401
    const unauth = await request(bundle.app).post('/api/matches/demo/simulate');
    expect(unauth.status).toBe(401);

    // Fan -> 403
    const fanSignup = await request(bundle.app).post('/api/auth/signup').send({
      name: 'Ordinary Fan',
      email: 'ordinary@example.com',
      password: 'password123',
    });
    const fanSim = await request(bundle.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanSignup.body.token}`);
    expect(fanSim.status).toBe(403);

    // Admin -> 201
    const adminLogin = await request(bundle.app).post('/api/auth/login').send({
      email: 'admin@krikbuzz.live',
      password: 'AdminTestPass123!',
    });
    const adminSim = await request(bundle.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminSim.status).toBe(201);
    expect(adminSim.body.delivery.seq).toBe(1);
  });
});
