import type { ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/guard';
import { DashboardLayout } from '@/shared/components';

export default function CharityLayout({children}:{children:ReactNode}){return <AuthGuard role="CHARITY"><DashboardLayout role="CHARITY">{children}</DashboardLayout></AuthGuard>;}
