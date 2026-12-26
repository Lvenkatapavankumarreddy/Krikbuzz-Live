export type Role = 'fan' | 'admin';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: Role;
}

export interface BatterStats {
  id: string;
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  isOut: boolean;
  dismissal: string;
  onStrike?: boolean;
}

export interface BowlerStats {
  id: string;
  name: string;
  legalBalls: number;
  overs: string;
  runsConceded: number;
  wickets: number;
  wides: number;
  noBalls: number;
  economy: number;
}

export interface BallEventDTO {
  id: string;
  matchId: string;
  inningsId: string;
  inningsNumber: number;
  cycleId: number;
  seq: number;
  over: number;
  ball: number;
  overLabel: string;
  isLegal: boolean;
  runs: number;
  extras: number;
  extraType: 'WIDE' | 'NO_BALL' | null;
  totalRuns: number;
  wicket: boolean;
  dismissalType: string | null;
  batterId: string;
  batterName: string;
  bowlerId: string;
  bowlerName: string;
  scoreSnapshot: string;
  commentary: string | null;
  commentarySource: 'PENDING' | 'AI' | 'FALLBACK';
  eventLabel: string;
  createdAt: string;
}

export interface ScoreboardDTO {
  matchId: string;
  cycleId: number;
  inningsNumber: number;
  battingTeam: string;
  battingTeamCode: string;
  bowlingTeam: string;
  bowlingTeamCode: string;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string;
  extras: number;
  runRate: number;
  target: number | null;
  requiredRuns: number | null;
  requiredRunRate: number | null;
  ballsRemaining: number | null;
  status: string;
  matchStatus: string;
  resultText: string | null;
  winner: string | null;
  currentOver: number;
  nextPredictableOver: number | null;
  striker: BatterStats | null;
  nonStriker: BatterStats | null;
  currentBowler: BowlerStats | null;
  lastSixBalls: Array<{
    seq: number;
    label: string;
    runs: number;
    totalRuns: number;
    wicket: boolean;
    extraType: 'WIDE' | 'NO_BALL' | null;
    overLabel: string;
  }>;
  latestSeq: number;
  firstInningsScore?: {
    battingTeam: string;
    battingTeamCode: string;
    runs: number;
    wickets: number;
    overs: string;
  } | null;
}

export type WsServerMessage =
  | {
      type: 'ball';
      seq: number;
      matchId: string;
      delivery: BallEventDTO;
      scoreboard: ScoreboardDTO;
      timestamp: string;
    }
  | {
      type: 'commentary';
      matchId: string;
      ballId: string;
      seq: number;
      commentary: string;
      source: 'AI' | 'FALLBACK';
      timestamp: string;
    }
  | {
      type: 'chat';
      matchId: string;
      message: {
        id: string;
        userId: string;
        userName: string;
        text: string;
        createdAt: string;
      };
      timestamp: string;
    }
  | {
      type: 'leaderboard';
      matchId: string;
      leaderboard: LeaderboardEntryDTO[];
      timestamp: string;
    }
  | {
      type: 'prediction_result';
      matchId: string;
      cycleId: number;
      innings: number;
      over: number;
      actualRuns: number;
      actualBucket: string;
      resultsCount: number;
      timestamp: string;
    }
  | {
      type: 'match_status';
      matchId: string;
      status: string;
      cycleId: number;
      inningsNumber: number;
      resultText: string | null;
      winner: string | null;
      scoreboard?: ScoreboardDTO;
      timestamp: string;
    }
  | {
      type: 'innings_summary';
      matchId: string;
      cycleId: number;
      inningsNumber: number;
      highlights: string[];
      summaryText: string;
      source: string;
      timestamp: string;
    }
  | {
      type: 'replay_complete';
      matchId: string;
      since: number;
      replayedCount: number;
      latestSeq: number;
      timestamp: string;
    };

export interface LeaderboardEntryDTO {
  rank: number;
  userId: string;
  name: string;
  points: number;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}
