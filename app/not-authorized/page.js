import Link from 'next/link';
import { ShieldX } from 'lucide-react';

export default function NotAuthorized() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <ShieldX className="h-12 w-12 text-destructive" aria-hidden />
      <h1 className="font-heading text-3xl font-bold">Not authorized</h1>
      <p className="max-w-sm text-muted-foreground">
        Your role does not have access to this area. If you believe this is a mistake, contact your administrator.
      </p>
      <Link
        href="/"
        className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90"
      >
        Back to home
      </Link>
    </main>
  );
}
