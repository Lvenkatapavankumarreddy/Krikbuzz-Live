import { Sparkles } from 'lucide-react';
import type { InningsSummary } from '../types';

export function InningsSummaryCard({ summary }: { summary: InningsSummary }) {
  return (
    <div className="rounded-2xl bg-navy-800 border border-cyan-500/30 p-4 sm:p-5 shadow-card">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-electric-400" />
          <h3 className="text-sm font-bold text-white">
            Innings {summary.inningsNumber} Summary
          </h3>
        </div>
        <span className="rounded-full bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-cyan-300">
          {summary.source === 'AI' ? 'AI Generated' : 'Verified Data'}
        </span>
      </div>
      <ul className="space-y-2 text-sm text-slate-200">
        {summary.highlights.map((item, idx) => (
          <li key={idx} className="flex items-start gap-2.5">
            <span className="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-electric-600/25 text-[11px] font-bold text-cyan-300">
              {idx + 1}
            </span>
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
