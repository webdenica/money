import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

interface CountdownTimerProps {
  targetIso: string | null;
  expiredLabel?: string;
  prefix?: string;
  compact?: boolean;
}

function formatRemaining(diffMs: number): string {
  const totalSec = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (days > 0) {
    return `${days}д ${hh}:${mm}:${ss}`;
  }
  return `${hh}:${mm}:${ss}`;
}

export function CountdownTimer({
  targetIso,
  expiredLabel = 'Срок завершён — можно продлить или забрать',
  prefix,
  compact = false,
}: CountdownTimerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!targetIso) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [targetIso]);

  if (!targetIso) return null;

  const diffMs = new Date(targetIso).getTime() - nowMs;
  const expired = diffMs <= 0;

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-xl font-medium tabular-nums ${
        compact ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-xs'
      } ${
        expired
          ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
          : 'bg-slate-800/90 text-slate-200 border border-slate-700/70'
      }`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0 opacity-80" />
      <span>
        {expired ? expiredLabel : `${prefix ? `${prefix} ` : ''}${formatRemaining(diffMs)}`}
      </span>
    </div>
  );
}
