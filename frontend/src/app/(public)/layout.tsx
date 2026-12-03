import type { ReactNode } from 'react';
import { Footer } from '@/components/Footer/Footer';
import { Header } from '@/components/Header/Header';

export default function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <><Header /><main id="main-content" tabIndex={-1}>{children}</main><Footer /></>;
}
