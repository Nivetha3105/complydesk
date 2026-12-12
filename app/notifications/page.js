import Link from 'next/link';

export default function NotificationsIndex() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background p-6 text-center">
      <h1 className="text-2xl font-bold">Notifications</h1>
      <p className="max-w-sm text-muted-foreground">
        Pick a workspace to view its notification center.
      </p>
      <div className="flex gap-3">
        <Link href="/college/notifications" className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90">
          College
        </Link>
        <Link href="/login" className="rounded-lg border border-border px-4 py-2 font-medium hover:bg-muted">
          Login
        </Link>
      </div>
    </main>
  );
}
