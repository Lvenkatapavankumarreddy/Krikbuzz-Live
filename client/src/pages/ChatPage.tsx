import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useMatch } from '../context/MatchContext';
import { api, ApiError } from '../services/api';
import { EmptyState, ErrorBanner } from '../components/EmptyState';
import { formatTime } from '../utils/format';

export function ChatPage() {
  const { user } = useAuth();
  const { matchId, chatMessages, appendLocalChat } = useMatch();
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user) return;
    setError(null);
    setSending(true);
    try {
      const res = await api.postChatMessage(matchId, trimmed);
      appendLocalChat(res.message);
      setText('');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 429) {
          setError('Rate limit reached: maximum 5 messages every 10 seconds.');
        } else if (err.status === 422) {
          setError(err.message);
        } else {
          setError(err.message);
        }
      } else {
        setError('Could not send message. Please try again.');
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-2xl bg-navy-800 border border-navy-600 shadow-card overflow-hidden flex flex-col h-[560px]">
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-navy-600 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-5 h-5 text-electric-400" />
          <div>
            <h2 className="text-base font-bold text-white">Live Fan Chat</h2>
            <p className="text-[11px] text-slate-400">
              AI-moderated • Max 5 messages per 10 seconds
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-[10px] font-semibold text-emerald-300">
          <ShieldCheck className="w-3 h-3" />
          AI Moderated
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5" aria-live="polite">
        {chatMessages.length === 0 ? (
          <EmptyState
            icon={<MessageSquare className="w-8 h-8" />}
            title="No messages yet"
            description="Be the first fan to cheer on your team in this live match room."
          />
        ) : (
          chatMessages.map((msg) => {
            const mine = msg.userId === user?.id;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2 border text-sm ${
                    mine
                      ? 'bg-electric-600/25 border-electric-500/40 text-white'
                      : 'bg-navy-900/80 border-navy-600 text-slate-100'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className={`text-[11px] font-bold ${mine ? 'text-cyan-200' : 'text-cyan-400'}`}>
                      {msg.userName}
                    </span>
                    <span className="text-[10px] text-slate-500 tabular-nums">
                      {formatTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="break-words whitespace-pre-wrap">{msg.text}</p>
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      {/* Error banner */}
      {error && (
        <div className="px-4 pb-2">
          <ErrorBanner message={error} />
        </div>
      )}

      {/* Composer */}
      <div className="p-3 sm:p-4 border-t border-navy-600 bg-navy-900/60">
        {user ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
            <label htmlFor="chat-input" className="sr-only">
              Chat message
            </label>
            <input
              id="chat-input"
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={300}
              placeholder="Share your reaction to the match..."
              className="flex-1 rounded-xl bg-navy-800 border border-navy-600 focus:border-electric-500 focus:outline-none px-3.5 py-2.5 text-sm text-white placeholder-slate-500"
            />
            <span className="hidden sm:inline text-[11px] text-slate-500 tabular-nums">
              {text.length}/300
            </span>
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-electric-600 hover:bg-blue-500 disabled:opacity-50 px-4 py-2.5 text-sm font-semibold text-white transition shrink-0"
            >
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">{sending ? 'Sending...' : 'Send'}</span>
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-300">
            <span>Log in to join the live fan chat.</span>
            <div className="flex gap-2">
              <Link
                to="/login"
                className="rounded-xl bg-electric-600 hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white transition"
              >
                Log in
              </Link>
              <Link
                to="/signup"
                className="rounded-xl bg-navy-700 hover:bg-navy-600 px-4 py-2 text-xs font-semibold text-slate-100 transition"
              >
                Sign up
              </Link>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
