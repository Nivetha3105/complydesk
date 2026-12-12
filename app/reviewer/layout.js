'use client';

import { RoleGuard } from '@/lib/RoleGuard';
import { AppShell } from '@/components/shell/AppShell';

export default function ReviewerLayout({ children }) {
  return (
    <RoleGuard allow={['reviewer']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
