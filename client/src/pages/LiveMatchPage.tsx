import { Link } from 'react-router-dom';
import { Activity, ArrowRight, BarChart3, Sparkles } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { BallBadge } from '../components/BallBadge';
import { InningsSummaryCard } from '../components/InningsSummaryCard';
import { CardSkeleton } from '../components/Skeletons';
import { EmptyState } from '../components/EmptyState';
import { formatTime } from '../utils/format';

export function LiveMatchPage() {
  const { balls, summaries, loading, lastPredictionResult } = useMatch();
  const recentBalls = [...balls].reverse().slice(0, 12);

  return (
    <div className="space-y-5">
      {/* Live Prediction Scoring Notification */}
      {lastPredictionResult && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-100 flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            Over <strong>{lastPredictionResult.over}</strong> completed:{' '}
            <strong>{lastPredictionResult.actualRuns} runs</strong> (bucket{' '}
            <strong className="text-cyan-300">{lastPredictionResult.actualBucket}</strong>).{' '}
            {lastPredictionResult.resultsCount} prediction(s) scored.
          </span>
          <Link to="/leaderboard" className="text-xs font-semibold text-cyan-300 hover:underline">
            View leaderboard →
          </Link>
        </div>
      )}

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Link
          to="/ask"
          className="group rounded-2xl bg-navy-800 hover:bg-navy-700 border border-navy-600 p-4 transition flex items-start gap-3"
        >
          <div className="rounded-xl bg-electric-600/20 border border-electric-500/30 p-2.5 text-electric-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white group-hover:text-cyan-300 transition">
              Ask the Match
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Grounded AI answers from live database stats
            </p>
          </div>
        </Link>

        <Link
          to="/scorecard"
          className="group rounded-2xl bg-navy-800 hover:bg-navy-700 border border-navy-600 p-4 transition flex items-start gap-3"
        >
          <div className="rounded-xl bg-cyan-500/15 border border-cyan-400/30 p-2.5 text-cyan-300">
            <Activity className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white group-hover:text-cyan-300 transition">
              Full Scorecard
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Live batting, bowling, extras &amp; fall of wickets
            </p>
          </div>
        </Link>

        <Link
          to="/analytics"
          className="group rounded-2xl bg-navy-800 hover:bg-navy-700 border border-navy-600 p-4 transition flex items-start gap-3"
        >
          <div className="rounded-xl bg-purple-500/15 border border-purple-400/30 p-2.5 text-purple-300">
            <BarChart3 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-white group-hover:text-cyan-300 transition">
              Match Analytics
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Runs per over, run rate &amp; wickets timeline
            </p>
          </div>
        </Link>
      </div>

      {/* AI Innings Summaries (when available) */}
      {summaries.length > 0 && (
        <div className="space-y-3">
          {summaries.map((summary) => (
            <InningsSummaryCard key={`${summary.cycleId}-${summary.inningsNumber}`} summary={summary} />
          ))}
        </div>
      )}

      {/* Recent Ball Events & AI Commentary */}
      <section className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-navy-600">
          <h2 className="text-base font-bold text-white">Recent Deliveries &amp; AI Commentary</h2>
          <Link
            to="/commentary"
            className="inline-flex items-center gap-1 text-xs font-semibold text-electric-400 hover:text-cyan-300 transition"
          >
            All balls
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="p-4 sm:p-5">
          {loading && recentBalls.length === 0 ? (
            <CardSkeleton rows={4} />
          ) : recentBalls.length === 0 ? (
            <EmptyState
              icon={<Activity className="w-8 h-8" />}
              title="Waiting for the next delivery"
              description="The live cricket simulator broadcasts a ball every 3 seconds. New deliveries will appear here automatically."
            />
          ) : (
            <ul className="divide-y divide-navy-600/70" aria-live="polite">
              {recentBalls.map((ball) => (
                <li key={ball.seq} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                  <div className="flex flex-col items-center gap-1 w-12 shrink-0">
                    <span className="text-xs font-bold text-slate-300 tabular-nums">
                      {ball.overLabel}
                    </span>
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
                      <p className="text-sm font-semibold text-white">
                        {ball.bowlerName} to {ball.batterName}
                      </p>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {ball.scoreSnapshot} • {formatTime(ball.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 mt-1">
                      {ball.commentary ?? 'Generating AI commentary...'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 mt-1.5">
                      {ball.commentarySource === 'AI' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2 py-0.5 text-[10px] font-semibold text-cyan-300">
                          <Sparkles className="w-2.5 h-2.5" /> AI
                        </span>
                      )}
                      {ball.commentarySource === 'FALLBACK' && (
                        <span className="rounded-full bg-slate-700/70 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                          Factual Commentary
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 tabular-nums">seq #{ball.seq}</span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
