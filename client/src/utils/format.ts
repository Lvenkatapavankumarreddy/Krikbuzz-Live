export function formatTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function getBallChipStyle(params: {
  wicket: boolean;
  runs: number;
  extraType: 'WIDE' | 'NO_BALL' | null;
}): string {
  if (params.wicket) {
    return 'bg-red-500/20 text-red-300 border-red-500/50 ring-1 ring-red-500/30';
  }
  if (params.runs === 6) {
    return 'bg-purple-500/20 text-purple-200 border-purple-400/50';
  }
  if (params.runs === 4) {
    return 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50';
  }
  if (params.extraType === 'WIDE' || params.extraType === 'NO_BALL') {
    return 'bg-amber-500/20 text-amber-200 border-amber-400/50';
  }
  if (params.runs === 0) {
    return 'bg-slate-700/60 text-slate-300 border-slate-600/60';
  }
  return 'bg-blue-500/20 text-blue-200 border-blue-400/40';
}

export function getTeamColor(teamCode: string): string {
  if (teamCode === 'IND') return 'from-blue-600 to-cyan-500';
  if (teamCode === 'AUS') return 'from-amber-400 to-emerald-600';
  return 'from-indigo-500 to-sky-500';
}
