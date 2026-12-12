import Link from 'next/link';
import { SearchX } from 'lucide-react';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <SearchX className="h-12 w-12 text-muted-foreground" aria-hidden />
      <h1 className="font-heading text-3xl font-bold">Page not found</h1>
      <p className="max-w-sm text-muted-foreground">
        The page you are looking for does not exist or may have been moved.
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
