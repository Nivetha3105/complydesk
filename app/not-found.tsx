import Link from 'next/link';
import { SearchX } from 'lucide-react';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <svg width="120" height="90" viewBox="0 0 120 90" fill="none" aria-hidden className="mx-auto">
        <rect x="18" y="12" width="84" height="62" rx="8" className="fill-card stroke-border" strokeWidth="2" />
        <circle cx="42" cy="38" r="9" className="fill-warning/30 stroke-warning" strokeWidth="2" />
        <path d="M56 34h34M56 42h24M30 56h60" className="stroke-muted-foreground" strokeWidth="2" strokeLinecap="round" />
        <path d="M76 52l14 14M90 52L76 66" className="stroke-destructive" strokeWidth="3" strokeLinecap="round" />
        <circle cx="83" cy="59" r="16" className="fill-destructive/10 stroke-destructive" strokeWidth="2" />
      </svg>
      <h1 className="font-heading text-3xl font-bold">Page not found</h1>
      <p className="max-w-sm text-muted-foreground">
        The page you are looking for does not exist or may have been moved.
      </p>
      <Link
        href="/"
        className="rounded-lg bg-primary px-5 py-2.5 font-medium text-primary-foreground hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        Back to home
      </Link>
    </main>
  );
}
