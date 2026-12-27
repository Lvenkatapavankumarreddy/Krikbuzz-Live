import type { Ball, Player } from '@prisma/client';
import type { BatterStats, BowlerStats } from '../models/types.js';
import {
  computeEconomy,
  computeStrikeRate,
  formatOvers,
} from '../simulator/cricketRules.js';

export type BallWithPlayers = Ball & {
  batter?: Pick<Player, 'id' | 'name'>;
  bowler?: Pick<Player, 'id' | 'name'>;
};

export interface CalculatedInningsStats {
  battingStats: BatterStats[];
  bowlingStats: BowlerStats[];
  totalFours: number;
  totalSixes: number;
  totalBoundaries: number;
  wides: number;
  noBalls: number;
  totalExtras: number;
  totalRuns: number;
  totalWickets: number;
  legalBalls: number;
  fallOfWickets: Array<{
    wicketNumber: number;
    score: string;
    overLabel: string;
    batterId: string;
    batterName: string;
  }>;
}

/**
 * Calculates full batting, bowling, extras, boundary, and fall-of-wickets stats
 * purely from persisted delivery records.
 */
export function calculateInningsStatsFromBalls(
  balls: BallWithPlayers[],
  options?: {
    strikerId?: string | null;
    nonStrikerId?: string | null;
    playerNames?: Map<string, string>;
  },
): CalculatedInningsStats {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const nameMap = options?.playerNames ?? new Map<string, string>();

  const getPlayerName = (id: string, fallback?: string): string => {
    if (fallback) return fallback;
    return nameMap.get(id) ?? 'Unknown Player';
  };

  const batterMap = new Map<
    string,
    {
      id: string;
      name: string;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      isOut: boolean;
      dismissal: string;
      order: number;
    }
  >();

  const bowlerMap = new Map<
    string,
    {
      id: string;
      name: string;
      legalBalls: number;
      runsConceded: number;
      wickets: number;
      wides: number;
      noBalls: number;
      order: number;
    }
  >();

  let batterOrder = 0;
  let bowlerOrder = 0;
  let totalFours = 0;
  let totalSixes = 0;
  let wides = 0;
  let noBalls = 0;
  let totalExtras = 0;
  let totalRuns = 0;
  let totalWickets = 0;
  let legalBalls = 0;

  const fallOfWickets: CalculatedInningsStats['fallOfWickets'] = [];

  for (const ball of sorted) {
    // Ensure batter row exists (and backfill real name if previously added as non-striker)
    let batter = batterMap.get(ball.batterId);
    if (!batter) {
      batterOrder += 1;
      batter = {
        id: ball.batterId,
        name: getPlayerName(ball.batterId, ball.batter?.name),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: 'not out',
        order: batterOrder,
      };
      batterMap.set(ball.batterId, batter);
    } else if (batter.name === 'Unknown Player' && ball.batter?.name) {
      batter.name = ball.batter.name;
    }

    // Ensure non-striker row exists if present
    if (ball.nonStrikerId && !batterMap.has(ball.nonStrikerId)) {
      batterOrder += 1;
      batterMap.set(ball.nonStrikerId, {
        id: ball.nonStrikerId,
        name: getPlayerName(ball.nonStrikerId),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        isOut: false,
        dismissal: 'not out',
        order: batterOrder,
      });
    }

    // Ensure bowler row exists
    let bowler = bowlerMap.get(ball.bowlerId);
    if (!bowler) {
      bowlerOrder += 1;
      bowler = {
        id: ball.bowlerId,
        name: getPlayerName(ball.bowlerId, ball.bowler?.name),
        legalBalls: 0,
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        order: bowlerOrder,
      };
      bowlerMap.set(ball.bowlerId, bowler);
    }

    // Team totals
    totalRuns += ball.totalRuns;
    totalExtras += ball.extras;
    if (ball.isLegal) {
      legalBalls += 1;
      bowler.legalBalls += 1;
    }

    // Extras breakdown
    if (ball.extraType === 'WIDE') {
      wides += ball.extras;
      bowler.wides += 1;
    } else if (ball.extraType === 'NO_BALL') {
      noBalls += ball.extras;
      bowler.noBalls += 1;
    }

    // Batter stats: wides do NOT count as balls faced by batter; no-balls DO count as ball faced
    if (ball.extraType !== 'WIDE') {
      batter.balls += 1;
    }
    batter.runs += ball.runs;
    if (ball.runs === 4) {
      batter.fours += 1;
      totalFours += 1;
    } else if (ball.runs === 6) {
      batter.sixes += 1;
      totalSixes += 1;
    }

    // Bowler runs conceded includes bat runs + wide/no-ball extras
    bowler.runsConceded += ball.totalRuns;

    // Wicket handling
    if (ball.wicket) {
      totalWickets += 1;
      batter.isOut = true;
      const dismissal = ball.dismissalType ?? 'out';
      if (dismissal === 'run out') {
        batter.dismissal = 'run out';
      } else {
        bowler.wickets += 1;
        batter.dismissal = `${dismissal} b ${bowler.name}`;
      }
      fallOfWickets.push({
        wicketNumber: totalWickets,
        score: `${totalRuns}/${totalWickets}`,
        overLabel: `${Math.max(0, ball.over - 1)}.${ball.ball}`,
        batterId: batter.id,
        batterName: batter.name,
      });
    }
  }

  // Ensure current striker/non-striker appear even before facing their first ball
  if (options?.strikerId && !batterMap.has(options.strikerId)) {
    batterOrder += 1;
    batterMap.set(options.strikerId, {
      id: options.strikerId,
      name: getPlayerName(options.strikerId),
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissal: 'not out',
      order: batterOrder,
    });
  }
  if (options?.nonStrikerId && !batterMap.has(options.nonStrikerId)) {
    batterOrder += 1;
    batterMap.set(options.nonStrikerId, {
      id: options.nonStrikerId,
      name: getPlayerName(options.nonStrikerId),
      runs: 0,
      balls: 0,
      fours: 0,
      sixes: 0,
      isOut: false,
      dismissal: 'not out',
      order: batterOrder,
    });
  }

  const battingStats: BatterStats[] = [...batterMap.values()]
    .sort((a, b) => a.order - b.order)
    .map((b) => ({
      id: b.id,
      name: b.name,
      runs: b.runs,
      balls: b.balls,
      fours: b.fours,
      sixes: b.sixes,
      strikeRate: computeStrikeRate(b.runs, b.balls),
      isOut: b.isOut,
      dismissal: b.dismissal,
      onStrike: options?.strikerId ? b.id === options.strikerId : false,
    }));

  const bowlingStats: BowlerStats[] = [...bowlerMap.values()]
    .sort((a, b) => a.order - b.order)
    .map((b) => ({
      id: b.id,
      name: b.name,
      legalBalls: b.legalBalls,
      overs: formatOvers(b.legalBalls),
      runsConceded: b.runsConceded,
      wickets: b.wickets,
      wides: b.wides,
      noBalls: b.noBalls,
      economy: computeEconomy(b.runsConceded, b.legalBalls),
    }));

  return {
    battingStats,
    bowlingStats,
    totalFours,
    totalSixes,
    totalBoundaries: totalFours + totalSixes,
    wides,
    noBalls,
    totalExtras,
    totalRuns,
    totalWickets,
    legalBalls,
    fallOfWickets,
  };
}
