import type { ReactNode } from 'react';
import { AuthLayout } from '@/shared/components';

export default function Layout({ children }: { children: ReactNode }) { return <AuthLayout>{children}</AuthLayout>; }
