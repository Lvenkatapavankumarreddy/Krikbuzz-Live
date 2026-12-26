export type ExtraType = 'WIDE' | 'NO_BALL' | null;

export interface DeliveryOutcome {
  runs: number; // runs off bat
  extras: number; // extra runs (wide/no-ball penalty)
  extraType: ExtraType;
  isLegal: boolean;
  totalRuns: number;
  wicket: boolean;
  dismissalType: string | null;
}

const DISMISSAL_TYPES = ['caught', 'bowled', 'lbw', 'run out', 'stumped'];

/**
 * Generates a realistic weighted T20 delivery outcome.
 * Accepts an injectable rng() for deterministic testing.
 */
export function generateWeightedDelivery(rng: () => number = Math.random): DeliveryOutcome {
  const roll = rng();

  // Weighted probabilities tuned for realistic T20 scoring (~8.0-8.6 RPO)
  if (roll < 0.30) {
    return makeOutcome(0, 0, null, true, false, null);
  }
  if (roll < 0.58) {
    return makeOutcome(1, 0, null, true, false, null);
  }
  if (roll < 0.69) {
    return makeOutcome(2, 0, null, true, false, null);
  }
  if (roll < 0.71) {
    return makeOutcome(3, 0, null, true, false, null);
  }
  if (roll < 0.83) {
    return makeOutcome(4, 0, null, true, false, null);
  }
  if (roll < 0.90) {
    return makeOutcome(6, 0, null, true, false, null);
  }
  if (roll < 0.95) {
    const dismissal = DISMISSAL_TYPES[Math.floor(rng() * DISMISSAL_TYPES.length)] ?? 'caught';
    return makeOutcome(0, 0, null, true, true, dismissal);
  }
  if (roll < 0.98) {
    // Wide ball: 1 extra, not a legal delivery
    return makeOutcome(0, 1, 'WIDE', false, false, null);
  }
  // No-ball: 1 extra, not a legal delivery, occasional runs off bat
  const nbBatRoll = rng();
  const batRuns = nbBatRoll < 0.55 ? 0 : nbBatRoll < 0.82 ? 1 : nbBatRoll < 0.94 ? 4 : 6;
  return makeOutcome(batRuns, 1, 'NO_BALL', false, false, null);
}

export function makeOutcome(
  runs: number,
  extras: number,
  extraType: ExtraType,
  isLegal: boolean,
  wicket: boolean,
  dismissalType: string | null,
): DeliveryOutcome {
  return {
    runs,
    extras,
    extraType,
    isLegal,
    totalRuns: runs + extras,
    wicket,
    dismissalType,
  };
}

export function formatOvers(legalBalls: number): string {
  const completedOvers = Math.floor(legalBalls / 6);
  const rem = legalBalls % 6;
  return `${completedOvers}.${rem}`;
}

export function computeRunRate(runs: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runs * 6) / legalBalls).toFixed(2));
}

export function computeStrikeRate(runs: number, ballsFaced: number): number {
  if (ballsFaced <= 0) return 0;
  return Number(((runs / ballsFaced) * 100).toFixed(2));
}

export function computeEconomy(runsConceded: number, legalBalls: number): number {
  if (legalBalls <= 0) return 0;
  return Number(((runsConceded * 6) / legalBalls).toFixed(2));
}

export function formatEventLabel(outcome: {
  runs: number;
  extras: number;
  extraType: ExtraType;
  wicket: boolean;
}): string {
  if (outcome.wicket) return 'W';
  if (outcome.extraType === 'WIDE') return outcome.runs > 0 ? `${outcome.runs + outcome.extras}wd` : 'WD';
  if (outcome.extraType === 'NO_BALL') return outcome.runs > 0 ? `${outcome.runs}nb` : 'NB';
  return String(outcome.runs);
}

/**
 * Computes the 1-indexed over and ball number for a delivery BEFORE legalBalls is incremented.
 * Legal balls 0..5 -> over 1 (balls 1..6). Extras share the current over and current ball index+1.
 */
export function computeDeliveryPosition(legalBallsBefore: number, isLegal: boolean): {
  over: number;
  ball: number;
  legalBallsAfter: number;
  overCompleted: boolean;
} {
  const over = Math.floor(legalBallsBefore / 6) + 1;
  const ballInOver = (legalBallsBefore % 6) + 1;
  const legalBallsAfter = isLegal ? legalBallsBefore + 1 : legalBallsBefore;
  const overCompleted = isLegal && legalBallsAfter % 6 === 0;
  return {
    over,
    ball: ballInOver,
    legalBallsAfter,
    overCompleted,
  };
}

/**
 * Determines strike rotation and batter replacement after a delivery.
 */
export function applyPostDeliveryRotation(params: {
  strikerId: string | null;
  nonStrikerId: string | null;
  outcome: DeliveryOutcome;
  overCompleted: boolean;
  battingOrderIds: string[];
  nextBatterIndex: number;
}): {
  strikerId: string | null;
  nonStrikerId: string | null;
  nextBatterIndex: number;
} {
  let strikerId = params.strikerId;
  let nonStrikerId = params.nonStrikerId;
  let nextBatterIndex = params.nextBatterIndex;

  if (params.outcome.wicket) {
    // Replace dismissed striker if another batter exists
    if (nextBatterIndex < params.battingOrderIds.length) {
      strikerId = params.battingOrderIds[nextBatterIndex] ?? null;
      nextBatterIndex += 1;
    } else {
      strikerId = null;
    }
  } else if (params.outcome.runs % 2 === 1) {
    // Rotate strike on odd runs off the bat (1 or 3)
    const tmp = strikerId;
    strikerId = nonStrikerId;
    nonStrikerId = tmp;
  }

  if (params.overCompleted) {
    // Swap strike at end of over
    const tmp = strikerId;
    strikerId = nonStrikerId;
    nonStrikerId = tmp;
  }

  return { strikerId, nonStrikerId, nextBatterIndex };
}

export function pickNextBowler(
  bowlerPoolIds: string[],
  currentBowlerId: string | null,
  lastOverBowlerId: string | null,
): string | null {
  if (bowlerPoolIds.length === 0) return currentBowlerId;
  if (bowlerPoolIds.length === 1) return bowlerPoolIds[0] ?? null;

  const candidates = bowlerPoolIds.filter((id) => id !== currentBowlerId);
  if (candidates.length === 0) return bowlerPoolIds[0] ?? null;

  const idx = currentBowlerId ? bowlerPoolIds.indexOf(currentBowlerId) : -1;
  for (let offset = 1; offset <= bowlerPoolIds.length; offset += 1) {
    const pick = bowlerPoolIds[(idx + offset) % bowlerPoolIds.length];
    if (pick && pick !== currentBowlerId && pick !== lastOverBowlerId) {
      return pick;
    }
  }
  return candidates[0] ?? null;
}

export function isInningsComplete(params: {
  inningsNumber: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  maxOvers: number;
  target: number | null;
}): boolean {
  if (params.wickets >= 10) return true;
  if (params.legalBalls >= params.maxOvers * 6) return true;
  if (params.inningsNumber === 2 && params.target !== null && params.runs >= params.target) {
    return true;
  }
  return false;
}

export function computeMatchResult(params: {
  team1: string;
  team2: string;
  innings1Runs: number;
  innings2Runs: number;
  innings2Wickets: number;
  innings1BattingTeam: string;
  innings2BattingTeam: string;
}): { winner: string | null; resultText: string } {
  if (params.innings2Runs > params.innings1Runs) {
    const wicketsLeft = Math.max(0, 10 - params.innings2Wickets);
    return {
      winner: params.innings2BattingTeam,
      resultText: `${params.innings2BattingTeam} won by ${wicketsLeft} ${wicketsLeft === 1 ? 'wicket' : 'wickets'}`,
    };
  }
  if (params.innings1Runs > params.innings2Runs) {
    const runMargin = params.innings1Runs - params.innings2Runs;
    return {
      winner: params.innings1BattingTeam,
      resultText: `${params.innings1BattingTeam} won by ${runMargin} ${runMargin === 1 ? 'run' : 'runs'}`,
    };
  }
  return {
    winner: null,
    resultText: 'Match Tied',
  };
}
