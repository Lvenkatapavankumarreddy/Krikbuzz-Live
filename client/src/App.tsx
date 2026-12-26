import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { MatchProvider } from './context/MatchContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { ScoreboardHeader } from './components/ScoreboardHeader';
import { SidebarWidget } from './components/SidebarWidget';
import { LiveMatchPage } from './pages/LiveMatchPage';
import { CommentaryPage } from './pages/CommentaryPage';
import { ScorecardPage } from './pages/ScorecardPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { PredictionsPage } from './pages/PredictionsPage';
import { LeaderboardPage } from './pages/LeaderboardPage';
import { ChatPage } from './pages/ChatPage';
import { AskMatchPage } from './pages/AskMatchPage';
import { LoginPage } from './pages/LoginPage';
import { SignupPage } from './pages/SignupPage';
import { AdminDashboardPage } from './pages/AdminDashboardPage';

function AppShell() {
  const location = useLocation();
  const isAuthPage = location.pathname === '/login' || location.pathname === '/signup';
  const isAdminPage = location.pathname === '/admin';

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      <main className="flex-1 mx-auto w-full max-w-7xl px-3 sm:px-6 py-4 sm:py-6 space-y-5">
        {!isAuthPage && !isAdminPage && <ScoreboardHeader />}

        <div className={isAuthPage || isAdminPage ? '' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'}>
          <div className={isAuthPage || isAdminPage ? '' : 'lg:col-span-8 min-w-0'}>
            <Routes>
              <Route path="/" element={<LiveMatchPage />} />
              <Route path="/commentary" element={<CommentaryPage />} />
              <Route path="/scorecard" element={<ScorecardPage />} />
              <Route path="/analytics" element={<AnalyticsPage />} />
              <Route path="/predictions" element={<PredictionsPage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/chat" element={<ChatPage />} />
              <Route path="/ask" element={<AskMatchPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/admin" element={<AdminDashboardPage />} />
            </Routes>
          </div>

          {!isAuthPage && !isAdminPage && (
            <div className="lg:col-span-4 lg:sticky lg:top-28">
              <SidebarWidget />
            </div>
          )}
        </div>
      </main>

      <footer className="border-t border-navy-600/80 py-4 text-center text-xs text-slate-500">
        Krikbuzz Live • Real-Time AI-Powered Cricket Match Centre
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <MatchProvider>
            <AppShell />
          </MatchProvider>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
