import type { ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/guard';
import { DashboardLayout } from '@/components';

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard role="ADMIN">
      <DashboardLayout role="ADMIN">{children}</DashboardLayout>
    </AuthGuard>
  );
}
