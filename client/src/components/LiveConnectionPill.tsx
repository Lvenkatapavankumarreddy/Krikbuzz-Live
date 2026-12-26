import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import type { ConnectionState } from '../types';

export function LiveConnectionPill({ state }: { state: ConnectionState }) {
  if (state === 'connected') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-xs font-medium text-emerald-300"
        role="status"
        aria-live="polite"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        <Wifi className="w-3.5 h-3.5 hidden sm:block" />
        <span>Connected</span>
      </span>
    );
  }
  if (state === 'reconnecting' || state === 'connecting') {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-xs font-medium text-amber-300"
        role="status"
        aria-live="polite"
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
        <span>{state === 'connecting' ? 'Connecting' : 'Reconnecting'}</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full bg-red-500/15 border border-red-500/30 px-2.5 py-1 text-xs font-medium text-red-300"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="w-3.5 h-3.5" />
      <span>Offline</span>
    </span>
  );
}
