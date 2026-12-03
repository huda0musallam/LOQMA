import type { ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/guard';
import { DashboardLayout } from '@/components/layouts';

export default function RestaurantLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AuthGuard role="RESTAURANT"><DashboardLayout role="RESTAURANT">{children}</DashboardLayout></AuthGuard>;
}
