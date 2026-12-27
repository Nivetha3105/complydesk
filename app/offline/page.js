import Link from 'next/link';
import { WifiOff } from 'lucide-react';

export const metadata = { title: 'Offline' };

export default function Offline() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <WifiOff className="h-12 w-12 text-muted-foreground" aria-hidden />
      <h1 className="font-heading text-2xl font-bold">You are offline</h1>
      <p className="max-w-sm text-muted-foreground">
        ComplyDesk needs a connection to load live data. Reconnect and try again — cached pages still work.
      </p>
      <Link
        href="/"
        className="inline-flex min-h-[44px] items-center rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90"
      >
        Go to home
      </Link>
    </main>
  );
}
