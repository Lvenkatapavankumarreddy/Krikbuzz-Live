import { useMatch } from '../context/MatchContext';
import { TeamBadge } from './TeamBadge';
import { BallBadge } from './BallBadge';
import { ScoreboardSkeleton } from './Skeletons';
import { ErrorBanner } from './EmptyState';
import { formatTime } from '../utils/format';

export function ScoreboardHeader() {
  const { match, scoreboard, loading, error, lastUpdated, connectionState, refreshMatch } = useMatch();

  if (loading && !scoreboard) {
    return <ScoreboardSkeleton />;
  }

  if (error && !scoreboard) {
    return <ErrorBanner message={error} onRetry={() => void refreshMatch()} />;
  }

  if (!match || !scoreboard) return null;

  return (
    <section
      aria-label="Live scoreboard"
      className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-navy-800 via-navy-800 to-navy-700 border border-navy-600 shadow-card"
    >
      {/* Subtle electric stadium accent bar */}
      <div className="h-1 w-full bg-gradient-to-r from-electric-600 via-electric-500 to-blue-400" />

      <div className="p-4 sm:p-6">
        {/* Top Row: Teams, Format, LIVE Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center -space-x-2">
              <TeamBadge code={match.team1Code} size="sm" />
              <TeamBadge code={match.team2Code} size="sm" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                {match.team1.toUpperCase()} vs {match.team2.toUpperCase()}
              </h1>
              <p className="text-xs text-slate-400 truncate">
                {match.format} Match • Innings {scoreboard.inningsNumber} • Cycle #{scoreboard.cycleId} • {match.venue}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600/20 border border-red-500/50 px-3 py-1 text-xs font-extrabold tracking-wider text-red-300">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              LIVE
            </span>
          </div>
        </div>

        {/* Main Score Row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 flex items-center gap-4">
            <TeamBadge code={scoreboard.battingTeamCode} size="lg" />
            <div>
              <div className="flex items-baseline gap-2.5">
                <span className="text-sm font-bold uppercase tracking-wider text-electric-400">
                  {scoreboard.battingTeamCode}
                </span>
                <span
                  className="text-4xl sm:text-5xl font-extrabold tracking-tight text-white tabular-nums"
                  aria-live="polite"
                >
                  {scoreboard.runs}/{scoreboard.wickets}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-300 mt-0.5 tabular-nums">
                <span className="font-semibold text-white">{scoreboard.overs} ov</span>
                <span>
                  CRR: <strong className="text-cyan-300">{scoreboard.runRate.toFixed(2)}</strong>
                </span>
                {scoreboard.target !== null && (
                  <span>
                    Target: <strong className="text-amber-300">{scoreboard.target}</strong>
                  </span>
                )}
                {scoreboard.requiredRunRate !== null && scoreboard.target !== null && (
                  <span>
                    RRR: <strong className="text-amber-300">{scoreboard.requiredRunRate.toFixed(2)}</strong>
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Current Batters & Bowler */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl bg-navy-900/70 border border-navy-600/80 px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-cyan-400 mb-0.5">
                Batter {scoreboard.striker?.onStrike ? '• On Strike' : ''}
              </p>
              <p className="text-sm font-bold text-white truncate">
                {scoreboard.striker?.name ?? '—'}
              </p>
              <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                {scoreboard.striker ? (
                  <>
                    <strong className="text-white">{scoreboard.striker.runs}</strong> ({scoreboard.striker.balls}) • SR {scoreboard.striker.strikeRate.toFixed(1)}
                  </>
                ) : (
                  'Waiting'
                )}
              </p>
            </div>

            <div className="rounded-xl bg-navy-900/70 border border-navy-600/80 px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">
                Non-Striker
              </p>
              <p className="text-sm font-bold text-white truncate">
                {scoreboard.nonStriker?.name ?? '—'}
              </p>
              <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                {scoreboard.nonStriker ? (
                  <>
                    <strong className="text-white">{scoreboard.nonStriker.runs}</strong> ({scoreboard.nonStriker.balls}) • SR {scoreboard.nonStriker.strikeRate.toFixed(1)}
                  </>
                ) : (
                  'Waiting'
                )}
              </p>
            </div>

            <div className="rounded-xl bg-navy-900/70 border border-navy-600/80 px-3.5 py-2.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-400 mb-0.5">
                Bowler
              </p>
              <p className="text-sm font-bold text-white truncate">
                {scoreboard.currentBowler?.name ?? '—'}
              </p>
              <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                {scoreboard.currentBowler ? (
                  <>
                    <strong className="text-white">
                      {scoreboard.currentBowler.wickets}/{scoreboard.currentBowler.runsConceded}
                    </strong>{' '}
                    ({scoreboard.currentBowler.overs}) • Econ {scoreboard.currentBowler.economy.toFixed(1)}
                  </>
                ) : (
                  'Waiting'
                )}
              </p>
            </div>
          </div>
        </div>

        {/* Status banner + Chase info + Last 6 balls */}
        <div className="mt-4 pt-3.5 border-t border-navy-600/80 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {scoreboard.firstInningsScore && (
              <span className="rounded-lg bg-navy-900/80 border border-navy-600 px-2.5 py-1 text-slate-300 tabular-nums">
                {scoreboard.firstInningsScore.battingTeamCode}: {scoreboard.firstInningsScore.runs}/{scoreboard.firstInningsScore.wickets} ({scoreboard.firstInningsScore.overs})
              </span>
            )}
            {scoreboard.target !== null && scoreboard.requiredRuns !== null && scoreboard.ballsRemaining !== null && (
              <span className="rounded-lg bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 font-medium text-amber-200 tabular-nums">
                Need {scoreboard.requiredRuns} off {scoreboard.ballsRemaining} balls
              </span>
            )}
            {scoreboard.resultText && (
              <span className="rounded-lg bg-cyan-500/15 border border-cyan-500/30 px-2.5 py-1 font-semibold text-cyan-200">
                {scoreboard.resultText}
              </span>
            )}
            {connectionState === 'offline' && lastUpdated && (
              <span className="rounded-lg bg-red-500/15 border border-red-500/30 px-2.5 py-1 text-red-200">
                Cached • Updated {formatTime(lastUpdated)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 shrink-0 mr-1">
              Last 6 balls
            </span>
            {scoreboard.lastSixBalls.length === 0 ? (
              <span className="text-xs text-slate-500">Waiting for first delivery...</span>
            ) : (
              scoreboard.lastSixBalls.map((b) => (
                <BallBadge
                  key={b.seq}
                  label={b.label}
                  wicket={b.wicket}
                  runs={b.runs}
                  extraType={b.extraType}
                  size="sm"
                />
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
