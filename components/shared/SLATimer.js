'use client';

import { useEffect, useState } from 'react';
import { Hourglass } from 'lucide-react';
import { cn } from '@/lib/utils';

function formatRemaining(ms) {
  const overdue = ms < 0;
  const mins = Math.floor(Math.abs(ms) / 60000);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);
  let text;
  if (days > 0) text = `${days}d ${hours % 24}h`;
  else if (hours > 0) text = `${hours}h ${mins % 60}m`;
  else text = `${mins}m`;
  return { overdue, text };
}

// Time left before SLA breach: teal > 3 days, amber < 3 days, red + pulse when breached.
export function SLATimer({ dueAt, className = '' }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);

  const { overdue, text } = formatRemaining(new Date(dueAt).getTime() - now);
  const soon = !overdue && new Date(dueAt).getTime() - now < 3 * 86400000;
  const color = overdue ? 'text-destructive' : soon ? 'text-warning' : 'text-success';

  return (
    <span
      className={cn('inline-flex items-center gap-1 font-mono text-xs font-semibold whitespace-nowrap', color, overdue && 'animate-pulse-soft', className)}
      role="timer"
      aria-label={overdue ? `SLA breached by ${text}` : `${text} until SLA breach`}
    >
      <Hourglass className="h-3.5 w-3.5" aria-hidden />
      {overdue ? `${text} over` : text}
    </span>
  );
}
