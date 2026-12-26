import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ClipboardList } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { api } from '../services/api';
import { loadScorecardCache, saveScorecardCache } from '../services/offlineCache';
import { CardSkeleton } from '../components/Skeletons';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { TeamBadge } from '../components/TeamBadge';
import type { ScorecardResponse } from '../types';

export function ScorecardPage() {
  const { matchId, scoreboard } = useMatch();
  const [scorecard, setScorecard] = useState<ScorecardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeInnings, setActiveInnings] = useState<number>(1);

  const fetchScorecard = useCallback(async () => {
    setError(null);
    try {
      const data = await api.getScorecard(matchId);
      setScorecard(data);
      saveScorecardCache(data);
      if (data.innings.length > 0) {
        const latest = data.innings[data.innings.length - 1]!.inningsNumber;
        setActiveInnings((prev) =>
          data.innings.some((i) => i.inningsNumber === prev) ? prev : latest,
        );
      }
    } catch (err) {
      const cached = loadScorecardCache();
      if (cached.scorecard) {
        setScorecard(cached.scorecard);
      }
      setError(err instanceof Error ? err.message : 'Unable to load scorecard');
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void fetchScorecard();
  }, [fetchScorecard, scoreboard?.latestSeq]);

  if (loading && !scorecard) {
    return <CardSkeleton rows={6} />;
  }

  if (error && !scorecard) {
    return <ErrorBanner message={error} onRetry={() => void fetchScorecard()} />;
  }

  if (!scorecard || scorecard.innings.length === 0) {
    return (
      <EmptyState
        icon={<ClipboardList className="w-8 h-8" />}
        title="No scorecard data yet"
        description="Once the first ball is bowled, full batting and bowling scorecards will appear here."
      />
    );
  }

  const current =
    scorecard.innings.find((i) => i.inningsNumber === activeInnings) ?? scorecard.innings[0]!;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {scorecard.innings.map((inn) => (
            <button
              key={inn.inningsId}
              type="button"
              onClick={() => setActiveInnings(inn.inningsNumber)}
              className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                activeInnings === inn.inningsNumber
                  ? 'bg-electric-600 border-electric-500 text-white'
                  : 'bg-navy-800 border-navy-600 text-slate-300 hover:text-white'
              }`}
            >
              <TeamBadge code={inn.battingTeamCode} size="sm" />
              <span>
                {inn.battingTeamCode} {inn.totalRuns}/{inn.wickets} ({inn.overs})
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => void fetchScorecard()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-navy-800 hover:bg-navy-700 border border-navy-600 px-3 py-2 text-xs font-semibold text-slate-200 transition"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh
        </button>
      </div>

      {/* Batting Table */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-navy-600 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">
            {current.battingTeam} Batting
          </h2>
          <span className="text-sm font-extrabold text-cyan-300 tabular-nums">
            {current.totalRuns}/{current.wickets} ({current.overs} ov)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-900/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Batter</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 text-right font-semibold">R</th>
                <th className="px-3 py-2.5 text-right font-semibold">B</th>
                <th className="px-3 py-2.5 text-right font-semibold">4s</th>
                <th className="px-3 py-2.5 text-right font-semibold">6s</th>
                <th className="px-4 py-2.5 text-right font-semibold">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-600/60">
              {current.batters.map((b) => (
                <tr key={b.id} className="hover:bg-navy-700/40 transition">
                  <td className="px-4 py-2.5 font-semibold text-white whitespace-nowrap">
                    {b.name}
                    {b.onStrike && !b.isOut && <span className="text-cyan-400 ml-1">*</span>}
                  </td>
                  <td className="px-3 py-2.5 text-xs text-slate-400 max-w-[200px] truncate">
                    {b.dismissal}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-white tabular-nums">{b.runs}</td>
                  <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">{b.balls}</td>
                  <td className="px-3 py-2.5 text-right text-cyan-300 tabular-nums">{b.fours}</td>
                  <td className="px-3 py-2.5 text-right text-purple-300 tabular-nums">{b.sixes}</td>
                  <td className="px-4 py-2.5 text-right text-slate-300 tabular-nums">
                    {b.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-navy-900/50 border-t border-navy-600 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300 tabular-nums">
          <span>
            Extras: <strong className="text-white">{current.extras.total}</strong> (w{' '}
            {current.extras.wides}, nb {current.extras.noBalls})
          </span>
          <span>
            Total: <strong className="text-white">{current.totalRuns}/{current.wickets}</strong> ({current.overs} overs, RR {current.runRate.toFixed(2)})
          </span>
        </div>
      </section>

      {/* Bowling Table */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-navy-600">
          <h2 className="text-base font-bold text-white">{current.bowlingTeam} Bowling</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-navy-900/70 text-[11px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Bowler</th>
                <th className="px-3 py-2.5 text-right font-semibold">O</th>
                <th className="px-3 py-2.5 text-right font-semibold">R</th>
                <th className="px-3 py-2.5 text-right font-semibold">W</th>
                <th className="px-3 py-2.5 text-right font-semibold">WD</th>
                <th className="px-3 py-2.5 text-right font-semibold">NB</th>
                <th className="px-4 py-2.5 text-right font-semibold">Econ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy-600/60">
              {current.bowlers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-6 text-center text-slate-400">
                    No overs bowled yet.
                  </td>
                </tr>
              ) : (
                current.bowlers.map((bw) => (
                  <tr key={bw.id} className="hover:bg-navy-700/40 transition">
                    <td className="px-4 py-2.5 font-semibold text-white whitespace-nowrap">
                      {bw.name}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">{bw.overs}</td>
                    <td className="px-3 py-2.5 text-right text-slate-300 tabular-nums">
                      {bw.runsConceded}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-red-300 tabular-nums">
                      {bw.wickets}
                    </td>
                    <td className="px-3 py-2.5 text-right text-slate-400 tabular-nums">{bw.wides}</td>
                    <td className="px-3 py-2.5 text-right text-slate-400 tabular-nums">{bw.noBalls}</td>
                    <td className="px-4 py-2.5 text-right text-cyan-300 tabular-nums">
                      {bw.economy.toFixed(2)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Fall of Wickets */}
      {current.fallOfWickets.length > 0 && (
        <section className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card">
          <h3 className="text-sm font-bold text-white mb-3">Fall of Wickets</h3>
          <div className="flex flex-wrap gap-2">
            {current.fallOfWickets.map((fow) => (
              <span
                key={fow.wicketNumber}
                className="rounded-lg bg-navy-900 border border-navy-600 px-2.5 py-1 text-xs text-slate-200 tabular-nums"
              >
                <strong className="text-red-300">{fow.score}</strong> ({fow.batterName}, {fow.overLabel})
              </span>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
