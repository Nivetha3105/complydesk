'use client';

import Link from 'next/link';
import { AlertOctagon, RotateCcw, Home } from 'lucide-react';

export default function ErrorBoundary({ error, reset }) {
  return (
    <main className="flex min-h-[60dvh] flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
        <AlertOctagon className="h-7 w-7 text-destructive" aria-hidden />
      </span>
      <h1 className="font-heading text-xl font-bold">Something went wrong</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        This section hit an unexpected error. Reload the view or head back to your dashboard.
      </p>
      <div className="flex gap-2">
        <button
          onClick={reset}
          className="flex min-h-[44px] items-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground hover:opacity-90"
        >
          <RotateCcw className="h-4 w-4" aria-hidden /> Reload
        </button>
        <Link
          href="/"
          className="flex min-h-[44px] items-center gap-2 rounded-lg border border-border px-4 font-medium hover:bg-muted"
        >
          <Home className="h-4 w-4" aria-hidden /> Go home
        </Link>
      </div>
    </main>
  );
}
