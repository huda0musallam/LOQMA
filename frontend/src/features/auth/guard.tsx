'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { EmptyState, ErrorState, LoadingState } from '@/components';
import { useAuth } from './context';
import type { Role } from './types';

export function AuthGuard({ role, children }: { role?: Role; children: ReactNode }) {
  const { user, status, refresh } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const allowed = !role || user?.role === role || (role === 'RESTAURANT' && (user?.role === 'BAKERY' || user?.role === 'DONOR'));
  useEffect(() => {
    if (status === 'guest') router.replace(`/login?returnTo=${encodeURIComponent(pathname)}`);
    else if (status === 'authenticated' && user && role && !allowed) router.replace(user.role === 'CHARITY' ? '/charity/dashboard' : user.role === 'ADMIN' ? '/admin' : '/restaurant/dashboard');
  }, [status, user, role, router, pathname, allowed]);
  if (status === 'error') return <ErrorState message="تعذر التحقق من الجلسة. تحقق من اتصالك ثم أعد المحاولة." onRetry={() => void refresh()} />;
  if (status === 'loading' || (status === 'authenticated' && role && !allowed)) return <LoadingState />;
  if (status === 'guest' || !user) return <LoadingState label="جارٍ التحقق من الجلسة…" />;
  if (user.role === 'ADMIN' && role !== 'ADMIN') return <EmptyState title="لا تتوفر لوحة إدارة هنا" description="تواصل مع مسؤول المنصة للوصول إلى أدوات الإدارة." />;
  return <>{children}</>;
}
