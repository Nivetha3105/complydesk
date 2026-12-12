'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/AuthContext';
import { ROLES, ROLE_LABELS } from './constants';

// Frontend-only role guard. The Flask backend must independently verify
// the JWT and enforce permissions on every endpoint.

export function RoleGuard({ allow, children }) {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const allowed = allow || [ROLES.COLLEGE, ROLES.REVIEWER, ROLES.ADMIN];

  useEffect(() => {
    if (hydrated && !user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [hydrated, user, router, pathname]);

  if (!hydrated) {
    return (
      <div className="flex min-h-[50dvh] items-center justify-center" aria-busy="true">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" aria-label="Loading" />
      </div>
    );
  }

  if (!user) return null;

  if (!allowed.includes(user.role)) {
    return (
      <div className="page-fade mx-auto max-w-md py-16 text-center">
        <h1 className="mb-2 text-2xl font-bold">Not authorized</h1>
        <p className="mb-6 text-muted-foreground">
          You are signed in as {ROLE_LABELS[user.role]}. This page is for{' '}
          {allowed.map((r) => ROLE_LABELS[r]).join(' / ')} accounts.
        </p>
        <Link
          href={`/${user.role}`}
          className="rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground hover:opacity-90"
        >
          Go to my dashboard
        </Link>
      </div>
    );
  }

  return children;
}
