import { useMemo, useState } from 'react';
import { Activity, Sparkles } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { BallBadge } from '../components/BallBadge';
import { EmptyState } from '../components/EmptyState';
import { formatTime } from '../utils/format';

type BallFilter = 'all' | 'wickets' | 'boundaries' | 'extras' | 'dots';

export function CommentaryPage() {
  const { balls } = useMatch();
  const [filter, setFilter] = useState<BallFilter>('all');

  const filtered = useMemo(() => {
    const rev = [...balls].reverse();
    switch (filter) {
      case 'wickets':
        return rev.filter((b) => b.wicket);
      case 'boundaries':
        return rev.filter((b) => b.runs === 4 || b.runs === 6);
      case 'extras':
        return rev.filter((b) => b.extraType !== null);
      case 'dots':
        return rev.filter((b) => b.isLegal && b.totalRuns === 0 && !b.wicket);
      default:
        return rev;
    }
  }, [balls, filter]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-lg font-extrabold text-white">Ball-by-Ball Commentary</h2>
            <p className="text-xs text-slate-400">
              Live updates arrive automatically over WebSocket without refreshing
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter deliveries">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'wickets', label: 'Wickets' },
                { id: 'boundaries', label: '4s & 6s' },
                { id: 'extras', label: 'Extras' },
                { id: 'dots', label: 'Dots' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition border ${
                  filter === opt.id
                    ? 'bg-electric-600 border-electric-500 text-white'
                    : 'bg-navy-900 border-navy-600 text-slate-300 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Activity className="w-8 h-8" />}
            title="No deliveries match this filter"
            description="Try switching filters or wait for the next live delivery."
          />
        ) : (
          <ul className="space-y-3" aria-live="polite">
            {filtered.map((ball) => (
              <li
                key={ball.seq}
                className={`rounded-xl border p-3.5 flex items-start gap-3 transition ${
                  ball.wicket
                    ? 'bg-red-500/10 border-red-500/40'
                    : ball.runs === 6
                      ? 'bg-purple-500/10 border-purple-500/30'
                      : ball.runs === 4
                        ? 'bg-cyan-500/10 border-cyan-500/30'
                        : 'bg-navy-900/60 border-navy-600/80'
                }`}
              >
                <div className="flex flex-col items-center gap-1 w-12 shrink-0">
                  <span className="text-xs font-bold text-slate-200 tabular-nums">{ball.overLabel}</span>
                  <BallBadge
                    label={ball.eventLabel}
                    wicket={ball.wicket}
                    runs={ball.runs}
                    extraType={ball.extraType}
                    size="sm"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-white">
                      {ball.bowlerName} to {ball.batterName}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      Inn {ball.inningsNumber} • {ball.scoreSnapshot} • {formatTime(ball.createdAt)}
                    </span>
                  </div>
                  <p className="text-sm text-slate-200 mt-1">
                    {ball.commentary ?? 'Generating AI commentary...'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px]">
                    {ball.wicket && (
                      <span className="rounded-md bg-red-500/20 border border-red-400/40 px-2 py-0.5 font-semibold text-red-200">
                        WICKET {ball.dismissalType ? `(${ball.dismissalType})` : ''}
                      </span>
                    )}
                    {ball.extraType === 'WIDE' && (
                      <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-semibold text-amber-200">
                        Wide +{ball.extras}
                      </span>
                    )}
                    {ball.extraType === 'NO_BALL' && (
                      <span className="rounded-md bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-semibold text-amber-200">
                        No-ball +{ball.extras}
                      </span>
                    )}
                    {ball.commentarySource === 'AI' && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 font-medium text-cyan-300">
                        <Sparkles className="w-3 h-3" /> AI commentary
                      </span>
                    )}
                    {ball.commentarySource === 'FALLBACK' && (
                      <span className="rounded-md bg-slate-700/70 px-2 py-0.5 text-slate-300">
                        Factual fallback
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
