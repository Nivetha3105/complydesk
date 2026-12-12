'use client';

import { BadgeCheck, CircleDashed, FileWarning, CheckCircle2, XCircle, ShieldAlert, Clock } from 'lucide-react';
import { cn } from '@/lib/utils';
import { APPLICATION_STATUS, DEFICIENCY_STATUS, DOCUMENT_CHECK_RESULT, RISK_LEVELS } from '@/lib/constants';

const STYLES = {
  [APPLICATION_STATUS.DRAFT]: {
    icon: CircleDashed,
    cls: 'bg-muted text-muted-foreground border-border',
  },
  [APPLICATION_STATUS.SUBMITTED]: {
    icon: Clock,
    cls: 'bg-secondary text-secondary-foreground border-border',
  },
  [APPLICATION_STATUS.AI_VALIDATION]: {
    icon: ShieldAlert,
    cls: 'bg-warning/15 text-warning border-warning/40',
  },
  [APPLICATION_STATUS.UNDER_REVIEW]: {
    icon: Clock,
    cls: 'bg-primary/15 text-primary border-primary/40',
  },
  [APPLICATION_STATUS.QUERY_RAISED]: {
    icon: FileWarning,
    cls: 'bg-warning/15 text-warning border-warning/40',
  },
  [APPLICATION_STATUS.APPROVED]: {
    icon: CheckCircle2,
    cls: 'bg-success/15 text-success border-success/40',
  },
  [APPLICATION_STATUS.REJECTED]: {
    icon: XCircle,
    cls: 'bg-destructive/15 text-destructive border-destructive/40',
  },
  [DEFICIENCY_STATUS.OPEN]: {
    icon: FileWarning,
    cls: 'bg-warning/15 text-warning border-warning/40',
  },
  [DEFICIENCY_STATUS.FIX_SUBMITTED]: {
    icon: Clock,
    cls: 'bg-primary/15 text-primary border-primary/40',
  },
  [DEFICIENCY_STATUS.CLOSED]: {
    icon: CheckCircle2,
    cls: 'bg-success/15 text-success border-success/40',
  },
  [DEFICIENCY_STATUS.OVERDUE]: {
    icon: XCircle,
    cls: 'bg-destructive/15 text-destructive border-destructive/40',
  },
  [DOCUMENT_CHECK_RESULT.FOUND]: {
    icon: BadgeCheck,
    cls: 'bg-success/15 text-success border-success/40',
  },
  [DOCUMENT_CHECK_RESULT.MISSING]: {
    icon: XCircle,
    cls: 'bg-destructive/15 text-destructive border-destructive/40',
  },
  [DOCUMENT_CHECK_RESULT.MISMATCH]: {
    icon: ShieldAlert,
    cls: 'bg-warning/15 text-warning border-warning/40',
  },
  [RISK_LEVELS.LOW]: {
    icon: CheckCircle2,
    cls: 'bg-success/15 text-success border-success/40',
  },
  [RISK_LEVELS.MEDIUM]: {
    icon: ShieldAlert,
    cls: 'bg-warning/15 text-warning border-warning/40',
  },
  [RISK_LEVELS.HIGH]: {
    icon: XCircle,
    cls: 'bg-destructive/15 text-destructive border-destructive/40',
  },
};

export function StatusBadge({ status, className }) {
  const cfg = STYLES[status] || STYLES[APPLICATION_STATUS.DRAFT];
  const Icon = cfg.icon;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        cfg.cls,
        className
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {status}
    </span>
  );
}
