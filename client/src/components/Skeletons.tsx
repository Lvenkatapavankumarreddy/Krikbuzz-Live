export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-2xl bg-navy-800 border border-navy-600/80 p-5 animate-pulse space-y-3">
      <div className="h-5 w-40 rounded bg-navy-700" />
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-10 w-full rounded-lg bg-navy-700/80" />
      ))}
    </div>
  );
}

export function ScoreboardSkeleton() {
  return (
    <div className="rounded-2xl bg-navy-800 border border-navy-600 p-6 animate-pulse">
      <div className="flex justify-between items-center mb-4">
        <div className="h-5 w-48 rounded bg-navy-700" />
        <div className="h-6 w-24 rounded-full bg-navy-700" />
      </div>
      <div className="h-14 w-56 rounded bg-navy-700 mb-4" />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="h-16 rounded-xl bg-navy-700/70" />
        <div className="h-16 rounded-xl bg-navy-700/70" />
        <div className="h-16 rounded-xl bg-navy-700/70" />
      </div>
    </div>
  );
}
