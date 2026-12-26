import { useState } from 'react';
import { NavLink, Link } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Bell,
  BellOff,
  ClipboardList,
  LogOut,
  Menu,
  MessageSquare,
  Radio,
  Shield,
  Sparkles,
  Target,
  Trophy,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { LiveConnectionPill } from './LiveConnectionPill';

const NAV_ITEMS = [
  { to: '/', label: 'Live', icon: Radio, end: true },
  { to: '/commentary', label: 'Commentary', icon: Activity },
  { to: '/scorecard', label: 'Scorecard', icon: ClipboardList },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/predictions', label: 'Predict', icon: Target },
  { to: '/leaderboard', label: 'Leaderboard', icon: Trophy },
  { to: '/chat', label: 'Fan Chat', icon: MessageSquare },
  { to: '/ask', label: 'Ask AI', icon: Sparkles },
];

export function Navbar() {
  const { user, isAdmin, logout } = useAuth();
  const { connectionState, notifications } = useMatch();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 border-b border-navy-600/80 bg-navy-900/90 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-3 sm:px-6">
        <div className="flex h-16 items-center justify-between gap-3">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
            <img src="/favicon.svg" alt="" className="h-9 w-9 rounded-xl shadow-sm group-hover:scale-105 transition" />
            <div>
              <span className="block text-base font-extrabold tracking-tight text-white leading-none">
                KRIKBUZZ <span className="text-electric-400">LIVE</span>
              </span>
              <span className="hidden sm:block text-[10px] text-slate-400 mt-0.5">
                AI-powered live cricket centre
              </span>
            </div>
          </Link>

          {/* Desktop Primary Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            <LiveConnectionPill state={connectionState} />

            {notifications.supported && (
              <button
                type="button"
                onClick={() => void notifications.toggle()}
                title={notifications.enabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
                aria-label={notifications.enabled ? 'Disable wicket alerts' : 'Enable wicket alerts'}
                className={`hidden sm:inline-flex items-center justify-center rounded-xl border p-2 transition ${
                  notifications.enabled
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-300'
                    : 'bg-navy-800 border-navy-600 text-slate-300 hover:text-white'
                }`}
              >
                {notifications.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
              </button>
            )}

            {user ? (
              <div className="hidden md:flex items-center gap-2">
                {isAdmin && (
                  <NavLink
                    to="/admin"
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? 'bg-amber-500/20 border-amber-400/60 text-amber-200'
                          : 'bg-navy-800 border-navy-600 text-amber-300 hover:bg-navy-700'
                      }`
                    }
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Admin
                  </NavLink>
                )}
                <div className="inline-flex items-center gap-2 rounded-xl bg-navy-800 border border-navy-600 px-3 py-1.5 text-xs text-slate-200">
                  <UserIcon className="w-3.5 h-3.5 text-electric-400" />
                  <span className="max-w-[110px] truncate font-medium">{user.name}</span>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Log out"
                  className="inline-flex items-center justify-center rounded-xl bg-navy-800 hover:bg-red-500/20 border border-navy-600 hover:border-red-500/40 p-2 text-slate-300 hover:text-red-200 transition"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-xl border border-navy-600 bg-navy-800 hover:bg-navy-700 px-3.5 py-1.5 text-xs font-semibold text-slate-100 transition"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  className="rounded-xl bg-electric-600 hover:bg-blue-500 px-3.5 py-1.5 text-xs font-semibold text-white transition"
                >
                  Sign up
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              aria-expanded={menuOpen}
              className="md:hidden inline-flex items-center justify-center rounded-xl bg-navy-800 border border-navy-600 p-2 text-slate-200"
            >
              {menuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Desktop Tab Bar */}
        <nav aria-label="Match sections" className="hidden md:flex items-center gap-1 overflow-x-auto pb-2.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition ${
                  isActive
                    ? 'bg-electric-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`
              }
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="md:hidden border-t border-navy-600 bg-navy-900 px-4 py-3 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMenuOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-electric-600 text-white'
                      : 'bg-navy-800 text-slate-200 hover:bg-navy-700'
                  }`
                }
              >
                <Icon className="w-4 h-4" />
                {label}
              </NavLink>
            ))}
          </div>

          <div className="pt-2 border-t border-navy-600 flex flex-wrap items-center justify-between gap-2">
            {user ? (
              <>
                <span className="text-xs text-slate-300">
                  Signed in as <strong className="text-white">{user.name}</strong> ({user.role})
                </span>
                <div className="flex items-center gap-2">
                  {isAdmin && (
                    <Link
                      to="/admin"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg bg-amber-500/20 border border-amber-400/50 px-3 py-1.5 text-xs font-semibold text-amber-200"
                    >
                      Admin
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      logout();
                      setMenuOpen(false);
                    }}
                    className="rounded-lg bg-red-500/20 border border-red-400/40 px-3 py-1.5 text-xs font-semibold text-red-200"
                  >
                    Logout
                  </button>
                </div>
              </>
            ) : (
              <div className="flex w-full gap-2">
                <Link
                  to="/login"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center rounded-xl border border-navy-600 bg-navy-800 py-2 text-sm font-semibold text-white"
                >
                  Log in
                </Link>
                <Link
                  to="/signup"
                  onClick={() => setMenuOpen(false)}
                  className="flex-1 text-center rounded-xl bg-electric-600 py-2 text-sm font-semibold text-white"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
