import { useCallback, useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { BarChart3 } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { api } from '../services/api';
import { CardSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import type { AnalyticsResponse } from '../types';

export function AnalyticsPage() {
  const { matchId, scoreboard } = useMatch();
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.getAnalytics(matchId);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load match analytics');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void load();
  }, [load, scoreboard?.latestSeq]);

  if (loading && !data) return <CardSkeleton rows={5} />;
  if (error && !data) return <ErrorBanner message={error} onRetry={() => void load()} />;
  if (!data || data.overs.length === 0) {
    return (
      <EmptyState
        icon={<BarChart3 className="w-8 h-8" />}
        title="Analytics warming up"
        description="As overs are bowled by the simulator, live charts will populate here automatically."
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-navy-800 border border-navy-600 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Run Rate</p>
          <p className="text-2xl font-extrabold text-cyan-300 tabular-nums mt-1">
            {data.runRate.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl bg-navy-800 border border-navy-600 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Boundaries</p>
          <p className="text-2xl font-extrabold text-white tabular-nums mt-1">
            {data.boundaries.total}
          </p>
        </div>
        <div className="rounded-2xl bg-navy-800 border border-navy-600 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Fours</p>
          <p className="text-2xl font-extrabold text-electric-400 tabular-nums mt-1">
            {data.boundaries.fours}
          </p>
        </div>
        <div className="rounded-2xl bg-navy-800 border border-navy-600 p-4">
          <p className="text-[11px] uppercase tracking-wider text-slate-400">Sixes</p>
          <p className="text-2xl font-extrabold text-purple-300 tabular-nums mt-1">
            {data.boundaries.sixes}
          </p>
        </div>
      </div>

      {/* Runs per Over Bar Chart */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card">
        <h2 className="text-base font-bold text-white mb-4">Runs per Over</h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.overs}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2F4D" />
              <XAxis dataKey="over" stroke="#94A3B8" fontSize={12} tickFormatter={(v) => `Ov ${v}`} />
              <YAxis stroke="#94A3B8" fontSize={12} allowDecimals={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F1A2E',
                  border: '1px solid #1E2F4D',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                }}
              />
              <Bar dataKey="runs" name="Runs" fill="#06B6D4" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Run Rate Progression */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card">
        <h2 className="text-base font-bold text-white mb-4">Run Rate Progression</h2>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.overs}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1E2F4D" />
              <XAxis dataKey="over" stroke="#94A3B8" fontSize={12} tickFormatter={(v) => `Ov ${v}`} />
              <YAxis stroke="#94A3B8" fontSize={12} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#0F1A2E',
                  border: '1px solid #1E2F4D',
                  borderRadius: '10px',
                  color: '#F8FAFC',
                }}
              />
              <Line
                type="monotone"
                dataKey="runRate"
                name="CRR"
                stroke="#2563EB"
                strokeWidth={2.5}
                dot={{ r: 3, fill: '#38BDF8' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Batter Strike Rates & Bowler Economy */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 shadow-card">
          <h3 className="text-sm font-bold text-white mb-3">Batter Strike Rates</h3>
          <ul className="space-y-2.5 text-xs">
            {data.batters.map((b) => (
              <li key={b.id} className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-200 truncate">{b.name}</span>
                  <span className="text-cyan-300 tabular-nums">
                    {b.runs} ({b.balls}) • SR {b.strikeRate.toFixed(1)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-navy-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-electric-600 to-electric-500"
                    style={{ width: `${Math.min(100, (b.strikeRate / 250) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 shadow-card">
          <h3 className="text-sm font-bold text-white mb-3">Bowler Economy</h3>
          <ul className="space-y-2.5 text-xs">
            {data.bowlers.map((bw) => (
              <li key={bw.id} className="space-y-1">
                <div className="flex justify-between">
                  <span className="font-medium text-slate-200 truncate">{bw.name}</span>
                  <span className="text-amber-300 tabular-nums">
                    {bw.wickets}/{bw.runsConceded} ({bw.overs}) • Econ {bw.economy.toFixed(2)}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-navy-900 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400"
                    style={{ width: `${Math.min(100, (bw.economy / 18) * 100)}%` }}
                  />
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Recent Over Summary */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card">
        <h3 className="text-sm font-bold text-white mb-3">Recent Overs Breakdown</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {[...data.overs].reverse().slice(0, 6).map((ov) => (
            <div key={ov.over} className="rounded-xl bg-navy-900/70 border border-navy-600 p-3 text-xs">
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-bold text-white">Over {ov.over}</span>
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-semibold text-cyan-300 tabular-nums">
                  {ov.runs} runs ({ov.bucket})
                </span>
              </div>
              <div className="flex flex-wrap gap-1">
                {ov.events.map((ev, i) => (
                  <span
                    key={i}
                    className="rounded bg-navy-700 px-1.5 py-0.5 font-mono text-[11px] text-slate-200"
                  >
                    {ev}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
