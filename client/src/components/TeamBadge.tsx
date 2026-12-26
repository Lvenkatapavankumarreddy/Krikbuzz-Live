import { getTeamColor } from '../utils/format';

export function TeamBadge({ code, size = 'md' }: { code: string; size?: 'sm' | 'md' | 'lg' }) {
  const sizeClass =
    size === 'sm'
      ? 'w-7 h-7 text-[10px]'
      : size === 'lg'
        ? 'w-12 h-12 text-sm'
        : 'w-9 h-9 text-xs';

  return (
    <div
      className={`${sizeClass} rounded-xl bg-gradient-to-br ${getTeamColor(code)} flex items-center justify-center font-extrabold tracking-wide text-white shadow-md ring-1 ring-white/20 shrink-0`}
      aria-label={`${code} badge`}
    >
      {code}
    </div>
  );
}
