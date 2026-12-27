'use client';

import { CheckCheck, Undo2 } from 'lucide-react';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { cn } from '@/lib/utils';

function Field({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn('font-medium', value === null || value === undefined ? 'text-destructive' : 'text-foreground')}>
        {value === null || value === undefined || value === '' ? 'Not detected' : String(value)}
      </span>
    </div>
  );
}

// One card per AI finding: result chip, confidence, explanation, extracted
// fields, and Accept / Override actions.
export function FindingChecklist({
  findings = [],
  onAccept,
  onOverride,
  isActive,
  onActiveClick,
  disabled = false,
}) {
  if (!findings.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No AI findings recorded for this application.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {findings.map((f) => {
        const active = isActive?.(f);
        return (
          <article
            key={f.id}
            onClick={() => onActiveClick?.(f)}
            className={cn(
              'rounded-xl border bg-card p-4 transition-all',
              active ? 'border-primary' : 'border-border',
              onActiveClick && 'cursor-pointer hover:border-primary/50'
            )}
            aria-label={`AI finding for ${f.documentType}`}
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">{f.documentType}</p>
              <StatusBadge status={f.result} />
            </div>

            <div className="mb-2">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Confidence</span>
                <span className="font-mono font-semibold">{f.confidence}%</span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={f.confidence} aria-valuemin={0} aria-valuemax={100} aria-label={`Confidence ${f.confidence}%`}>
                <div
                  className={cn('h-full rounded-full', f.confidence >= 85 ? 'bg-success' : f.confidence >= 70 ? 'bg-warning' : 'bg-destructive')}
                  style={{ width: `${f.confidence}%` }}
                />
              </div>
            </div>

            <p className="mb-3 text-xs leading-relaxed text-muted-foreground">{f.explanation}</p>

            <div className="mb-3 space-y-1 rounded-lg bg-muted/60 p-2.5">
              <Field label="Extracted name" value={f.extractedFields?.name} />
              <Field label="Document date" value={f.extractedFields?.date} />
              <Field
                label="Signature"
                value={f.extractedFields?.signaturePresent === true ? 'Present' : f.extractedFields?.signaturePresent === false ? 'Not found' : null}
              />
            </div>

            {(f.accepted || f.overridden) && (
              <p className="mb-2 text-xs font-medium text-success">
                {f.accepted ? 'Finding accepted' : `Overridden by you — ${f.overrideReason || 'reason recorded'}`}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onAccept?.(f);
                }}
                disabled={f.accepted || disabled}
                title={disabled ? 'Reconnect to accept findings.' : undefined}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg bg-success px-3 text-xs font-medium text-success-foreground hover:opacity-90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CheckCheck className="h-4 w-4" aria-hidden /> Accept finding
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOverride?.(f);
                }}
                disabled={f.overridden || disabled}
                title={disabled ? 'Reconnect to override findings.' : undefined}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-warning px-3 text-xs font-medium text-warning hover:bg-warning/10 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Undo2 className="h-4 w-4" aria-hidden /> Override AI finding
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
