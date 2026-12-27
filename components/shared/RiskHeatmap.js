'use client';

import { RISK_LEVELS } from '@/lib/constants';
import { cn } from '@/lib/utils';

const COLORS = {
  [RISK_LEVELS.LOW]: 'hsl(var(--success))',
  [RISK_LEVELS.MEDIUM]: 'hsl(var(--warning))',
  [RISK_LEVELS.HIGH]: 'hsl(var(--destructive))',
};

// States (rows) × risk levels (columns) grid with color intensity by count.
// Clicking a cell navigates to the Compliance Monitor filtered by state+risk.
export function RiskHeatmap({ heat = {}, onCellClick }) {
  const states = Object.keys(heat).sort();
  const levels = [RISK_LEVELS.LOW, RISK_LEVELS.MEDIUM, RISK_LEVELS.HIGH];

  if (!states.length) {
    return (
      <div className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
        No college data to build the heatmap.
      </div>
    );
  }

  return (
    <>
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-sm" aria-label="Risk heatmap: states versus risk level">
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="py-1 pr-3 font-medium">State</th>
              {levels.map((level) => (
                <th key={level} scope="col" className="px-2 py-1 text-center font-medium">{level}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {states.map((state) => (
              <tr key={state} className="border-t border-border">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">{state}</th>
                {levels.map((level) => {
                  const count = heat[state]?.[level] || 0;
                  const clickable = !!onCellClick;
                  return (
                    <td key={level} className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        disabled={!clickable || !count}
                        onClick={() => clickable && count && onCellClick(state, level)}
                        aria-label={`${state}, ${level} risk, ${count} colleges${clickable ? ', view in Compliance Monitor' : ''}`}
                        className={cn(
                          'inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded font-mono text-xs font-semibold transition-transform',
                          clickable && count && 'hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
                        )}
                        style={{
                          backgroundColor: count ? COLORS[level] : 'hsl(var(--muted))',
                          color: count ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                          opacity: count ? 0.35 + Math.min(count / 6, 0.65) : 1,
                        }}
                      >
                        {count}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2 md:hidden" aria-label="Risk heatmap cards">
        {states.map((state) => (
          <section key={state} className="rounded-lg border border-border bg-card p-3">
            <h3 className="mb-2 text-sm font-medium">{state}</h3>
            <div className="grid grid-cols-3 gap-2">
              {levels.map((level) => {
                const count = heat[state]?.[level] || 0;
                const clickable = !!onCellClick;
                return (
                  <button
                    key={level}
                    type="button"
                    disabled={!clickable || !count}
                    onClick={() => clickable && count && onCellClick(state, level)}
                    aria-label={`${state}, ${level} risk, ${count} colleges${clickable ? ', view in Compliance Monitor' : ''}`}
                    className="flex min-h-[44px] flex-col items-center justify-center rounded text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                    style={{
                      backgroundColor: count ? COLORS[level] : 'hsl(var(--muted))',
                      color: count ? 'hsl(var(--primary-foreground))' : 'hsl(var(--muted-foreground))',
                      opacity: count ? 0.35 + Math.min(count / 6, 0.65) : 1,
                    }}
                  >
                    <span>{level}</span>
                    <span className="font-mono font-bold">{count}</span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
