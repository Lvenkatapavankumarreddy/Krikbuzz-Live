import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, Target } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { api, ApiError } from '../services/api';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import type { PredictionRecord } from '../types';

const BUCKETS = [
  { value: '0-5', label: '0-5 runs', desc: 'Quiet / tight over' },
  { value: '6-10', label: '6-10 runs', desc: 'Balanced over' },
  { value: '11+', label: '11+ runs', desc: 'Big / explosive over' },
] as const;

export function PredictionsPage() {
  const { user } = useAuth();
  const { matchId, scoreboard, lastPredictionResult, refreshLeaderboard } = useMatch();
  const [predictions, setPredictions] = useState<PredictionRecord[]>([]);
  const [selectedBucket, setSelectedBucket] = useState<'0-5' | '6-10' | '11+'>('6-10');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const upcomingOver = scoreboard?.nextPredictableOver ?? null;
  const currentInnings = scoreboard?.inningsNumber ?? 1;

  const loadMyPredictions = useCallback(async () => {
    if (!user) return;
    try {
      const res = await api.getMyPredictions(matchId);
      setPredictions(res.predictions);
    } catch {
      // Non-fatal
    }
  }, [matchId, user]);

  useEffect(() => {
    void loadMyPredictions();
  }, [loadMyPredictions, lastPredictionResult?.timestamp, scoreboard?.cycleId]);

  const existingForUpcoming =
    upcomingOver !== null
      ? predictions.find((p) => p.innings === currentInnings && p.over === upcomingOver)
      : null;

  const handleSubmit = async () => {
    if (!user || upcomingOver === null) return;
    setError(null);
    setSuccess(null);
    setSubmitting(true);
    try {
      const res = await api.submitPrediction(matchId, {
        innings: currentInnings,
        over: upcomingOver,
        bucket: selectedBucket,
      });
      setPredictions((prev) => [res.prediction, ...prev]);
      setSuccess(`Prediction locked in: ${selectedBucket} runs for Innings ${currentInnings}, Over ${upcomingOver}!`);
      await refreshLeaderboard();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Unable to submit prediction. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) {
    return (
      <EmptyState
        icon={<Lock className="w-8 h-8" />}
        title="Sign in to make predictions"
        description="Predict total runs in the upcoming over to earn points and climb the live fan leaderboard."
        action={
          <div className="flex gap-2">
            <Link
              to="/login"
              className="rounded-xl bg-electric-600 hover:bg-blue-500 px-5 py-2 text-sm font-semibold text-white transition"
            >
              Log in
            </Link>
            <Link
              to="/signup"
              className="rounded-xl bg-navy-700 hover:bg-navy-600 px-5 py-2 text-sm font-semibold text-slate-100 transition"
            >
              Sign up
            </Link>
          </div>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <Target className="w-5 h-5 text-electric-400" />
            <div>
              <h2 className="text-lg font-extrabold text-white">Next-Over Run Prediction</h2>
              <p className="text-xs text-slate-400">
                10 pts exact bucket • 3 pts adjacent bucket • 0 pts otherwise (0-5 → 6-10 → 11+)
              </p>
            </div>
          </div>
          <span className="rounded-full bg-cyan-500/15 border border-cyan-400/40 px-3 py-1 text-xs font-bold text-cyan-200 tabular-nums">
            {upcomingOver !== null
              ? `Innings ${currentInnings} • Over ${upcomingOver}`
              : 'Innings Ending'}
          </span>
        </div>

        {error && <div className="mb-3"><ErrorBanner message={error} /></div>}
        {success && (
          <div
            role="status"
            className="mb-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200 flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {upcomingOver === null ? (
          <p className="text-sm text-slate-400">
            No upcoming over available for prediction in this innings. Wait for the next innings to begin.
          </p>
        ) : existingForUpcoming ? (
          <div className="rounded-xl bg-navy-900/70 border border-cyan-500/40 p-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs text-slate-400">
                Your prediction for Innings {currentInnings}, Over {upcomingOver}
              </p>
              <p className="text-xl font-extrabold text-cyan-300 mt-0.5">
                {existingForUpcoming.bucket} runs
              </p>
            </div>
            <span className="rounded-full bg-amber-500/15 border border-amber-400/40 px-3 py-1 text-xs font-bold text-amber-200">
              {existingForUpcoming.status}
            </span>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Prediction bucket">
              {BUCKETS.map((b) => (
                <button
                  key={b.value}
                  type="button"
                  role="radio"
                  aria-checked={selectedBucket === b.value}
                  onClick={() => setSelectedBucket(b.value)}
                  className={`rounded-xl border p-4 text-left transition ${
                    selectedBucket === b.value
                      ? 'bg-electric-600/20 border-electric-400 ring-1 ring-electric-400/50 text-white'
                      : 'bg-navy-900/60 border-navy-600 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  <p className="text-lg font-extrabold">{b.label}</p>
                  <p className="text-xs text-slate-400 mt-0.5">{b.desc}</p>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="w-full sm:w-auto rounded-xl bg-electric-600 hover:bg-blue-500 disabled:opacity-50 px-6 py-3 text-sm font-bold text-white transition"
            >
              {submitting ? 'Submitting...' : `Lock Prediction (${selectedBucket})`}
            </button>
          </div>
        )}
      </section>

      {/* Prediction History */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-5 shadow-card">
        <h3 className="text-base font-bold text-white mb-3">Your Predictions (Current Cycle)</h3>
        {predictions.length === 0 ? (
          <p className="text-sm text-slate-400">You haven&apos;t submitted any predictions in this cycle yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-navy-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-3 py-2">Inn</th>
                  <th className="px-3 py-2">Over</th>
                  <th className="px-3 py-2">Predicted</th>
                  <th className="px-3 py-2">Actual</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Points</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-600/60">
                {predictions.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2.5 tabular-nums">{p.innings}</td>
                    <td className="px-3 py-2.5 font-semibold text-white tabular-nums">{p.over}</td>
                    <td className="px-3 py-2.5 text-cyan-300 font-semibold">{p.bucket}</td>
                    <td className="px-3 py-2.5 text-slate-300 tabular-nums">
                      {p.actualBucket ? `${p.actualBucket} (${p.actualRuns ?? 0})` : '—'}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          p.status === 'SCORED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-white tabular-nums">
                      {p.status === 'SCORED' ? `+${p.points}` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
