'use client';

import { AnimatedCounter } from '@/components/shared/AnimatedCounter';
import { cn } from '@/lib/utils';

export function KPICard({ label, value, icon: Icon, suffix = '', tone = 'default', onClick, className = '' }) {
  const tones = {
    default: 'text-foreground',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
  };
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      onClick={onClick}
      className={cn(
        'card-hover rounded-xl border border-border bg-card p-4 text-left',
        onClick && 'w-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      {Icon && <Icon className="mb-2 h-5 w-5 text-primary" aria-hidden />}
      <p className={cn('font-mono text-2xl font-bold', tones[tone])}>
        <AnimatedCounter value={value} />
        {suffix}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </Tag>
  );
}
