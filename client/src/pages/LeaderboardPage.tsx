import { Trophy, RefreshCw } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { useAuth } from '../context/AuthContext';
import { EmptyState } from '../components/EmptyState';

export function LeaderboardPage() {
  const { leaderboard, refreshLeaderboard } = useMatch();
  const { user } = useAuth();
  const myEntry = user ? leaderboard.find((e) => e.userId === user.id) : null;

  return (
    <div className="space-y-4">
      {myEntry && (
        <div className="rounded-2xl bg-gradient-to-r from-electric-600/25 to-cyan-500/15 border border-electric-500/40 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">Your Rank</p>
            <p className="text-2xl font-extrabold text-white tabular-nums">
              #{myEntry.rank} • {myEntry.points} pts
            </p>
          </div>
          <div className="text-right text-xs text-slate-200 tabular-nums">
            <p>Correct: <strong>{myEntry.correctPredictions}</strong> / {myEntry.totalPredictions}</p>
            <p>Accuracy: <strong>{myEntry.accuracy.toFixed(1)}%</strong></p>
          </div>
        </div>
      )}

      <section className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-navy-600 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-base font-bold text-white">Prediction Leaderboard</h2>
          </div>
          <button
            type="button"
            onClick={() => void refreshLeaderboard()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-navy-700 hover:bg-navy-600 px-3 py-1.5 text-xs font-semibold text-slate-200 transition"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {leaderboard.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Trophy className="w-8 h-8" />}
              title="No rankings yet"
              description="Leaderboard rankings update automatically as soon as overs finish and predictions are scored."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-navy-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Rank</th>
                  <th className="px-4 py-2.5">Fan</th>
                  <th className="px-3 py-2.5 text-right">Points</th>
                  <th className="px-3 py-2.5 text-right">Correct</th>
                  <th className="px-3 py-2.5 text-right">Total</th>
                  <th className="px-4 py-2.5 text-right">Accuracy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-navy-600/60">
                {leaderboard.map((entry) => (
                  <tr
                    key={entry.userId}
                    className={
                      entry.userId === user?.id
                        ? 'bg-electric-600/15'
                        : 'hover:bg-navy-700/40 transition'
                    }
                  >
                    <td className="px-4 py-3 font-extrabold tabular-nums">
                      <span
                        className={`inline-flex w-7 h-7 items-center justify-center rounded-full text-xs ${
                          entry.rank === 1
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : entry.rank === 2
                              ? 'bg-slate-300/20 text-slate-200 border border-slate-300/30'
                              : entry.rank === 3
                                ? 'bg-orange-400/20 text-orange-300 border border-orange-400/30'
                                : 'bg-navy-900 text-slate-300'
                        }`}
                      >
                        {entry.rank}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-semibold text-white">
                      {entry.name}
                      {entry.userId === user?.id && (
                        <span className="ml-2 rounded bg-electric-600/30 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-extrabold text-cyan-300 tabular-nums">
                      {entry.points}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-200 tabular-nums">
                      {entry.correctPredictions}
                    </td>
                    <td className="px-3 py-3 text-right text-slate-400 tabular-nums">
                      {entry.totalPredictions}
                    </td>
                    <td className="px-4 py-3 text-right text-slate-200 tabular-nums">
                      {entry.accuracy.toFixed(1)}%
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
