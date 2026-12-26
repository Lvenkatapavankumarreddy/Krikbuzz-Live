import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { INDIA_SQUAD, AUSTRALIA_SQUAD, DEFAULT_DEMO_MATCH } from '../src/simulator/teams.js';

const prisma = new PrismaClient();

async function seed() {
  console.log('Seeding Krikbuzz Live database...');

  // 1. Seed players
  const allPlayers = [...INDIA_SQUAD, ...AUSTRALIA_SQUAD];
  const playersByTeam = new Map<string, Array<{ id: string; name: string; role: string; battingOrder: number }>>();

  for (const p of allPlayers) {
    const saved = await prisma.player.upsert({
      where: {
        name_team: { name: p.name, team: p.team },
      },
      update: {
        teamCode: p.teamCode,
        role: p.role,
        battingOrder: p.battingOrder,
      },
      create: {
        name: p.name,
        team: p.team,
        teamCode: p.teamCode,
        role: p.role,
        battingOrder: p.battingOrder,
      },
    });
    const list = playersByTeam.get(p.team) ?? [];
    list.push({ id: saved.id, name: saved.name, role: saved.role, battingOrder: saved.battingOrder });
    playersByTeam.set(p.team, list);
  }

  for (const list of playersByTeam.values()) {
    list.sort((a, b) => a.battingOrder - b.battingOrder);
  }

  // 2. Seed admin user from env (never hardcode real production credentials)
  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@krikbuzz.live').toLowerCase().trim();
  const adminName = process.env.ADMIN_NAME || 'Krikbuzz Admin';
  const adminPassword = process.env.ADMIN_PASSWORD || 'ChangeMeAdmin123!';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      name: adminName,
      email: adminEmail,
      passwordHash: adminHash,
      role: 'admin',
    },
  });

  // 3. Seed demo match with exact ID "demo"
  const demoMatch = await prisma.match.upsert({
    where: { id: DEFAULT_DEMO_MATCH.id },
    update: {},
    create: {
      id: DEFAULT_DEMO_MATCH.id,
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

  // 4. Ensure initial innings 1 exists for current cycle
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
    const indPlayers = playersByTeam.get(DEFAULT_DEMO_MATCH.team1) ?? [];
    const ausPlayers = playersByTeam.get(DEFAULT_DEMO_MATCH.team2) ?? [];
    const ausBowlers = ausPlayers.filter((p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER');

    await prisma.innings.create({
      data: {
        matchId: demoMatch.id,
        cycleId: demoMatch.currentCycle,
        inningsNumber: 1,
        battingTeam: DEFAULT_DEMO_MATCH.team1,
        bowlingTeam: DEFAULT_DEMO_MATCH.team2,
        strikerId: indPlayers[0]?.id ?? null,
        nonStrikerId: indPlayers[1]?.id ?? null,
        currentBowlerId: (ausBowlers[0] ?? ausPlayers[ausPlayers.length - 1])?.id ?? null,
        nextBatterIndex: 2,
        status: 'IN_PROGRESS',
      },
    });
  }

  console.log(`Seed complete: match="${demoMatch.id}", players=${allPlayers.length}, admin=${adminEmail}`);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
