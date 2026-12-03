'use client';

import type { ReactNode } from 'react';
import { AuthGuard } from '@/features/auth/guard';
import { useAuth } from '@/features/auth/context';
import { DashboardLayout } from '@/shared/components';

function ProfileShell({children}:{children:ReactNode}){const {user}=useAuth();const role=user?.role==='CHARITY'?'CHARITY':user?.role==='BAKERY'?'BAKERY':'RESTAURANT';return <DashboardLayout role={role}>{children}</DashboardLayout>;}
export default function ProfileLayout({children}:{children:ReactNode}){return <AuthGuard><ProfileShell>{children}</ProfileShell></AuthGuard>;}
