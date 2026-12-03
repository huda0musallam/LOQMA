import type { ReactNode } from 'react';
import { Footer } from '@/shared/components/Footer/Footer';
import { Header } from '@/shared/components/Header/Header';

export default function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <><Header /><main id="main-content" tabIndex={-1}>{children}</main><Footer /></>;
}
