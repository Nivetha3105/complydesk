'use client';

import { RoleGuard } from '@/lib/RoleGuard';
import { AppShell } from '@/components/shell/AppShell';

export default function CollegeLayout({ children }) {
  return (
    <RoleGuard allow={['college']}>
      <AppShell>{children}</AppShell>
    </RoleGuard>
  );
}
