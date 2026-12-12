'use client';

import { RISK_LEVELS } from '@/lib/constants';

const COLORS = {
  [RISK_LEVELS.LOW]: 'bg-success',
  [RISK_LEVELS.MEDIUM]: 'bg-warning',
  [RISK_LEVELS.HIGH]: 'bg-destructive',
};

// Thin colored bar on a college row, left edge, showing risk level.
export function RiskStrip({ risk = 'Low', className = '' }) {
  return (
    <span
      aria-hidden
      className={`inline-block w-1.5 self-stretch rounded-full ${COLORS[risk] || COLORS.Low} ${className}`}
      style={{ minHeight: 24 }}
    />
  );
}
