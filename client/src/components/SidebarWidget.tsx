import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Target, Trophy, ArrowRight } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { useAuth } from '../context/AuthContext';
import { formatShortTime } from '../utils/format';

type SidebarTab = 'predict' | 'leaderboard' | 'chat';

export function SidebarWidget() {
  const [tab, setTab] = useState<SidebarTab>('predict');
  const { scoreboard, leaderboard, chatMessages } = useMatch();
  const { user } = useAuth();

  return (
    <aside className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden flex flex-col">
      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-navy-600 bg-navy-900/60" role="tablist">
        {(
          [
            { id: 'predict', label: 'Predict', icon: Target },
            { id: 'leaderboard', label: 'Ranks', icon: Trophy },
            { id: 'chat', label: 'Chat', icon: MessageSquare },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1.5 py-3 text-xs font-semibold transition border-b-2 ${
              tab === id
                ? 'border-electric-500 text-white bg-navy-800/80'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="p-4 flex-1">
        {tab === 'predict' && (
          <div className="space-y-3">
            <div className="rounded-xl bg-navy-900/70 border border-navy-600 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-400">
                Upcoming Over
              </p>
              <p className="text-2xl font-extrabold text-white mt-0.5 tabular-nums">
                {scoreboard?.nextPredictableOver
                  ? `Over ${scoreboard.nextPredictableOver}`
                  : 'Waiting'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                Predict runs: <strong className="text-slate-200">0-5</strong>,{' '}
                <strong className="text-slate-200">6-10</strong>, or{' '}
                <strong className="text-slate-200">11+</strong>
              </p>
            </div>
            <div className="text-xs text-slate-400 space-y-1">
              <p>• Exact bucket: <span className="text-emerald-300 font-semibold">+10 pts</span></p>
              <p>• Adjacent bucket: <span className="text-cyan-300 font-semibold">+3 pts</span></p>
              <p>• Locks instantly when the first ball of the over is bowled.</p>
            </div>
            <Link
              to={user ? '/predictions' : '/login'}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-electric-600 hover:bg-blue-500 px-4 py-2.5 text-sm font-semibold text-white transition"
            >
              {user ? 'Open Predictions' : 'Sign in to Predict'}
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        )}

        {tab === 'leaderboard' && (
          <div className="space-y-2.5">
            {leaderboard.length === 0 ? (
              <p className="text-sm text-slate-400 text-center py-6">
                No prediction points scored yet. Submit a prediction to claim #1!
              </p>
            ) : (
              <ul className="space-y-2">
                {leaderboard.slice(0, 5).map((entry) => (
                  <li
                    key={entry.userId}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm border ${
                      entry.userId === user?.id
                        ? 'bg-electric-600/20 border-electric-500/40'
                        : 'bg-navy-900/60 border-navy-600/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-6 h-6 rounded-full bg-navy-700 text-xs font-bold text-cyan-300 flex items-center justify-center shrink-0">
                        {entry.rank}
                      </span>
                      <span className="truncate font-medium text-white">{entry.name}</span>
                    </div>
                    <span className="font-bold text-cyan-300 tabular-nums shrink-0">
                      {entry.points} pts
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Link
              to="/leaderboard"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-navy-700 hover:bg-navy-600 px-4 py-2 text-xs font-semibold text-slate-100 transition"
            >
              View Full Leaderboard
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}

        {tab === 'chat' && (
          <div className="space-y-3">
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {chatMessages.length === 0 ? (
                <p className="text-sm text-slate-400 text-center py-6">
                  No fan messages yet. Start the conversation!
                </p>
              ) : (
                chatMessages.slice(-8).map((msg) => (
                  <div
                    key={msg.id}
                    className="rounded-xl bg-navy-900/60 border border-navy-600/60 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-semibold text-cyan-300 truncate">{msg.userName}</span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {formatShortTime(msg.createdAt)}
                      </span>
                    </div>
                    <p className="text-slate-200 break-words">{msg.text}</p>
                  </div>
                ))
              )}
            </div>
            <Link
              to="/chat"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-electric-600 hover:bg-blue-500 px-4 py-2.5 text-xs font-semibold text-white transition"
            >
              Join Live Fan Chat
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        )}
      </div>
    </aside>
  );
}
