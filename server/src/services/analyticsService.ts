import type { BallWithPlayers } from './scorecardService.js';
import { formatEventLabel } from '../simulator/cricketRules.js';
import { getBucketForRuns } from '../utils/buckets.js';

export interface OverAnalyticsDTO {
  over: number;
  runs: number;
  wickets: number;
  fours: number;
  sixes: number;
  extras: number;
  legalBalls: number;
  cumulativeRuns: number;
  cumulativeWickets: number;
  runRate: number;
  bucket: string;
  events: string[];
}

export function buildOverAnalytics(balls: BallWithPlayers[]): OverAnalyticsDTO[] {
  const sorted = [...balls].sort((a, b) => a.seq - b.seq);
  const byOver = new Map<
    number,
    {
      over: number;
      runs: number;
      wickets: number;
      fours: number;
      sixes: number;
      extras: number;
      legalBalls: number;
      events: string[];
    }
  >();

  for (const ball of sorted) {
    let row = byOver.get(ball.over);
    if (!row) {
      row = {
        over: ball.over,
        runs: 0,
        wickets: 0,
        fours: 0,
        sixes: 0,
        extras: 0,
        legalBalls: 0,
        events: [],
      };
      byOver.set(ball.over, row);
    }
    row.runs += ball.totalRuns;
    row.extras += ball.extras;
    if (ball.wicket) row.wickets += 1;
    if (ball.runs === 4) row.fours += 1;
    if (ball.runs === 6) row.sixes += 1;
    if (ball.isLegal) row.legalBalls += 1;
    row.events.push(
      formatEventLabel({
        runs: ball.runs,
        extras: ball.extras,
        extraType: ball.extraType,
        wicket: ball.wicket,
      }),
    );
  }

  let cumulativeRuns = 0;
  let cumulativeWickets = 0;
  let cumulativeLegalBalls = 0;

  return [...byOver.values()]
    .sort((a, b) => a.over - b.over)
    .map((row) => {
      cumulativeRuns += row.runs;
      cumulativeWickets += row.wickets;
      cumulativeLegalBalls += row.legalBalls;
      const runRate =
        cumulativeLegalBalls > 0
          ? Number(((cumulativeRuns * 6) / cumulativeLegalBalls).toFixed(2))
          : 0;
      return {
        ...row,
        cumulativeRuns,
        cumulativeWickets,
        runRate,
        bucket: getBucketForRuns(row.runs),
      };
    });
}
