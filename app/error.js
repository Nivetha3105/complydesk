'use client';

import { useEffect } from 'react';
import { AlertOctagon, RotateCcw, Home } from 'lucide-react';

export default function GlobalError({ error, reset }) {
  useEffect(() => {
    // Real backend can log this to its own sink.
    console.error(error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-destructive/10">
        <AlertOctagon className="h-8 w-8 text-destructive" aria-hidden />
      </span>
      <h1 className="font-heading text-2xl font-bold">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        An unexpected error interrupted this page. Your data is safe — try reloading or head back home.
      </p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          onClick={reset}
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-primary px-5 font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <RotateCcw className="h-4 w-4" aria-hidden /> Reload
        </button>
        <a
          href="/"
          className="flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-border px-5 font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Home className="h-4 w-4" aria-hidden /> Go home
        </a>
      </div>
    </main>
  );
}
