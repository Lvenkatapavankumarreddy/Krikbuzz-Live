import type {
  AdminOverview,
  AnalyticsResponse,
  BallEvent,
  ChatMessage,
  LeaderboardEntry,
  MatchDetails,
  PredictionRecord,
  ScorecardResponse,
  User,
} from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

export function getWsBaseUrl(): string {
  const configured = (import.meta.env.VITE_WS_URL as string | undefined)?.replace(/\/$/, '');
  if (configured) return configured;
  if (API_BASE.startsWith('https://')) return API_BASE.replace(/^https:\/\//, 'wss://');
  if (API_BASE.startsWith('http://')) return API_BASE.replace(/^http:\/\//, 'ws://');
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}`;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

const TOKEN_KEY = 'krikbuzz_auth_token';

export function getStoredToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(
      response.status,
      (data as { error?: string }).error ?? `Request failed (${response.status})`,
      (data as { code?: string }).code,
      (data as { details?: unknown }).details,
    );
  }
  return data as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  signup: (payload: { name: string; email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (payload: { email: string; password: string }) =>
    request<{ token: string; user: User }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  me: () => request<{ user: User }>('/api/auth/me'),

  listMatches: () => request<{ matches: MatchDetails[] }>('/api/matches'),

  getMatch: (matchId = 'demo') => request<MatchDetails>(`/api/matches/${matchId}`),

  getBalls: (matchId = 'demo', since = 0) =>
    request<{ balls: BallEvent[] }>(`/api/matches/${matchId}/balls?since=${since}`),

  getScorecard: (matchId = 'demo') =>
    request<ScorecardResponse>(`/api/matches/${matchId}/scorecard`),

  getAnalytics: (matchId = 'demo') =>
    request<AnalyticsResponse>(`/api/matches/${matchId}/analytics`),

  getLeaderboard: (matchId = 'demo') =>
    request<{ leaderboard: LeaderboardEntry[] }>(`/api/matches/${matchId}/leaderboard`),

  getMyPredictions: (matchId = 'demo') =>
    request<{ predictions: PredictionRecord[] }>(`/api/matches/${matchId}/predictions`),

  submitPrediction: (
    matchId: string,
    payload: { innings: number; over: number; bucket: '0-5' | '6-10' | '11+' },
  ) =>
    request<{ prediction: PredictionRecord }>(`/api/matches/${matchId}/predictions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getChatMessages: (matchId = 'demo') =>
    request<{ messages: ChatMessage[] }>(`/api/matches/${matchId}/chat`),

  postChatMessage: (matchId: string, text: string) =>
    request<{ message: ChatMessage }>(`/api/matches/${matchId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  askMatch: (matchId: string, question: string) =>
    request<{ answer: string; source?: string; grounded?: boolean }>(`/api/matches/${matchId}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  simulateBall: (matchId = 'demo') =>
    request<{ delivery: BallEvent }>(`/api/matches/${matchId}/simulate`, { method: 'POST' }),

  getAdminOverview: () => request<AdminOverview>('/api/admin/overview'),

  pauseSimulator: () =>
    request<{ simulator: AdminOverview['simulator'] }>('/api/admin/simulator/pause', {
      method: 'POST',
    }),

  startSimulator: () =>
    request<{ simulator: AdminOverview['simulator'] }>('/api/admin/simulator/start', {
      method: 'POST',
    }),
};
