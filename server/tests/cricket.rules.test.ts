import { describe, it, expect } from 'vitest';
import {
  applyPostDeliveryRotation,
  computeDeliveryPosition,
  computeEconomy,
  computeMatchResult,
  computeRunRate,
  computeStrikeRate,
  formatOvers,
  isInningsComplete,
  makeOutcome,
} from '../src/simulator/cricketRules.js';
import { calculateInningsStatsFromBalls } from '../src/services/scorecardService.js';

describe('Cricket Rules & Scorecard Calculation', () => {
  it('formats overs and counts legal balls excluding wides and no-balls', () => {
    expect(formatOvers(0)).toBe('0.0');
    expect(formatOvers(5)).toBe('0.5');
    expect(formatOvers(6)).toBe('1.0');
    expect(formatOvers(100)).toBe('16.4');

    const legal = computeDeliveryPosition(5, true);
    expect(legal.over).toBe(1);
    expect(legal.ball).toBe(6);
    expect(legal.legalBallsAfter).toBe(6);
    expect(legal.overCompleted).toBe(true);

    const wide = computeDeliveryPosition(5, false);
    expect(wide.over).toBe(1);
    expect(wide.ball).toBe(6);
    expect(wide.legalBallsAfter).toBe(5);
    expect(wide.overCompleted).toBe(false);
  });

  it('rotates strike on odd runs, end of over, and replaces striker on wicket', () => {
    const order = ['p1', 'p2', 'p3', 'p4'];
    const single = applyPostDeliveryRotation({
      strikerId: 'p1',
      nonStrikerId: 'p2',
      outcome: makeOutcome(1, 0, null, true, false, null),
      overCompleted: false,
      battingOrderIds: order,
      nextBatterIndex: 2,
    });
    expect(single.strikerId).toBe('p2');
    expect(single.nonStrikerId).toBe('p1');

    // Single on last ball of over cancels out swap -> same batter faces next over
    const singleEndOver = applyPostDeliveryRotation({
      strikerId: 'p1',
      nonStrikerId: 'p2',
      outcome: makeOutcome(1, 0, null, true, false, null),
      overCompleted: true,
      battingOrderIds: order,
      nextBatterIndex: 2,
    });
    expect(singleEndOver.strikerId).toBe('p1');
    expect(singleEndOver.nonStrikerId).toBe('p2');

    // Wicket replaces striker with next batter
    const wicket = applyPostDeliveryRotation({
      strikerId: 'p1',
      nonStrikerId: 'p2',
      outcome: makeOutcome(0, 0, null, true, true, 'bowled'),
      overCompleted: false,
      battingOrderIds: order,
      nextBatterIndex: 2,
    });
    expect(wicket.strikerId).toBe('p3');
    expect(wicket.nonStrikerId).toBe('p2');
    expect(wicket.nextBatterIndex).toBe(3);
  });

  it('computes accurate batting, bowling, extras, and wickets strictly from ball records', () => {
    const now = new Date();
    const balls: any[] = [
      { seq: 1, over: 1, ball: 1, isLegal: true, runs: 4, extras: 0, extraType: null, totalRuns: 4, wicket: false, batterId: 'b1', bowlerId: 'bw1', batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, createdAt: now },
      { seq: 2, over: 1, ball: 2, isLegal: false, runs: 0, extras: 1, extraType: 'WIDE', totalRuns: 1, wicket: false, batterId: 'b1', bowlerId: 'bw1', batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, createdAt: now },
      { seq: 3, over: 1, ball: 2, isLegal: false, runs: 2, extras: 1, extraType: 'NO_BALL', totalRuns: 3, wicket: false, batterId: 'b1', bowlerId: 'bw1', batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, createdAt: now },
      { seq: 4, over: 1, ball: 2, isLegal: true, runs: 6, extras: 0, extraType: null, totalRuns: 6, wicket: false, batterId: 'b1', bowlerId: 'bw1', batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, createdAt: now },
      { seq: 5, over: 1, ball: 3, isLegal: true, runs: 0, extras: 0, extraType: null, totalRuns: 0, wicket: true, dismissalType: 'bowled', batterId: 'b1', bowlerId: 'bw1', batter: { id: 'b1', name: 'Rohit' }, bowler: { id: 'bw1', name: 'Starc' }, createdAt: now },
    ];

    const stats = calculateInningsStatsFromBalls(balls);
    expect(stats.totalRuns).toBe(14);
    expect(stats.totalWickets).toBe(1);
    expect(stats.legalBalls).toBe(3); // Wide and No-ball NOT counted as legal balls
    expect(stats.wides).toBe(1);
    expect(stats.noBalls).toBe(1);
    expect(stats.totalExtras).toBe(2);
    expect(stats.totalFours).toBe(1);
    expect(stats.totalSixes).toBe(1);

    const rohit = stats.battingStats[0]!;
    expect(rohit.runs).toBe(12); // 4 + 2 (off nb) + 6
    expect(rohit.balls).toBe(4); // wide doesn't count as ball faced; nb does
    expect(rohit.isOut).toBe(true);
    expect(rohit.strikeRate).toBe(computeStrikeRate(12, 4));

    const starc = stats.bowlingStats[0]!;
    expect(starc.overs).toBe('0.3');
    expect(starc.runsConceded).toBe(14);
    expect(starc.wickets).toBe(1);
    expect(starc.economy).toBe(computeEconomy(14, 3));
  });

  it('detects innings completion and computes match result', () => {
    expect(isInningsComplete({ inningsNumber: 1, runs: 120, wickets: 10, legalBalls: 90, maxOvers: 20, target: null })).toBe(true);
    expect(isInningsComplete({ inningsNumber: 2, runs: 151, wickets: 3, legalBalls: 100, maxOvers: 20, target: 151 })).toBe(true);
    expect(isInningsComplete({ inningsNumber: 2, runs: 150, wickets: 3, legalBalls: 100, maxOvers: 20, target: 151 })).toBe(false);
    expect(computeRunRate(87, 60)).toBe(8.7);

    expect(
      computeMatchResult({
        team1: 'India',
        team2: 'Australia',
        innings1Runs: 160,
        innings2Runs: 161,
        innings2Wickets: 4,
        innings1BattingTeam: 'India',
        innings2BattingTeam: 'Australia',
      }).resultText,
    ).toBe('Australia won by 6 wickets');
  });
});
