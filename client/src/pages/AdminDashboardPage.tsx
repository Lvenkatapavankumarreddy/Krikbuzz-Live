import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Pause, Play, RefreshCw, Shield, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { api, ApiError } from '../services/api';
import { CardSkeleton } from '../components/Skeletons';
import { ErrorBanner } from '../components/EmptyState';
import { formatTime } from '../utils/format';
import type { AdminOverview } from '../types';

export function AdminDashboardPage() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const { matchId } = useMatch();
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getAdminOverview();
      setOverview(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load admin dashboard');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAdmin) void load();
  }, [isAdmin, load]);

  if (authLoading) return <CardSkeleton rows={4} />;
  if (!user || !isAdmin) return <Navigate to="/login" replace />;

  const handleToggleSim = async () => {
    if (!overview) return;
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      if (overview.simulator.running) {
        await api.pauseSimulator();
        setNotice('Simulator paused.');
      } else {
        await api.startSimulator();
        setNotice('Simulator resumed.');
      }
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Action failed');
    } finally {
      setBusy(false);
    }
  };

  const handleTriggerBall = async () => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      const res = await api.simulateBall(matchId);
      setNotice(`Simulated seq #${res.delivery.seq}: ${res.delivery.eventLabel} (${res.delivery.scoreSnapshot})`);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Simulation trigger failed');
    } finally {
      setBusy(false);
    }
  };

  if (loading && !overview) return <CardSkeleton rows={6} />;

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-navy-800 border border-amber-500/30 p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-400" />
            <div>
              <h1 className="text-lg font-extrabold text-white">Admin Control Dashboard</h1>
              <p className="text-xs text-slate-400">
                Simulator controls, user directory, predictions &amp; moderation audit
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleToggleSim()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition ${
                overview?.simulator.running
                  ? 'bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30'
                  : 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
              }`}
            >
              {overview?.simulator.running ? (
                <>
                  <Pause className="w-3.5 h-3.5" /> Pause Simulator
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" /> Start Simulator
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleTriggerBall()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-electric-600 hover:bg-blue-500 px-4 py-2 text-xs font-bold text-white transition"
            >
              <Zap className="w-3.5 h-3.5" /> Trigger Delivery
            </button>

            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-700 hover:bg-navy-600 px-3 py-2 text-xs font-semibold text-slate-200 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Refresh
            </button>
          </div>
        </div>

        {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
        {notice && (
          <div className="mb-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-2.5 text-xs font-semibold text-cyan-200">
            {notice}
          </div>
        )}

        {overview && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-navy-900/70 border border-navy-600 p-3">
              <p className="text-[11px] text-slate-400">Simulator</p>
              <p className={`text-lg font-extrabold mt-0.5 ${overview.simulator.running ? 'text-emerald-300' : 'text-amber-300'}`}>
                {overview.simulator.running ? 'RUNNING' : 'PAUSED'}
              </p>
              <p className="text-[10px] text-slate-500">Every {overview.simulator.intervalMs / 1000}s</p>
            </div>
            <div className="rounded-xl bg-navy-900/70 border border-navy-600 p-3">
              <p className="text-[11px] text-slate-400">Connected WS Clients</p>
              <p className="text-lg font-extrabold text-cyan-300 mt-0.5 tabular-nums">
                {overview.connectedClients}
              </p>
            </div>
            <div className="rounded-xl bg-navy-900/70 border border-navy-600 p-3">
              <p className="text-[11px] text-slate-400">Predictions (Scored / Total)</p>
              <p className="text-lg font-extrabold text-white mt-0.5 tabular-nums">
                {overview.stats.scoredPredictions} / {overview.stats.totalPredictions}
              </p>
            </div>
            <div className="rounded-xl bg-navy-900/70 border border-navy-600 p-3">
              <p className="text-[11px] text-slate-400">Blocked Chat Attempts</p>
              <p className="text-lg font-extrabold text-red-300 mt-0.5 tabular-nums">
                {overview.stats.blockedModerationCount}
              </p>
            </div>
          </div>
        )}
      </div>

      {overview && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Users */}
          <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 shadow-card">
            <h2 className="text-sm font-bold text-white mb-3">Users ({overview.users.length})</h2>
            <div className="overflow-x-auto max-h-72 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-navy-600">
                  <tr>
                    <th className="py-2 pr-2">Name</th>
                    <th className="py-2 pr-2">Email</th>
                    <th className="py-2">Role</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-navy-600/60">
                  {overview.users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-2 pr-2 font-medium text-white">{u.name}</td>
                      <td className="py-2 pr-2 text-slate-400">{u.email}</td>
                      <td className="py-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            u.role === 'admin'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-blue-500/20 text-blue-200'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Moderation Log */}
          <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 shadow-card">
            <h2 className="text-sm font-bold text-white mb-3">Chat Moderation Audit</h2>
            {overview.moderationLogs.length === 0 ? (
              <p className="text-xs text-slate-400">No moderation events logged yet.</p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1 text-xs">
                {overview.moderationLogs.map((log) => (
                  <li
                    key={log.id}
                    className={`rounded-xl border p-2.5 ${
                      log.allowed
                        ? 'bg-emerald-500/10 border-emerald-500/30'
                        : 'bg-red-500/10 border-red-500/30'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-semibold text-white">
                        {log.userName} ({log.allowed ? 'ALLOWED' : 'BLOCKED'})
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {log.source} • {formatTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-300 truncate">{log.textPreview}</p>
                    {log.reason && <p className="text-red-300 mt-0.5">{log.reason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
