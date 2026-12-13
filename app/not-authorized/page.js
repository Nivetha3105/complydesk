import Link from 'next/link';
import { ShieldX } from 'lucide-react';

export const metadata = { title: 'Not authorized' };

export default function NotAuthorized() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <svg width="120" height="90" viewBox="0 0 120 90" fill="none" aria-hidden className="mx-auto">
        <rect x="34" y="20" width="52" height="44" rx="8" className="fill-card stroke-border" strokeWidth="2" />
        <path d="M45 36v-6a15 15 0 0 1 30 0v6" className="stroke-muted-foreground" strokeWidth="3" strokeLinecap="round" />
        <circle cx="60" cy="42" r="6" className="fill-warning/40 stroke-warning" strokeWidth="2" />
        <path d="M60 46v8" className="stroke-warning" strokeWidth="3" strokeLinecap="round" />
        <path d="M78 56l20 20M98 56L78 76" className="stroke-destructive" strokeWidth="3" strokeLinecap="round" />
        <circle cx="88" cy="66" r="17" className="fill-destructive/10 stroke-destructive" strokeWidth="2" />
      </svg>
      <h1 className="font-heading text-3xl font-bold">Not authorized</h1>
      <p className="max-w-sm text-muted-foreground">
        Your role does not have access to this area. If you believe this is a mistake, contact your administrator.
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
