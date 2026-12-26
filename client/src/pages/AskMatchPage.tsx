import { useState, type FormEvent } from 'react';
import { Sparkles, Send, ShieldCheck } from 'lucide-react';
import { useMatch } from '../context/MatchContext';
import { api, ApiError } from '../services/api';
import { VoiceAskButton } from '../components/VoiceAskButton';
import { ErrorBanner } from '../components/EmptyState';

const SUGGESTED_QUESTIONS = [
  'Who is the top scorer?',
  'What is the current run rate?',
  'How many wickets have fallen?',
  'Who is the most economical bowler?',
  'How many boundaries have been hit?',
  'What happened in the last over?',
  'What is the current score?',
  'Who scored the most sixes?',
];

interface QAItem {
  question: string;
  answer: string;
  source?: string;
}

export function AskMatchPage() {
  const { matchId } = useMatch();
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<QAItem[]>([]);

  const submitQuestion = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setError(null);
    setLoading(true);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [{ question: trimmed, answer: res.answer, source: res.source }, ...prev]);
      setQuestion('');
    } catch (err) {
      if (err instanceof ApiError) setError(err.message);
      else setError('Unable to answer question right now. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="space-y-4">
      <section className="rounded-2xl bg-navy-800 border border-navy-600 p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-electric-600/20 border border-electric-500/30 p-2 text-electric-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-white">Ask the Match</h2>
              <p className="text-xs text-slate-400">
                Grounded strictly in stored PostgreSQL match data — never invents stats
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-500/15 border border-cyan-400/30 px-2.5 py-1 text-[10px] font-semibold text-cyan-300">
            <ShieldCheck className="w-3 h-3" /> Verified Stats Only
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 mb-4">
          <label htmlFor="ask-input" className="sr-only">
            Ask a question about the match
          </label>
          <input
            id="ask-input"
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            maxLength={400}
            placeholder="Ask e.g. Who is the top scorer?"
            className="flex-1 rounded-xl bg-navy-900 border border-navy-600 focus:border-electric-500 focus:outline-none px-4 py-3 text-sm text-white placeholder-slate-500"
          />
          <VoiceAskButton
            disabled={loading}
            onTranscript={(transcript) => {
              setQuestion(transcript);
              void submitQuestion(transcript);
            }}
          />
          <button
            type="submit"
            disabled={loading || question.trim().length < 2}
            className="inline-flex items-center gap-1.5 rounded-xl bg-electric-600 hover:bg-blue-500 disabled:opacity-50 px-5 py-3 text-sm font-semibold text-white transition shrink-0"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Asking...' : 'Ask'}</span>
          </button>
        </form>

        {error && (
          <div className="mb-4">
            <ErrorBanner message={error} onRetry={() => void submitQuestion(question)} />
          </div>
        )}

        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
            Suggested Questions
          </p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTED_QUESTIONS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => {
                  setQuestion(q);
                  void submitQuestion(q);
                }}
                className="rounded-xl bg-navy-900 hover:bg-navy-700 border border-navy-600 px-3 py-1.5 text-xs font-medium text-slate-200 transition"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {history.length > 0 && (
        <section className="space-y-3" aria-live="polite">
          {history.map((item, idx) => (
            <div
              key={idx}
              className="rounded-2xl bg-navy-800 border border-navy-600 p-4 sm:p-5 shadow-card space-y-2"
            >
              <p className="text-sm font-bold text-cyan-300">{item.question}</p>
              <p className="text-sm text-slate-100 leading-relaxed">{item.answer}</p>
              <span className="inline-block rounded-full bg-navy-900 border border-navy-600 px-2.5 py-0.5 text-[10px] font-semibold uppercase text-slate-400">
                Source: {item.source === 'ai' ? 'Gemini AI (Grounded)' : 'Deterministic DB Engine'}
              </span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
