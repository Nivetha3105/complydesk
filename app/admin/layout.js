'use client';

import { RoleGuard } from '@/lib/RoleGuard';
import { AppShell } from '@/components/shell/AppShell';

export default function AdminLayout({ children }) {
  return (
    <RoleGuard allow={['admin']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
