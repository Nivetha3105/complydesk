'use client';

import { cn } from '@/lib/utils';

function daysUntil(dateStr, now = new Date()) {
  const diff = (new Date(dateStr).setHours(23, 59) - now.getTime()) / 86400000;
  return Math.floor(diff);
}

// Circular progress ring. green > 15 days, amber 4-15, red <= 3 or overdue.
export function CountdownRing({ deadline, size = 56, label, className }) {
  const days = daysUntil(deadline);
  const overdue = days < 0;
  const total = 60;
  const fraction = overdue ? 0 : Math.min(days / 30, 1);
  const stroke = overdue ? 'hsl(var(--destructive))' : days > 15 ? 'hsl(var(--success))' : days > 3 ? 'hsl(var(--warning))' : 'hsl(var(--destructive))';
  const r = (size - 8) / 2;
  const c = 2 * Math.PI * r;
  const animate = overdue || days <= 3;

  return (
    <div
      className={cn('relative inline-flex flex-col items-center justify-center', className)}
      role="img"
      aria-label={label || (overdue ? `Overdue by ${Math.abs(days)} days` : `${days} days remaining`)}
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth="5" className="stroke-muted" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          stroke={stroke}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - fraction)}
          className={cn(animate && 'animate-pulse-soft')}
          style={{ transition: 'stroke-dashoffset 0.6s ease' }}
        />
      </svg>
      <span
        className="absolute inset-0 flex flex-col items-center justify-center font-mono text-[11px] font-semibold leading-none"
        style={{ color: stroke }}
      >
        {overdue ? `+${Math.abs(days)}` : days}
        <span className="text-[8px] font-body text-muted-foreground">{overdue ? 'over' : 'days'}</span>
      </span>
    </div>
  );
}
