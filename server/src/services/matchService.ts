import type { PrismaClient, Match, Innings } from '@prisma/client';
import { AppError } from '../utils/errors.js';
import type { BallEventDTO, ScoreboardDTO } from '../models/types.js';
import {
  computeRunRate,
  formatEventLabel,
  formatOvers,
} from '../simulator/cricketRules.js';
import { getTeamCode } from '../simulator/teams.js';
import { calculateInningsStatsFromBalls, type BallWithPlayers } from './scorecardService.js';
import { buildOverAnalytics } from './analyticsService.js';
import type { GroundedMatchContext } from '../ai/qa.js';

export function toBallEventDTO(ball: BallWithPlayers, inningsNumber: number): BallEventDTO {
  return {
    id: ball.id,
    matchId: ball.matchId,
    inningsId: ball.inningsId,
    inningsNumber,
    cycleId: ball.cycleId,
    seq: ball.seq,
    over: ball.over,
    ball: ball.ball,
    overLabel: `${Math.max(0, ball.over - 1)}.${ball.ball}`,
    isLegal: ball.isLegal,
    runs: ball.runs,
    extras: ball.extras,
    extraType: ball.extraType,
    totalRuns: ball.totalRuns,
    wicket: ball.wicket,
    dismissalType: ball.dismissalType,
    batterId: ball.batterId,
    batterName: ball.batter?.name ?? 'Unknown Batter',
    bowlerId: ball.bowlerId,
    bowlerName: ball.bowler?.name ?? 'Unknown Bowler',
    scoreSnapshot: ball.scoreSnapshot,
    commentary: ball.commentary,
    commentarySource: ball.commentarySource,
    eventLabel: formatEventLabel({
      runs: ball.runs,
      extras: ball.extras,
      extraType: ball.extraType,
      wicket: ball.wicket,
    }),
    createdAt: ball.createdAt instanceof Date ? ball.createdAt.toISOString() : String(ball.createdAt),
  };
}

export class MatchService {
  constructor(private readonly db: PrismaClient) {}

  async listMatches() {
    const matches = await this.db.match.findMany({
      orderBy: [{ updatedAt: 'desc' }],
    });

    const results = await Promise.all(
      matches.map(async (match) => {
        const scoreboard = await this.buildScoreboard(match);
        return {
          id: match.id,
          team1: match.team1,
          team2: match.team2,
          team1Code: match.team1Code,
          team2Code: match.team2Code,
          format: match.format,
          maxOvers: match.maxOvers,
          venue: match.venue,
          status: match.status,
          currentInnings: match.currentInnings,
          currentCycle: match.currentCycle,
          latestSeq: match.latestSeq,
          winner: match.winner,
          resultText: match.resultText,
          scoreboard,
          createdAt: match.createdAt.toISOString(),
          updatedAt: match.updatedAt.toISOString(),
        };
      }),
    );

    return results;
  }

  async getMatchDetails(matchId: string) {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const scoreboard = await this.buildScoreboard(match);
    const summaries = await this.db.inningsSummary.findMany({
      where: { matchId: match.id, cycleId: match.currentCycle },
      orderBy: { inningsNumber: 'asc' },
    });

    return {
      id: match.id,
      team1: match.team1,
      team2: match.team2,
      team1Code: match.team1Code,
      team2Code: match.team2Code,
      format: match.format,
      maxOvers: match.maxOvers,
      venue: match.venue,
      status: match.status,
      currentInnings: match.currentInnings,
      currentCycle: match.currentCycle,
      latestSeq: match.latestSeq,
      winner: match.winner,
      resultText: match.resultText,
      scoreboard,
      summaries: summaries.map((s) => ({
        id: s.id,
        inningsNumber: s.inningsNumber,
        highlights: s.highlights,
        summaryText: s.summaryText,
        source: s.source,
        createdAt: s.createdAt.toISOString(),
      })),
      updatedAt: match.updatedAt.toISOString(),
    };
  }

  async getBallsSince(matchId: string, since: number): Promise<BallEventDTO[]> {
    const match = await this.db.match.findUnique({ where: { id: matchId }, select: { id: true } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const balls = await this.db.ball.findMany({
      where: {
        matchId,
        seq: { gt: since },
      },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
        innings: { select: { inningsNumber: true } },
      },
      orderBy: { seq: 'asc' },
    });

    return balls.map((b) => toBallEventDTO(b, b.innings?.inningsNumber ?? 1));
  }

  async getBallsForReplayWithScoreboard(
    matchId: string,
    since: number,
  ): Promise<Array<{ delivery: BallEventDTO; scoreboard: ScoreboardDTO }>> {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) return [];

    const balls = await this.db.ball.findMany({
      where: { matchId, seq: { gt: since } },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
        innings: { select: { inningsNumber: true } },
      },
      orderBy: { seq: 'asc' },
    });

    if (balls.length === 0) return [];
    const currentScoreboard = await this.buildScoreboard(match);

    return balls.map((b) => {
      const delivery = toBallEventDTO(b, b.innings?.inningsNumber ?? 1);
      return { delivery, scoreboard: currentScoreboard };
    });
  }

  async buildScoreboard(match: Match): Promise<ScoreboardDTO> {
    const currentInnings = await this.db.innings.findUnique({
      where: {
        matchId_cycleId_inningsNumber: {
          matchId: match.id,
          cycleId: match.currentCycle,
          inningsNumber: match.currentInnings,
        },
      },
    });

    if (!currentInnings) {
      return {
        matchId: match.id,
        cycleId: match.currentCycle,
        inningsNumber: match.currentInnings,
        battingTeam: match.team1,
        battingTeamCode: match.team1Code,
        bowlingTeam: match.team2,
        bowlingTeamCode: match.team2Code,
        runs: 0,
        wickets: 0,
        legalBalls: 0,
        overs: '0.0',
        extras: 0,
        runRate: 0,
        target: null,
        requiredRuns: null,
        requiredRunRate: null,
        ballsRemaining: match.maxOvers * 6,
        status: 'IN_PROGRESS',
        matchStatus: match.status,
        resultText: match.resultText,
        winner: match.winner,
        currentOver: 1,
        nextPredictableOver: 1,
        striker: null,
        nonStriker: null,
        currentBowler: null,
        lastSixBalls: [],
        latestSeq: match.latestSeq,
        firstInningsScore: null,
      };
    }

    const balls = await this.db.ball.findMany({
      where: {
        matchId: match.id,
        inningsId: currentInnings.id,
      },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
      },
      orderBy: { seq: 'asc' },
    });

    const players = await this.db.player.findMany({
      where: {
        team: { in: [currentInnings.battingTeam, currentInnings.bowlingTeam] },
      },
      select: { id: true, name: true },
    });
    const playerNames = new Map(players.map((p) => [p.id, p.name]));

    const stats = calculateInningsStatsFromBalls(balls, {
      strikerId: currentInnings.strikerId,
      nonStrikerId: currentInnings.nonStrikerId,
      playerNames,
    });

    const striker = currentInnings.strikerId
      ? stats.battingStats.find((b) => b.id === currentInnings.strikerId) ?? null
      : null;
    const nonStriker = currentInnings.nonStrikerId
      ? stats.battingStats.find((b) => b.id === currentInnings.nonStrikerId) ?? null
      : null;

    let currentBowler = currentInnings.currentBowlerId
      ? stats.bowlingStats.find((b) => b.id === currentInnings.currentBowlerId) ?? null
      : null;
    if (!currentBowler && currentInnings.currentBowlerId) {
      currentBowler = {
        id: currentInnings.currentBowlerId,
        name: playerNames.get(currentInnings.currentBowlerId) ?? 'Bowler',
        legalBalls: 0,
        overs: '0.0',
        runsConceded: 0,
        wickets: 0,
        wides: 0,
        noBalls: 0,
        economy: 0,
      };
    }

    const maxBalls = match.maxOvers * 6;
    const ballsRemaining = Math.max(0, maxBalls - stats.legalBalls);
    const runRate = computeRunRate(stats.totalRuns, stats.legalBalls);
    const requiredRuns =
      currentInnings.target !== null ? Math.max(0, currentInnings.target - stats.totalRuns) : null;
    const requiredRunRate =
      requiredRuns !== null && ballsRemaining > 0
        ? Number(((requiredRuns * 6) / ballsRemaining).toFixed(2))
        : requiredRuns === 0
          ? 0
          : null;

    const currentOver = Math.min(match.maxOvers, Math.floor(stats.legalBalls / 6) + 1);
    const currentOverHasStarted = balls.some((b) => b.over === currentOver);
    let nextPredictableOver: number | null = currentOverHasStarted ? currentOver + 1 : currentOver;
    if (nextPredictableOver > match.maxOvers || currentInnings.status !== 'IN_PROGRESS') {
      nextPredictableOver = null;
    }

    let firstInningsScore: ScoreboardDTO['firstInningsScore'] = null;
    if (currentInnings.inningsNumber === 2) {
      const inn1 = await this.db.innings.findUnique({
        where: {
          matchId_cycleId_inningsNumber: {
            matchId: match.id,
            cycleId: match.currentCycle,
            inningsNumber: 1,
          },
        },
      });
      if (inn1) {
        firstInningsScore = {
          battingTeam: inn1.battingTeam,
          battingTeamCode: getTeamCode(inn1.battingTeam),
          runs: inn1.runs,
          wickets: inn1.wickets,
          overs: formatOvers(inn1.legalBalls),
        };
      }
    }

    const lastSixBalls = balls.slice(-6).map((b) => ({
      seq: b.seq,
      label: formatEventLabel({
        runs: b.runs,
        extras: b.extras,
        extraType: b.extraType,
        wicket: b.wicket,
      }),
      runs: b.runs,
      totalRuns: b.totalRuns,
      wicket: b.wicket,
      extraType: b.extraType,
      overLabel: `${Math.max(0, b.over - 1)}.${b.ball}`,
    }));

    return {
      matchId: match.id,
      cycleId: match.currentCycle,
      inningsNumber: currentInnings.inningsNumber,
      battingTeam: currentInnings.battingTeam,
      battingTeamCode: getTeamCode(currentInnings.battingTeam),
      bowlingTeam: currentInnings.bowlingTeam,
      bowlingTeamCode: getTeamCode(currentInnings.bowlingTeam),
      runs: stats.totalRuns,
      wickets: stats.totalWickets,
      legalBalls: stats.legalBalls,
      overs: formatOvers(stats.legalBalls),
      extras: stats.totalExtras,
      runRate,
      target: currentInnings.target,
      requiredRuns,
      requiredRunRate,
      ballsRemaining,
      status: currentInnings.status,
      matchStatus: match.status,
      resultText: match.resultText,
      winner: match.winner,
      currentOver,
      nextPredictableOver,
      striker,
      nonStriker,
      currentBowler,
      lastSixBalls,
      latestSeq: match.latestSeq,
      firstInningsScore,
    };
  }

  async getScorecard(matchId: string, cycleId?: number) {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const targetCycle = cycleId ?? match.currentCycle;
    const inningsList = await this.db.innings.findMany({
      where: { matchId: match.id, cycleId: targetCycle },
      orderBy: { inningsNumber: 'asc' },
    });

    const allPlayers = await this.db.player.findMany({
      where: { team: { in: [match.team1, match.team2] } },
      select: { id: true, name: true },
    });
    const playerNames = new Map(allPlayers.map((p) => [p.id, p.name]));

    const inningsCards = await Promise.all(
      inningsList.map((inn) => this.buildInningsCard(inn, playerNames)),
    );

    return {
      matchId: match.id,
      cycleId: targetCycle,
      team1: match.team1,
      team2: match.team2,
      status: match.status,
      resultText: match.resultText,
      innings: inningsCards,
    };
  }

  private async buildInningsCard(inn: Innings, playerNames: Map<string, string>) {
    const balls = await this.db.ball.findMany({
      where: { inningsId: inn.id },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
      },
      orderBy: { seq: 'asc' },
    });

    const stats = calculateInningsStatsFromBalls(balls, {
      strikerId: inn.strikerId,
      nonStrikerId: inn.nonStrikerId,
      playerNames,
    });

    return {
      inningsId: inn.id,
      inningsNumber: inn.inningsNumber,
      battingTeam: inn.battingTeam,
      battingTeamCode: getTeamCode(inn.battingTeam),
      bowlingTeam: inn.bowlingTeam,
      bowlingTeamCode: getTeamCode(inn.bowlingTeam),
      status: inn.status,
      target: inn.target,
      totalRuns: stats.totalRuns,
      wickets: stats.totalWickets,
      overs: formatOvers(stats.legalBalls),
      runRate: computeRunRate(stats.totalRuns, stats.legalBalls),
      extras: {
        total: stats.totalExtras,
        wides: stats.wides,
        noBalls: stats.noBalls,
      },
      boundaries: {
        fours: stats.totalFours,
        sixes: stats.totalSixes,
        total: stats.totalBoundaries,
      },
      batters: stats.battingStats,
      bowlers: stats.bowlingStats,
      fallOfWickets: stats.fallOfWickets,
    };
  }

  async getAnalytics(matchId: string) {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const currentInnings = await this.db.innings.findUnique({
      where: {
        matchId_cycleId_inningsNumber: {
          matchId: match.id,
          cycleId: match.currentCycle,
          inningsNumber: match.currentInnings,
        },
      },
    });

    if (!currentInnings) {
      return {
        matchId: match.id,
        cycleId: match.currentCycle,
        inningsNumber: match.currentInnings,
        overs: [],
        batters: [],
        bowlers: [],
        boundaries: { fours: 0, sixes: 0, total: 0 },
        runRate: 0,
      };
    }

    const balls = await this.db.ball.findMany({
      where: { inningsId: currentInnings.id },
      include: {
        batter: { select: { id: true, name: true } },
        bowler: { select: { id: true, name: true } },
      },
      orderBy: { seq: 'asc' },
    });

    const stats = calculateInningsStatsFromBalls(balls, {
      strikerId: currentInnings.strikerId,
      nonStrikerId: currentInnings.nonStrikerId,
    });

    return {
      matchId: match.id,
      cycleId: match.currentCycle,
      inningsNumber: currentInnings.inningsNumber,
      battingTeam: currentInnings.battingTeam,
      runRate: computeRunRate(stats.totalRuns, stats.legalBalls),
      overs: buildOverAnalytics(balls),
      batters: stats.battingStats,
      bowlers: stats.bowlingStats,
      boundaries: {
        fours: stats.totalFours,
        sixes: stats.totalSixes,
        total: stats.totalBoundaries,
      },
      wicketsTimeline: stats.fallOfWickets,
    };
  }

  async buildGroundedContext(matchId: string): Promise<GroundedMatchContext> {
    const match = await this.db.match.findUnique({ where: { id: matchId } });
    if (!match) {
      throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
    }

    const scoreboard = await this.buildScoreboard(match);
    const currentInnings = await this.db.innings.findUnique({
      where: {
        matchId_cycleId_inningsNumber: {
          matchId: match.id,
          cycleId: match.currentCycle,
          inningsNumber: match.currentInnings,
        },
      },
    });

    const balls = currentInnings
      ? await this.db.ball.findMany({
          where: { inningsId: currentInnings.id },
          include: {
            batter: { select: { id: true, name: true } },
            bowler: { select: { id: true, name: true } },
          },
          orderBy: { seq: 'asc' },
        })
      : [];

    const players = await this.db.player.findMany({
      where: { team: { in: [match.team1, match.team2] } },
      select: { id: true, name: true },
    });
    const playerNames = new Map(players.map((p) => [p.id, p.name]));

    const stats = calculateInningsStatsFromBalls(balls, {
      strikerId: currentInnings?.strikerId,
      nonStrikerId: currentInnings?.nonStrikerId,
      playerNames,
    });

    const lastBall = balls[balls.length - 1];
    const lastOverNumber = lastBall ? lastBall.over : null;
    const lastOverBalls =
      lastOverNumber !== null ? balls.filter((b) => b.over === lastOverNumber) : [];

    return {
      matchId: match.id,
      team1: match.team1,
      team2: match.team2,
      format: match.format,
      status: match.status,
      cycleId: match.currentCycle,
      scoreboard,
      battingStats: stats.battingStats,
      bowlingStats: stats.bowlingStats,
      totalFours: stats.totalFours,
      totalSixes: stats.totalSixes,
      totalBoundaries: stats.totalBoundaries,
      lastOverSummary: {
        over: lastOverNumber,
        runs: lastOverBalls.reduce((sum, b) => sum + b.totalRuns, 0),
        wickets: lastOverBalls.filter((b) => b.wicket).length,
        events: lastOverBalls.map((b) =>
          formatEventLabel({
            runs: b.runs,
            extras: b.extras,
            extraType: b.extraType,
            wicket: b.wicket,
          }),
        ),
      },
      firstInningsSummary: scoreboard.firstInningsScore
        ? {
            battingTeam: scoreboard.firstInningsScore.battingTeam,
            runs: scoreboard.firstInningsScore.runs,
            wickets: scoreboard.firstInningsScore.wickets,
            overs: scoreboard.firstInningsScore.overs,
          }
        : null,
    };
  }
}
