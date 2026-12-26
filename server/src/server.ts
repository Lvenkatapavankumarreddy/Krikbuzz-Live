import http from 'node:http';
import bcrypt from 'bcryptjs';
import { env, validateProdEnv } from './config/env.js';
import { prisma, disconnectDatabase } from './config/database.js';
import { logger } from './config/logger.js';
import { createAppBundle } from './app.js';
import { DEFAULT_DEMO_MATCH, INDIA_SQUAD, AUSTRALIA_SQUAD } from './simulator/teams.js';

async function ensureBootstrapData(): Promise<void> {
  // Ensure players exist (fast check to avoid 22 sequential upserts on every restart)
  const existingPlayerCount = await prisma.player.count();
  if (existingPlayerCount < INDIA_SQUAD.length + AUSTRALIA_SQUAD.length) {
    for (const p of [...INDIA_SQUAD, ...AUSTRALIA_SQUAD]) {
      await prisma.player.upsert({
        where: { name_team: { name: p.name, team: p.team } },
        update: {},
        create: {
          name: p.name,
          team: p.team,
          teamCode: p.teamCode,
          role: p.role,
          battingOrder: p.battingOrder,
        },
      });
    }
  }

  // Ensure admin user exists from env configuration
  const adminHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  await prisma.user.upsert({
    where: { email: env.ADMIN_EMAIL },
    update: {},
    create: {
      name: env.ADMIN_NAME,
      email: env.ADMIN_EMAIL,
      passwordHash: adminHash,
      role: 'admin',
    },
  });

  // Ensure always-live demo match exists with exact ID "demo"
  const demoMatch = await prisma.match.upsert({
    where: { id: env.DEMO_MATCH_ID },
    update: {},
    create: {
      id: env.DEMO_MATCH_ID,
      team1: DEFAULT_DEMO_MATCH.team1,
      team2: DEFAULT_DEMO_MATCH.team2,
      team1Code: DEFAULT_DEMO_MATCH.team1Code,
      team2Code: DEFAULT_DEMO_MATCH.team2Code,
      format: DEFAULT_DEMO_MATCH.format,
      maxOvers: DEFAULT_DEMO_MATCH.maxOvers,
      venue: DEFAULT_DEMO_MATCH.venue,
      status: 'LIVE',
      currentInnings: 1,
      currentCycle: 1,
      latestSeq: 0,
    },
  });

  const existingInnings = await prisma.innings.findUnique({
    where: {
      matchId_cycleId_inningsNumber: {
        matchId: demoMatch.id,
        cycleId: demoMatch.currentCycle,
        inningsNumber: demoMatch.currentInnings,
      },
    },
  });

  if (!existingInnings) {
    const batTeam = demoMatch.currentInnings === 1 ? demoMatch.team1 : demoMatch.team2;
    const bowlTeam = demoMatch.currentInnings === 1 ? demoMatch.team2 : demoMatch.team1;
    const batPlayers = await prisma.player.findMany({
      where: { team: batTeam },
      orderBy: { battingOrder: 'asc' },
    });
    const bowlPlayers = await prisma.player.findMany({
      where: { team: bowlTeam, role: { in: ['BOWLER', 'ALL_ROUNDER'] } },
      orderBy: { battingOrder: 'asc' },
    });

    await prisma.innings.create({
      data: {
        matchId: demoMatch.id,
        cycleId: demoMatch.currentCycle,
        inningsNumber: demoMatch.currentInnings,
        battingTeam: batTeam,
        bowlingTeam: bowlTeam,
        strikerId: batPlayers[0]?.id ?? null,
        nonStrikerId: batPlayers[1]?.id ?? null,
        currentBowlerId: bowlPlayers[0]?.id ?? null,
        nextBatterIndex: 2,
        status: 'IN_PROGRESS',
      },
    });
  }

  logger.info('Bootstrap check complete', {
    matchId: demoMatch.id,
    cycle: demoMatch.currentCycle,
    innings: demoMatch.currentInnings,
    latestSeq: demoMatch.latestSeq,
  });
}

async function startServer(): Promise<void> {
  validateProdEnv();

  await prisma.$connect();
  logger.info('Connected to PostgreSQL');

  await ensureBootstrapData();

  const bundle = createAppBundle(prisma);
  const server = http.createServer(bundle.app);

  // Attach native WebSocket server at /ws (+ optional Redis Pub/Sub)
  await bundle.wsHub.attach(server, Boolean(env.REDIS_URL));

  server.listen(env.PORT, () => {
    logger.info(`Krikbuzz Live server listening on port ${env.PORT}`, {
      env: env.NODE_ENV,
      wsPath: '/ws',
      demoMatchId: env.DEMO_MATCH_ID,
      simulatorIntervalMs: env.SIMULATOR_INTERVAL_MS,
      geminiConfigured: Boolean(env.GEMINI_API_KEY),
      redisEnabled: Boolean(env.REDIS_URL),
    });

    // Always-live simulator starts automatically with backend (even with 0 connected users)
    if (env.SIMULATOR_AUTO_START) {
      bundle.simulator.start();
    }
  });

  const shutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    bundle.simulator.stop();
    await bundle.wsHub.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

startServer().catch((err) => {
  logger.error('Failed to start server', {
    message: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});
