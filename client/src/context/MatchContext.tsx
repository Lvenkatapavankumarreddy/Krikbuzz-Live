import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api, getWsBaseUrl } from '../services/api';
import { loadMatchCache, saveMatchCache } from '../services/offlineCache';
import { useWicketNotifications } from '../hooks/useNotifications';
import type {
  BallEvent,
  ChatMessage,
  ConnectionState,
  InningsSummary,
  LeaderboardEntry,
  MatchDetails,
  Scoreboard,
} from '../types';

export const DEMO_MATCH_ID = 'demo';

interface PredictionToast {
  over: number;
  actualRuns: number;
  actualBucket: string;
  resultsCount: number;
  timestamp: string;
}

interface MatchContextValue {
  matchId: string;
  match: MatchDetails | null;
  scoreboard: Scoreboard | null;
  balls: BallEvent[];
  leaderboard: LeaderboardEntry[];
  chatMessages: ChatMessage[];
  summaries: InningsSummary[];
  connectionState: ConnectionState;
  lastUpdated: string | null;
  loading: boolean;
  error: string | null;
  lastPredictionResult: PredictionToast | null;
  notifications: ReturnType<typeof useWicketNotifications>;
  refreshMatch: () => Promise<void>;
  refreshLeaderboard: () => Promise<void>;
  refreshChat: () => Promise<void>;
  appendLocalChat: (msg: ChatMessage) => void;
}

const MatchContext = createContext<MatchContextValue | null>(null);

export function MatchProvider({ children }: { children: ReactNode }) {
  const matchId = DEMO_MATCH_ID;
  const [match, setMatch] = useState<MatchDetails | null>(null);
  const [scoreboard, setScoreboard] = useState<Scoreboard | null>(null);
  const [balls, setBalls] = useState<BallEvent[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [summaries, setSummaries] = useState<InningsSummary[]>([]);
  const [connectionState, setConnectionState] = useState<ConnectionState>('connecting');
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastPredictionResult, setLastPredictionResult] = useState<PredictionToast | null>(null);

  const notifications = useWicketNotifications();
  const notifyWicketRef = useRef(notifications.notifyWicket);
  useEffect(() => {
    notifyWicketRef.current = notifications.notifyWicket;
  }, [notifications.notifyWicket]);

  const lastSeqRef = useRef<number>(0);
  const seenSeqsRef = useRef<Set<number>>(new Set());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const reconnectAttemptRef = useRef<number>(0);
  const unmountedRef = useRef<boolean>(false);

  const mergeBall = useCallback((ball: BallEvent) => {
    if (seenSeqsRef.current.has(ball.seq)) return false;
    seenSeqsRef.current.add(ball.seq);
    if (ball.seq > lastSeqRef.current) {
      lastSeqRef.current = ball.seq;
    }
    setBalls((prev) => {
      if (prev.some((b) => b.seq === ball.seq)) return prev;
      const next = [...prev, ball].sort((a, b) => a.seq - b.seq);
      return next.slice(-240); // Keep recent 240 deliveries smoothly in memory
    });
    return true;
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard(matchId);
      setLeaderboard(res.leaderboard);
    } catch {
      // Non-fatal
    }
  }, [matchId]);

  const refreshChat = useCallback(async () => {
    try {
      const res = await api.getChatMessages(matchId);
      setChatMessages(res.messages);
    } catch {
      // Non-fatal
    }
  }, [matchId]);

  const refreshMatch = useCallback(async () => {
    setError(null);
    try {
      const [matchRes, lbRes, chatRes] = await Promise.all([
        api.getMatch(matchId),
        api.getLeaderboard(matchId).catch(() => ({ leaderboard: [] })),
        api.getChatMessages(matchId).catch(() => ({ messages: [] })),
      ]);

      setMatch(matchRes);
      setScoreboard(matchRes.scoreboard);
      setSummaries(matchRes.summaries ?? []);
      setLeaderboard(lbRes.leaderboard);
      setChatMessages(chatRes.messages);
      saveMatchCache(matchRes);
      setLastUpdated(new Date().toISOString());

      // Fetch recent deliveries since max(0, latestSeq - 120) on initial load
      const sinceStart = Math.max(0, matchRes.latestSeq - 120);
      const ballsRes = await api.getBalls(matchId, sinceStart);
      for (const b of ballsRes.balls) {
        mergeBall(b);
      }
      if (matchRes.latestSeq > lastSeqRef.current && ballsRes.balls.length === 0) {
        lastSeqRef.current = matchRes.latestSeq;
      }
    } catch (err) {
      const cached = loadMatchCache();
      if (cached.match) {
        setMatch(cached.match);
        setScoreboard(cached.match.scoreboard);
        setLastUpdated(cached.lastUpdated);
      }
      setError(err instanceof Error ? err.message : 'Unable to load match data');
    } finally {
      setLoading(false);
    }
  }, [matchId, mergeBall]);

  const appendLocalChat = useCallback((msg: ChatMessage) => {
    setChatMessages((prev) => {
      if (prev.some((m) => m.id === msg.id)) return prev;
      return [...prev, msg].slice(-120);
    });
  }, []);

  // Connect native WebSocket with replay-aware reconnection
  const connectWebSocket = useCallback(
    (isReconnect = false) => {
      if (unmountedRef.current) return;
      if (!navigator.onLine) {
        setConnectionState('offline');
        return;
      }
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }

      setConnectionState(isReconnect ? 'reconnecting' : 'connecting');
      const since = lastSeqRef.current;
      const wsUrl = `${getWsBaseUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        setConnectionState('connected');
      };

      ws.onmessage = (event) => {
        if (unmountedRef.current) return;
        try {
          const msg = JSON.parse(event.data as string);
          setLastUpdated(new Date().toISOString());

          if (msg.type === 'ball') {
            const added = mergeBall(msg.delivery as BallEvent);
            if (msg.scoreboard) {
              setScoreboard(msg.scoreboard as Scoreboard);
              setMatch((prev) => {
                if (!prev) return prev;
                const updated: MatchDetails = {
                  ...prev,
                  latestSeq: Math.max(prev.latestSeq, msg.seq as number),
                  currentCycle: msg.scoreboard.cycleId,
                  currentInnings: msg.scoreboard.inningsNumber,
                  status: msg.scoreboard.matchStatus,
                  resultText: msg.scoreboard.resultText,
                  winner: msg.scoreboard.winner,
                  scoreboard: msg.scoreboard,
                  updatedAt: new Date().toISOString(),
                };
                saveMatchCache(updated);
                return updated;
              });
            }

            // Bonus: Wicket browser notification only for genuinely new live wickets
            if (added && msg.delivery?.wicket && !isReconnect) {
              const d = msg.delivery as BallEvent;
              notifyWicketRef.current(
                `WICKET! ${msg.scoreboard?.battingTeamCode ?? ''} ${d.scoreSnapshot}`,
                `${d.batterName} dismissed by ${d.bowlerName} (${d.overLabel})`,
              );
            }
          } else if (msg.type === 'commentary') {
            setBalls((prev) =>
              prev.map((b) =>
                b.id === msg.ballId || b.seq === msg.seq
                  ? { ...b, commentary: msg.commentary, commentarySource: msg.source }
                  : b,
              ),
            );
          } else if (msg.type === 'chat') {
            appendLocalChat(msg.message as ChatMessage);
          } else if (msg.type === 'leaderboard') {
            setLeaderboard(msg.leaderboard as LeaderboardEntry[]);
          } else if (msg.type === 'prediction_result') {
            setLastPredictionResult({
              over: msg.over,
              actualRuns: msg.actualRuns,
              actualBucket: msg.actualBucket,
              resultsCount: msg.resultsCount,
              timestamp: msg.timestamp,
            });
          } else if (msg.type === 'match_status') {
            if (msg.scoreboard) {
              setScoreboard(msg.scoreboard as Scoreboard);
            }
            setMatch((prev) =>
              prev
                ? {
                    ...prev,
                    status: msg.status,
                    currentCycle: msg.cycleId,
                    currentInnings: msg.inningsNumber,
                    resultText: msg.resultText,
                    winner: msg.winner,
                    ...(msg.scoreboard ? { scoreboard: msg.scoreboard } : {}),
                  }
                : prev,
            );
          } else if (msg.type === 'innings_summary') {
            setSummaries((prev) => {
              const filtered = prev.filter(
                (s) => !(s.inningsNumber === msg.inningsNumber && s.cycleId === msg.cycleId),
              );
              return [
                ...filtered,
                {
                  inningsNumber: msg.inningsNumber,
                  cycleId: msg.cycleId,
                  highlights: msg.highlights,
                  summaryText: msg.summaryText,
                  source: msg.source,
                  createdAt: msg.timestamp,
                },
              ];
            });
          }
        } catch {
          // Ignore malformed message
        }
      };

      ws.onclose = () => {
        if (wsRef.current !== ws) return; // Ignore close from superseded socket
        wsRef.current = null;
        if (unmountedRef.current) return;
        if (!navigator.onLine) {
          setConnectionState('offline');
          return;
        }
        setConnectionState('reconnecting');
        const delay = Math.min(10000, 1000 * Math.pow(1.6, reconnectAttemptRef.current));
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(() => connectWebSocket(true), delay);
      };

      ws.onerror = () => {
        if (wsRef.current === ws) {
          ws.close();
        }
      };
    },
    [appendLocalChat, matchId, mergeBall],
  );

  useEffect(() => {
    unmountedRef.current = false;
    void refreshMatch().then(() => {
      connectWebSocket(false);
    });

    const handleOnline = () => {
      void refreshMatch();
      connectWebSocket(true);
    };
    const handleOffline = () => {
      setConnectionState('offline');
      wsRef.current?.close();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      unmountedRef.current = true;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      if (reconnectTimerRef.current !== null) clearTimeout(reconnectTimerRef.current);
      wsRef.current?.close();
    };
  }, [connectWebSocket, refreshMatch]);

  return (
    <MatchContext.Provider
      value={{
        matchId,
        match,
        scoreboard,
        balls,
        leaderboard,
        chatMessages,
        summaries,
        connectionState,
        lastUpdated,
        loading,
        error,
        lastPredictionResult,
        notifications,
        refreshMatch,
        refreshLeaderboard,
        refreshChat,
        appendLocalChat,
      }}
    >
      {children}
    </MatchContext.Provider>
  );
}

export function useMatch(): MatchContextValue {
  const ctx = useContext(MatchContext);
  if (!ctx) throw new Error('useMatch must be used within MatchProvider');
  return ctx;
}
