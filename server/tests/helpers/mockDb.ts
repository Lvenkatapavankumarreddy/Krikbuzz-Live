import type { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { DEFAULT_DEMO_MATCH, INDIA_SQUAD, AUSTRALIA_SQUAD } from '../../src/simulator/teams.js';

type Row = Record<string, any>;

function matchesWhere(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    // Handle composite unique keys used by Prisma
    if (
      key === 'name_team' ||
      key === 'matchId_cycleId_inningsNumber' ||
      key === 'userId_matchId_cycleId_innings_over' ||
      key === 'userId_matchId'
    ) {
      if (!matchesWhere(row, cond)) return false;
      continue;
    }
    const val = row[key];
    if (cond !== null && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('gt' in cond && !(val > cond.gt)) return false;
      if ('gte' in cond && !(val >= cond.gte)) return false;
      if ('lt' in cond && !(val < cond.lt)) return false;
      if ('lte' in cond && !(val <= cond.lte)) return false;
      if ('in' in cond && !cond.in.includes(val)) return false;
      if ('equals' in cond && val !== cond.equals) return false;
      continue;
    }
    if (val !== cond) return false;
  }
  return true;
}

function applySelect(row: Row, select?: Row): Row {
  if (!select) return { ...row };
  const out: Row = {};
  for (const [k, v] of Object.entries(select)) {
    if (v) out[k] = row[k];
  }
  return out;
}

function applyOrderBy(rows: Row[], orderBy: Row | Row[] | undefined): Row[] {
  if (!orderBy) return rows;
  const list = Array.isArray(orderBy) ? orderBy : [orderBy];
  return [...rows].sort((a, b) => {
    for (const rule of list) {
      const [field, dir] = Object.entries(rule)[0]!;
      const av = a[field];
      const bv = b[field];
      if (av === bv) continue;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp =
        av instanceof Date && bv instanceof Date
          ? av.getTime() - bv.getTime()
          : typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv));
      return dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

function applyUpdateData(row: Row, data: Row): Row {
  const next = { ...row };
  for (const [k, v] of Object.entries(data)) {
    if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) {
      if ('increment' in v) {
        next[k] = (next[k] ?? 0) + v.increment;
        continue;
      }
      if ('decrement' in v) {
        next[k] = (next[k] ?? 0) - v.decrement;
        continue;
      }
    }
    next[k] = v;
  }
  next.updatedAt = new Date();
  return next;
}

/**
 * In-memory PrismaClient-compatible double strictly for automated Vitest runs
 * when a live PostgreSQL instance is not provisioned in the test environment.
 */
export async function createMockPrisma(): Promise<PrismaClient> {
  const tables: Record<string, Row[]> = {
    users: [],
    matches: [],
    players: [],
    innings: [],
    balls: [],
    predictions: [],
    chatMessages: [],
    moderationLogs: [],
    leaderboards: [],
    aiJobs: [],
    inningsSummaries: [],
  };

  // Seed default players
  for (const p of [...INDIA_SQUAD, ...AUSTRALIA_SQUAD]) {
    tables.players.push({
      id: randomUUID(),
      ...p,
    });
  }

  // Seed demo match
  tables.matches.push({
    ...DEFAULT_DEMO_MATCH,
    status: 'LIVE',
    currentInnings: 1,
    currentCycle: 1,
    latestSeq: 0,
    winner: null,
    resultText: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  // Seed initial innings 1
  const indPlayers = tables.players
    .filter((p) => p.team === DEFAULT_DEMO_MATCH.team1)
    .sort((a, b) => a.battingOrder - b.battingOrder);
  const ausBowlers = tables.players
    .filter(
      (p) =>
        p.team === DEFAULT_DEMO_MATCH.team2 &&
        (p.role === 'BOWLER' || p.role === 'ALL_ROUNDER'),
    )
    .sort((a, b) => a.battingOrder - b.battingOrder);

  tables.innings.push({
    id: randomUUID(),
    matchId: 'demo',
    cycleId: 1,
    inningsNumber: 1,
    battingTeam: DEFAULT_DEMO_MATCH.team1,
    bowlingTeam: DEFAULT_DEMO_MATCH.team2,
    runs: 0,
    wickets: 0,
    legalBalls: 0,
    extras: 0,
    wides: 0,
    noBalls: 0,
    target: null,
    status: 'IN_PROGRESS',
    strikerId: indPlayers[0]?.id ?? null,
    nonStrikerId: indPlayers[1]?.id ?? null,
    currentBowlerId: ausBowlers[0]?.id ?? null,
    nextBatterIndex: 2,
    lastOverBowlerId: null,
    startedAt: new Date(),
    completedAt: null,
  });

  // Seed admin user
  const adminHash = await bcrypt.hash('AdminTestPass123!', 4);
  tables.users.push({
    id: 'admin-user-id',
    name: 'Test Admin',
    email: 'admin@krikbuzz.live',
    passwordHash: adminHash,
    role: 'admin',
    createdAt: new Date(),
  });

  function enrichRow(tableName: string, row: Row, include?: Row): Row {
    const out = { ...row };
    if (!include) return out;
    if (tableName === 'balls') {
      if (include.batter) {
        const b = tables.players.find((p) => p.id === row.batterId);
        out.batter = b ? applySelect(b, include.batter.select) : undefined;
      }
      if (include.bowler) {
        const b = tables.players.find((p) => p.id === row.bowlerId);
        out.bowler = b ? applySelect(b, include.bowler.select) : undefined;
      }
      if (include.innings) {
        const i = tables.innings.find((inn) => inn.id === row.inningsId);
        out.innings = i ? applySelect(i, include.innings.select) : undefined;
      }
    }
    if (tableName === 'leaderboards' || tableName === 'chatMessages' || tableName === 'moderationLogs') {
      if (include.user) {
        const u = tables.users.find((usr) => usr.id === row.userId);
        out.user = u ? applySelect(u, include.user.select) : undefined;
      }
    }
    return out;
  }

  function makeModel(tableName: string) {
    return {
      async findUnique(args: { where: Row; select?: Row; include?: Row }) {
        const found = tables[tableName].find((r) => matchesWhere(r, args.where));
        if (!found) return null;
        return args.select ? applySelect(found, args.select) : enrichRow(tableName, found, args.include);
      },
      async findFirst(args: { where?: Row; select?: Row; include?: Row; orderBy?: Row | Row[] }) {
        const list = applyOrderBy(
          tables[tableName].filter((r) => matchesWhere(r, args.where)),
          args.orderBy,
        );
        const found = list[0];
        if (!found) return null;
        return args.select ? applySelect(found, args.select) : enrichRow(tableName, found, args.include);
      },
      async findMany(args: { where?: Row; select?: Row; include?: Row; orderBy?: Row | Row[]; take?: number } = {}) {
        let list = tables[tableName].filter((r) => matchesWhere(r, args.where));
        list = applyOrderBy(list, args.orderBy);
        if (args.take !== undefined) list = list.slice(0, args.take);
        return list.map((r) =>
          args.select ? applySelect(r, args.select) : enrichRow(tableName, r, args.include),
        );
      },
      async count(args: { where?: Row } = {}) {
        return tables[tableName].filter((r) => matchesWhere(r, args.where)).length;
      },
      async create(args: { data: Row; select?: Row; include?: Row }) {
        const row: Row = {
          id: args.data.id ?? randomUUID(),
          createdAt: new Date(),
          updatedAt: new Date(),
          ...args.data,
        };
        tables[tableName].push(row);
        return args.select ? applySelect(row, args.select) : enrichRow(tableName, row, args.include);
      },
      async update(args: { where: Row; data: Row; select?: Row; include?: Row }) {
        const idx = tables[tableName].findIndex((r) => matchesWhere(r, args.where));
        if (idx === -1) {
          const err = new Error('Record not found') as Error & { code: string };
          err.code = 'P2025';
          throw err;
        }
        const updated = applyUpdateData(tables[tableName][idx], args.data);
        tables[tableName][idx] = updated;
        return args.select ? applySelect(updated, args.select) : enrichRow(tableName, updated, args.include);
      },
      async updateMany(args: { where: Row; data: Row }) {
        let count = 0;
        for (let i = 0; i < tables[tableName].length; i += 1) {
          if (matchesWhere(tables[tableName][i], args.where)) {
            tables[tableName][i] = applyUpdateData(tables[tableName][i], args.data);
            count += 1;
          }
        }
        return { count };
      },
      async upsert(args: { where: Row; create: Row; update: Row }) {
        const idx = tables[tableName].findIndex((r) => matchesWhere(r, args.where));
        if (idx === -1) {
          const row: Row = {
            id: args.create.id ?? randomUUID(),
            createdAt: new Date(),
            updatedAt: new Date(),
            ...args.create,
          };
          tables[tableName].push(row);
          return { ...row };
        }
        const updated = applyUpdateData(tables[tableName][idx], args.update);
        tables[tableName][idx] = updated;
        return { ...updated };
      },
    };
  }

  const client: any = {
    user: makeModel('users'),
    match: makeModel('matches'),
    player: makeModel('players'),
    innings: makeModel('innings'),
    ball: makeModel('balls'),
    prediction: makeModel('predictions'),
    chatMessage: makeModel('chatMessages'),
    moderationLog: makeModel('moderationLogs'),
    leaderboard: makeModel('leaderboards'),
    aIJob: makeModel('aiJobs'),
    inningsSummary: makeModel('inningsSummaries'),
    async $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
      return fn(client);
    },
    async $connect() {},
    async $disconnect() {},
  };

  return client as PrismaClient;
}
