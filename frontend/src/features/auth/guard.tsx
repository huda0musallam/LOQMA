'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { EmptyState, ErrorState, LoadingState } from '@/shared/components';
import { useAuth } from './context';
import type { Role } from './types';

export function AuthGuard({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, status, refresh } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (status === 'guest') router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
    else if (status === 'authenticated' && user && role && user.role !== role && !(role==='RESTAURANT'&&user.role==='BAKERY')) router.replace(user.role === 'CHARITY' ? '/charity/dashboard' : user.role==='ADMIN'?'/':'/restaurant/dashboard');
  }, [status, user, role, router, pathname]);
  if (status === 'error') return <ErrorState message="تعذر التحقق من الجلسة. تحقق من اتصالك ثم أعد المحاولة." onRetry={() => void refresh()} />;
  if (status === 'loading' || (status === 'authenticated' && role && user?.role !== role && !(role==='RESTAURANT'&&user?.role==='BAKERY'))) return <LoadingState />;
  if (status === 'guest' || !user) return <LoadingState label="جارٍ التحقق من الجلسة…" />;
  if (user.role === 'ADMIN') return <EmptyState title="لا تتوفر لوحة إدارة هنا" description="تواصل مع مسؤول المنصة للوصول إلى أدوات الإدارة." />;
  return <>{children}</>;
}
