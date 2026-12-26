import type { PrismaClient } from '@prisma/client';
import { AppError } from '../utils/errors.js';
import { logger } from '../config/logger.js';
import type { BallEventDTO, ScoreboardDTO, WsServerMessage } from '../models/types.js';
import {
  applyPostDeliveryRotation,
  computeDeliveryPosition,
  computeMatchResult,
  formatOvers,
  generateWeightedDelivery,
  isInningsComplete,
  pickNextBowler,
  type DeliveryOutcome,
} from '../simulator/cricketRules.js';
import { MatchService, toBallEventDTO } from '../services/matchService.js';
import { PredictionService } from '../services/predictionService.js';
import { calculateInningsStatsFromBalls } from '../services/scorecardService.js';
import { generateInningsSummary } from '../ai/inningsSummary.js';
import type { AICommentaryQueue } from '../jobs/aiCommentaryQueue.js';

export interface DeliveryPipelineResult {
  delivery: BallEventDTO;
  scoreboard: ScoreboardDTO;
  overCompleted: boolean;
  inningsCompleted: boolean;
  matchCompleted: boolean;
}

export class DeliveryPipeline {
  private readonly matchService: MatchService;
  private readonly predictionService: PredictionService;
  private readonly inFlightLocks = new Set<string>();

  constructor(
    private readonly db: PrismaClient,
    private readonly broadcast: (matchId: string, message: WsServerMessage) => void,
    private readonly commentaryQueue: AICommentaryQueue | null,
  ) {
    this.matchService = new MatchService(db);
    this.predictionService = new PredictionService(db);
  }

  /**
   * Atomically generates, persists, scores, and immediately broadcasts the next delivery.
   * Uses the exact same code path for both automatic simulation and admin POST /simulate.
   */
  async processNextDelivery(
    matchId: string,
    forcedOutcome?: DeliveryOutcome,
  ): Promise<DeliveryPipelineResult> {
    if (this.inFlightLocks.has(matchId)) {
      throw new AppError(409, 'A delivery is already being processed for this match.', 'SIMULATION_BUSY');
    }

    this.inFlightLocks.add(matchId);
    try {
      const outcome = forcedOutcome ?? generateWeightedDelivery();

      const txResult = await this.db.$transaction(async (tx) => {
        const match = await tx.match.findUnique({ where: { id: matchId } });
        if (!match) {
          throw new AppError(404, 'Match not found', 'MATCH_NOT_FOUND');
        }

        // Load players for both teams ordered by battingOrder
        const allPlayers = await tx.player.findMany({
          where: { team: { in: [match.team1, match.team2] } },
          orderBy: { battingOrder: 'asc' },
        });
        const playersByTeam = new Map<string, typeof allPlayers>();
        for (const p of allPlayers) {
          const list = playersByTeam.get(p.team) ?? [];
          list.push(p);
          playersByTeam.set(p.team, list);
        }

        // Ensure current innings exists
        let innings = await tx.innings.findUnique({
          where: {
            matchId_cycleId_inningsNumber: {
              matchId: match.id,
              cycleId: match.currentCycle,
              inningsNumber: match.currentInnings,
            },
          },
        });

        const getTeamIds = (team: string) => {
          const list = playersByTeam.get(team) ?? [];
          const battingOrderIds = list.map((p) => p.id);
          const bowlers = list.filter((p) => p.role === 'BOWLER' || p.role === 'ALL_ROUNDER');
          const bowlerPoolIds = (bowlers.length >= 2 ? bowlers : list).map((p) => p.id);
          return { battingOrderIds, bowlerPoolIds };
        };

        if (!innings) {
          const battingTeam = match.currentInnings === 1 ? match.team1 : match.team2;
          const bowlingTeam = match.currentInnings === 1 ? match.team2 : match.team1;
          const batIds = getTeamIds(battingTeam).battingOrderIds;
          const bowlIds = getTeamIds(bowlingTeam).bowlerPoolIds;
          innings = await tx.innings.create({
            data: {
              matchId: match.id,
              cycleId: match.currentCycle,
              inningsNumber: match.currentInnings,
              battingTeam,
              bowlingTeam,
              strikerId: batIds[0] ?? null,
              nonStrikerId: batIds[1] ?? null,
              currentBowlerId: bowlIds[0] ?? null,
              nextBatterIndex: 2,
              status: 'IN_PROGRESS',
            },
          });
        }

        const { battingOrderIds } = getTeamIds(innings.battingTeam);
        const { bowlerPoolIds } = getTeamIds(innings.bowlingTeam);

        // Ensure striker, nonStriker, and bowler are populated
        const strikerId = innings.strikerId ?? battingOrderIds[0];
        const nonStrikerId = innings.nonStrikerId ?? battingOrderIds[1] ?? null;
        const bowlerId = innings.currentBowlerId ?? bowlerPoolIds[0];

        if (!strikerId || !bowlerId) {
          throw new AppError(500, 'Match players are not seeded properly', 'MISSING_PLAYERS');
        }

        // Compute delivery position and updated totals
        const pos = computeDeliveryPosition(innings.legalBalls, outcome.isLegal);
        const nextSeq = match.latestSeq + 1;
        const nextRuns = innings.runs + outcome.totalRuns;
        const nextWickets = innings.wickets + (outcome.wicket ? 1 : 0);
        const nextExtras = innings.extras + outcome.extras;
        const nextWides = innings.wides + (outcome.extraType === 'WIDE' ? outcome.extras : 0);
        const nextNoBalls = innings.noBalls + (outcome.extraType === 'NO_BALL' ? outcome.extras : 0);
        const scoreSnapshot = `${nextRuns}/${nextWickets}`;

        // Create ball record
        const createdBall = await tx.ball.create({
          data: {
            matchId: match.id,
            inningsId: innings.id,
            cycleId: match.currentCycle,
            seq: nextSeq,
            over: pos.over,
            ball: pos.ball,
            isLegal: outcome.isLegal,
            runs: outcome.runs,
            extras: outcome.extras,
            extraType: outcome.extraType,
            totalRuns: outcome.totalRuns,
            wicket: outcome.wicket,
            dismissalType: outcome.dismissalType,
            batterId: strikerId,
            bowlerId,
            nonStrikerId,
            scoreSnapshot,
            commentary: null,
            commentarySource: 'PENDING',
          },
          include: {
            batter: { select: { id: true, name: true } },
            bowler: { select: { id: true, name: true } },
          },
        });

        // Create pending AI commentary job record
        await tx.aIJob.create({
          data: {
            ballId: createdBall.id,
            status: 'PENDING',
            attempts: 0,
          },
        });

        // Determine strike rotation & bowler change
        const rotated = applyPostDeliveryRotation({
          strikerId,
          nonStrikerId,
          outcome,
          overCompleted: pos.overCompleted,
          battingOrderIds,
          nextBatterIndex: innings.nextBatterIndex,
        });

        let nextBowlerId = bowlerId;
        let nextLastOverBowlerId = innings.lastOverBowlerId;
        if (pos.overCompleted) {
          nextLastOverBowlerId = bowlerId;
          nextBowlerId =
            pickNextBowler(bowlerPoolIds, bowlerId, innings.lastOverBowlerId) ?? bowlerId;
        }

        const inningsDone = isInningsComplete({
          inningsNumber: innings.inningsNumber,
          runs: nextRuns,
          wickets: nextWickets,
          legalBalls: pos.legalBallsAfter,
          maxOvers: match.maxOvers,
          target: innings.target,
        });

        // Update innings state
        await tx.innings.update({
          where: { id: innings.id },
          data: {
            runs: nextRuns,
            wickets: nextWickets,
            legalBalls: pos.legalBallsAfter,
            extras: nextExtras,
            wides: nextWides,
            noBalls: nextNoBalls,
            strikerId: rotated.strikerId,
            nonStrikerId: rotated.nonStrikerId,
            currentBowlerId: nextBowlerId,
            lastOverBowlerId: nextLastOverBowlerId,
            nextBatterIndex: rotated.nextBatterIndex,
            status: inningsDone ? 'COMPLETED' : 'IN_PROGRESS',
            ...(inningsDone ? { completedAt: new Date() } : {}),
          },
        });

        // Score predictions if the over ended (or innings ended mid-over? Score only completed over; also score final partial over on innings completion so pending predictions never hang!)
        let predictionScoring: {
          over: number;
          actualRuns: number;
          actualBucket: string;
          scoredCount: number;
        } | null = null;
        if (pos.overCompleted || inningsDone) {
          const scoreOut = await this.predictionService.scoreCompletedOver({
            tx,
            matchId: match.id,
            cycleId: match.currentCycle,
            inningsId: innings.id,
            inningsNumber: innings.inningsNumber,
            over: pos.over,
          });
          predictionScoring = {
            over: pos.over,
            actualRuns: scoreOut.actualRuns,
            actualBucket: scoreOut.actualBucket,
            scoredCount: scoreOut.scoredCount,
          };
        }

        // Handle innings / match transitions (preserving latestSeq ALWAYS!)
        let matchCompleted = false;
        let resultText: string | null = match.resultText;
        let winner: string | null = match.winner;
        let nextCycle = match.currentCycle;
        let nextInningsNumber = match.currentInnings;
        let completedInningsInfo: {
          inningsId: string;
          inningsNumber: number;
          cycleId: number;
          battingTeam: string;
          bowlingTeam: string;
          runs: number;
          wickets: number;
          legalBalls: number;
          extras: number;
          target: number | null;
        } | null = null;

        if (inningsDone) {
          completedInningsInfo = {
            inningsId: innings.id,
            inningsNumber: innings.inningsNumber,
            cycleId: match.currentCycle,
            battingTeam: innings.battingTeam,
            bowlingTeam: innings.bowlingTeam,
            runs: nextRuns,
            wickets: nextWickets,
            legalBalls: pos.legalBallsAfter,
            extras: nextExtras,
            target: innings.target,
          };

          if (innings.inningsNumber === 1) {
            // Start innings 2 with target = innings1.runs + 1
            nextInningsNumber = 2;
            const secondBatIds = getTeamIds(innings.bowlingTeam).battingOrderIds;
            const secondBowlIds = getTeamIds(innings.battingTeam).bowlerPoolIds;
            await tx.innings.create({
              data: {
                matchId: match.id,
                cycleId: match.currentCycle,
                inningsNumber: 2,
                battingTeam: innings.bowlingTeam,
                bowlingTeam: innings.battingTeam,
                target: nextRuns + 1,
                strikerId: secondBatIds[0] ?? null,
                nonStrikerId: secondBatIds[1] ?? null,
                currentBowlerId: secondBowlIds[0] ?? null,
                nextBatterIndex: 2,
                status: 'IN_PROGRESS',
              },
            });
          } else {
            // Match completed! Compute result, then roll over into a fresh cycle keeping matchId="demo" & latestSeq
            matchCompleted = true;
            const inn1 = await tx.innings.findUnique({
              where: {
                matchId_cycleId_inningsNumber: {
                  matchId: match.id,
                  cycleId: match.currentCycle,
                  inningsNumber: 1,
                },
              },
            });
            const outcomeResult = computeMatchResult({
              team1: match.team1,
              team2: match.team2,
              innings1Runs: inn1?.runs ?? 0,
              innings2Runs: nextRuns,
              innings2Wickets: nextWickets,
              innings1BattingTeam: inn1?.battingTeam ?? match.team1,
              innings2BattingTeam: innings.battingTeam,
            });
            winner = outcomeResult.winner;
            resultText = outcomeResult.resultText;

            // Start a fresh cycle so the always-live match loops forever
            nextCycle = match.currentCycle + 1;
            nextInningsNumber = 1;
            const freshBatTeam = nextCycle % 2 === 1 ? match.team1 : match.team2;
            const freshBowlTeam = nextCycle % 2 === 1 ? match.team2 : match.team1;
            const freshBatIds = getTeamIds(freshBatTeam).battingOrderIds;
            const freshBowlIds = getTeamIds(freshBowlTeam).bowlerPoolIds;

            await tx.innings.create({
              data: {
                matchId: match.id,
                cycleId: nextCycle,
                inningsNumber: 1,
                battingTeam: freshBatTeam,
                bowlingTeam: freshBowlTeam,
                strikerId: freshBatIds[0] ?? null,
                nonStrikerId: freshBatIds[1] ?? null,
                currentBowlerId: freshBowlIds[0] ?? null,
                nextBatterIndex: 2,
                status: 'IN_PROGRESS',
              },
            });
          }
        }

        // Update match pointer atomically
        const updatedMatch = await tx.match.update({
          where: { id: match.id },
          data: {
            latestSeq: nextSeq,
            currentCycle: nextCycle,
            currentInnings: nextInningsNumber,
            winner: matchCompleted ? winner : match.winner,
            resultText: matchCompleted ? resultText : inningsDone ? `${innings.battingTeam} scored ${nextRuns}/${nextWickets}. Target: ${nextRuns + 1}` : null,
            status: 'LIVE',
          },
        });

        return {
          createdBall,
          inningsNumber: innings.inningsNumber,
          updatedMatch,
          overCompleted: pos.overCompleted,
          inningsCompleted: inningsDone,
          matchCompleted,
          predictionScoring,
          completedInningsInfo,
          scoreSnapshot,
          pos,
          outcome,
        };
      }, { timeout: 15000, maxWait: 10000 });

      // Build DTOs & scoreboard immediately after commit
      const delivery = toBallEventDTO(txResult.createdBall, txResult.inningsNumber);
      const scoreboard = await this.matchService.buildScoreboard(txResult.updatedMatch);

      // 1. IMMEDIATE WebSocket broadcast (NEVER waits for AI!)
      this.broadcast(matchId, {
        type: 'ball',
        seq: delivery.seq,
        matchId,
        delivery,
        scoreboard,
        timestamp: new Date().toISOString(),
      });

      // 2. If predictions were scored, broadcast results + updated leaderboard
      if (txResult.predictionScoring) {
        const leaderboard = await this.predictionService['leaderboardService'].getLeaderboard(matchId);
        this.broadcast(matchId, {
          type: 'prediction_result',
          matchId,
          cycleId: delivery.cycleId,
          innings: txResult.inningsNumber,
          over: txResult.predictionScoring.over,
          actualRuns: txResult.predictionScoring.actualRuns,
          actualBucket: txResult.predictionScoring.actualBucket,
          resultsCount: txResult.predictionScoring.scoredCount,
          timestamp: new Date().toISOString(),
        });
        this.broadcast(matchId, {
          type: 'leaderboard',
          matchId,
          leaderboard,
          timestamp: new Date().toISOString(),
        });
      }

      // 3. If innings or match transitioned, notify clients immediately
      if (txResult.inningsCompleted || txResult.matchCompleted) {
        this.broadcast(matchId, {
          type: 'match_status',
          matchId,
          status: txResult.updatedMatch.status,
          cycleId: txResult.updatedMatch.currentCycle,
          inningsNumber: txResult.updatedMatch.currentInnings,
          resultText: txResult.updatedMatch.resultText,
          winner: txResult.updatedMatch.winner,
          scoreboard,
          timestamp: new Date().toISOString(),
        });
      }

      // 4. Enqueue async AI commentary job (non-blocking)
      if (this.commentaryQueue) {
        this.commentaryQueue.enqueue({
          ballId: txResult.createdBall.id,
          matchId,
          seq: delivery.seq,
          input: {
            over: txResult.pos.over,
            ball: txResult.pos.ball,
            runs: txResult.outcome.runs,
            extras: txResult.outcome.extras,
            extraType: txResult.outcome.extraType,
            wicket: txResult.outcome.wicket,
            dismissalType: txResult.outcome.dismissalType,
            batter: delivery.batterName,
            bowler: delivery.bowlerName,
            score: txResult.scoreSnapshot,
          },
        });
      }

      // 5. Async AI innings summary (G2, non-blocking)
      if (txResult.completedInningsInfo) {
        void this.generateAndBroadcastInningsSummary(matchId, txResult.completedInningsInfo);
      }

      return {
        delivery,
        scoreboard,
        overCompleted: txResult.overCompleted,
        inningsCompleted: txResult.inningsCompleted,
        matchCompleted: txResult.matchCompleted,
      };
    } finally {
      this.inFlightLocks.delete(matchId);
    }
  }

  private async generateAndBroadcastInningsSummary(
    matchId: string,
    info: {
      inningsId: string;
      inningsNumber: number;
      cycleId: number;
      battingTeam: string;
      bowlingTeam: string;
      runs: number;
      wickets: number;
      legalBalls: number;
      extras: number;
      target: number | null;
    },
  ): Promise<void> {
    try {
      const balls = await this.db.ball.findMany({
        where: { inningsId: info.inningsId },
        include: {
          batter: { select: { id: true, name: true } },
          bowler: { select: { id: true, name: true } },
        },
        orderBy: { seq: 'asc' },
      });

      const stats = calculateInningsStatsFromBalls(balls);
      const topBatter =
        [...stats.battingStats].sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0] ?? null;
      const topBowler =
        [...stats.bowlingStats].sort(
          (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded,
        )[0] ?? null;

      const summary = await generateInningsSummary({
        battingTeam: info.battingTeam,
        bowlingTeam: info.bowlingTeam,
        inningsNumber: info.inningsNumber,
        runs: info.runs,
        wickets: info.wickets,
        overs: formatOvers(info.legalBalls),
        extras: info.extras,
        target: info.target,
        topBatter,
        topBowler,
        totalFours: stats.totalFours,
        totalSixes: stats.totalSixes,
      });

      await this.db.inningsSummary.upsert({
        where: { inningsId: info.inningsId },
        update: {
          highlights: summary.highlights,
          summaryText: summary.summaryText,
          source: summary.source,
        },
        create: {
          matchId,
          cycleId: info.cycleId,
          inningsNumber: info.inningsNumber,
          inningsId: info.inningsId,
          highlights: summary.highlights,
          summaryText: summary.summaryText,
          source: summary.source,
        },
      });

      this.broadcast(matchId, {
        type: 'innings_summary',
        matchId,
        cycleId: info.cycleId,
        inningsNumber: info.inningsNumber,
        highlights: summary.highlights,
        summaryText: summary.summaryText,
        source: summary.source,
        timestamp: new Date().toISOString(),
      });
    } catch (err) {
      logger.warn('Failed to generate innings summary', {
        matchId,
        inningsNumber: info.inningsNumber,
        message: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
