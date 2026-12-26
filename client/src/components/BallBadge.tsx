import { getBallChipStyle } from '../utils/format';

export function BallBadge({
  label,
  wicket,
  runs,
  extraType,
  size = 'md',
}: {
  label: string;
  wicket: boolean;
  runs: number;
  extraType: 'WIDE' | 'NO_BALL' | null;
  size?: 'sm' | 'md';
}) {
  const style = getBallChipStyle({ wicket, runs, extraType });
  const dims = size === 'sm' ? 'min-w-[30px] h-7 px-1.5 text-xs' : 'min-w-[38px] h-9 px-2 text-sm';

  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg border font-bold tabular-nums shrink-0 ${dims} ${style}`}
    >
      {label}
    </span>
  );
}
