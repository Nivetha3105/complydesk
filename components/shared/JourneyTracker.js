'use client';

import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { APPLICATION_STATUS, APPLICATION_STATUS_FLOW } from '@/lib/constants';

// Horizontal stepper with glowing current step; vertical on mobile.
export function JourneyTracker({ status, className = '' }) {
  const flow = APPLICATION_STATUS_FLOW.filter((s) => s !== APPLICATION_STATUS.REJECTED);
  const currentIndex = flow.indexOf(status);
  const isRejected = status === APPLICATION_STATUS.REJECTED;

  return (
    <ol
      className={cn('flex flex-col gap-0 md:flex-row md:items-center md:gap-0', className)}
      aria-label="Application journey"
    >
      {flow.map((step, i) => {
        const done = currentIndex > i;
        const current = currentIndex === i;
        const rejectedAfterThis = isRejected && currentIndex > i;
        return (
          <li key={step} className="flex flex-row items-center gap-3 md:flex-col md:gap-2 md:flex-1">
            <div className="flex flex-row items-center md:w-full">
              <span
                className={cn(
                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-xs font-semibold',
                  done && 'bg-success text-success-foreground border-success',
                  current && 'bg-primary text-primary-foreground border-primary animate-glow-step',
                  !done && !current && 'bg-muted text-muted-foreground border-border'
                )}
              >
                {done ? <Check className="h-4 w-4" /> : i + 1}
              </span>
              {i < flow.length - 1 && (
                <span
                  className={cn(
                    'h-0.5 flex-1 md:h-0.5 md:w-full',
                    done || (isRejected && rejectedAfterThis) ? 'bg-success' : 'bg-border'
                  )}
                />
              )}
            </div>
            <span
              className={cn(
                'text-xs font-medium md:text-center',
                current ? 'text-foreground' : done ? 'text-success' : 'text-muted-foreground'
              )}
            >
              {step}
            </span>
          </li>
        );
      })}
      {isRejected && (
        <li className="flex items-center gap-3 md:flex-col md:flex-1 md:gap-2">
          <div className="flex items-center md:w-full">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 bg-destructive text-destructive-foreground border-destructive text-[10px] font-bold">
              !
            </span>
          </div>
          <span className="text-xs font-medium text-destructive md:text-center">Rejected</span>
        </li>
      )}
    </ol>
  );
}
