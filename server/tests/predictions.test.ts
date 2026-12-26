import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createMockPrisma } from './helpers/mockDb.js';
import { createAppBundle, type AppBundle } from '../src/app.js';
import { makeOutcome } from '../src/simulator/cricketRules.js';

describe('Predictions & Leaderboard Engine', () => {
  let bundle: AppBundle;
  let fan1Token: string;
  let fan2Token: string;
  let fan3Token: string;

  beforeEach(async () => {
    const db = await createMockPrisma();
    bundle = createAppBundle(db, { enableCommentaryQueue: false });

    const u1 = await request(bundle.app).post('/api/auth/signup').send({ name: 'Fan Exact', email: 'f1@test.com', password: 'password123' });
    const u2 = await request(bundle.app).post('/api/auth/signup').send({ name: 'Fan Adj', email: 'f2@test.com', password: 'password123' });
    const u3 = await request(bundle.app).post('/api/auth/signup').send({ name: 'Fan Miss', email: 'f3@test.com', password: 'password123' });
    fan1Token = u1.body.token;
    fan2Token = u2.body.token;
    fan3Token = u3.body.token;
  });

  it('prevents duplicates, locks immediately when over starts (even on wide), scores exact/adjacent/miss, and updates leaderboard', async () => {
    // Submit valid predictions for innings 1, over 1
    const p1 = await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(p1.status).toBe(201);

    // Duplicate rejected with 409
    const dup = await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(dup.status).toBe(409);

    const p2 = await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });
    expect(p2.status).toBe(201);

    const p3 = await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan3Token}`)
      .send({ innings: 1, over: 1, bucket: '11+' });
    expect(p3.status).toBe(201);

    // Wide ball starts over 1 -> over 1 MUST lock immediately!
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(0, 1, 'WIDE', false, false, null));

    const lateFan = await request(bundle.app).post('/api/auth/signup').send({ name: 'Late', email: 'late@test.com', password: 'password123' });
    const latePred = await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${lateFan.body.token}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    expect(latePred.status).toBe(409);

    // Complete over 1: 1 wide + 6 legal balls scoring 1,2,0,4,0,0 -> total 8 runs (bucket "6-10")
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(1, 0, null, true, false, null));
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(2, 0, null, true, false, null));
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(0, 0, null, true, false, null));
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(4, 0, null, true, false, null));
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(0, 0, null, true, false, null));
    await bundle.pipeline.processNextDelivery('demo', makeOutcome(0, 0, null, true, false, null));

    // Check leaderboard: Fan Exact (10 pts), Fan Adj (3 pts), Fan Miss (0 pts -> wait 11+ is adjacent to 6-10 so 3 pts!)
    const lbRes = await request(bundle.app).get('/api/matches/demo/leaderboard');
    expect(lbRes.status).toBe(200);
    const lb = lbRes.body.leaderboard;
    expect(lb[0].name).toBe('Fan Exact');
    expect(lb[0].points).toBe(10);
    expect(lb[0].correctPredictions).toBe(1);
    expect(lb[1].points).toBe(3);
    expect(lb[2].points).toBe(3);
  });

  it('gives 0 points for non-adjacent buckets (0-5 vs 11+)', async () => {
    await request(bundle.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan1Token}`)
      .send({ innings: 1, over: 1, bucket: '0-5' });

    // Score 12 runs in over 1 -> bucket 11+ (distance 2 from 0-5 -> 0 pts)
    for (let i = 0; i < 6; i += 1) {
      await bundle.pipeline.processNextDelivery('demo', makeOutcome(2, 0, null, true, false, null));
    }

    const lb = (await request(bundle.app).get('/api/matches/demo/leaderboard')).body.leaderboard;
    expect(lb[0].points).toBe(0);
    expect(lb[0].correctPredictions).toBe(0);
    expect(lb[0].totalPredictions).toBe(1);
  });
});
