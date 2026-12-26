export type Role = 'fan' | 'admin';

export interface User {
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

export interface BallEvent {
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

export interface Scoreboard {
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

export interface InningsSummary {
  id?: string;
  inningsNumber: number;
  cycleId?: number;
  highlights: string[];
  summaryText: string;
  source: string;
  createdAt?: string;
}

export interface MatchDetails {
  id: string;
  team1: string;
  team2: string;
  team1Code: string;
  team2Code: string;
  format: string;
  maxOvers: number;
  venue: string;
  status: string;
  currentInnings: number;
  currentCycle: number;
  latestSeq: number;
  winner: string | null;
  resultText: string | null;
  scoreboard: Scoreboard;
  summaries?: InningsSummary[];
  updatedAt: string;
}

export interface InningsScorecard {
  inningsId: string;
  inningsNumber: number;
  battingTeam: string;
  battingTeamCode: string;
  bowlingTeam: string;
  bowlingTeamCode: string;
  status: string;
  target: number | null;
  totalRuns: number;
  wickets: number;
  overs: string;
  runRate: number;
  extras: { total: number; wides: number; noBalls: number };
  boundaries: { fours: number; sixes: number; total: number };
  batters: BatterStats[];
  bowlers: BowlerStats[];
  fallOfWickets: Array<{
    wicketNumber: number;
    score: string;
    overLabel: string;
    batterId: string;
    batterName: string;
  }>;
}

export interface ScorecardResponse {
  matchId: string;
  cycleId: number;
  team1: string;
  team2: string;
  status: string;
  resultText: string | null;
  innings: InningsScorecard[];
}

export interface OverAnalytics {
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

export interface AnalyticsResponse {
  matchId: string;
  cycleId: number;
  inningsNumber: number;
  battingTeam?: string;
  runRate: number;
  overs: OverAnalytics[];
  batters: BatterStats[];
  bowlers: BowlerStats[];
  boundaries: { fours: number; sixes: number; total: number };
  wicketsTimeline?: Array<{
    wicketNumber: number;
    score: string;
    overLabel: string;
    batterId: string;
    batterName: string;
  }>;
}

export interface PredictionRecord {
  id: string;
  userId: string;
  matchId: string;
  cycleId: number;
  innings: number;
  over: number;
  bucket: '0-5' | '6-10' | '11+';
  actualBucket: string | null;
  actualRuns: number | null;
  points: number;
  status: 'PENDING' | 'SCORED';
  createdAt: string;
  scoredAt: string | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  points: number;
  totalPoints: number;
  correctPredictions: number;
  totalPredictions: number;
  accuracy: number;
}

export interface ChatMessage {
  id: string;
  userId: string;
  userName: string;
  text: string;
  createdAt: string;
}

export interface AdminOverview {
  match: MatchDetails | null;
  simulator: {
    matchId: string;
    running: boolean;
    paused: boolean;
    intervalMs: number;
    lastTickAt: string | null;
    totalTicks: number;
    lastError: string | null;
  };
  connectedClients: number;
  stats: {
    totalUsers: number;
    totalPredictions: number;
    scoredPredictions: number;
    pendingPredictions: number;
    totalChatMessages: number;
    blockedModerationCount: number;
  };
  recentDeliveries: BallEvent[];
  users: Array<{
    id: string;
    name: string;
    email: string;
    role: Role;
    createdAt: string;
  }>;
  moderationLogs: Array<{
    id: string;
    userId: string;
    userName: string;
    textPreview: string;
    allowed: boolean;
    reason: string;
    source: string;
    createdAt: string;
  }>;
}

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';
