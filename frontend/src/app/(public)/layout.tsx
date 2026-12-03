import type { ReactNode } from 'react';
import { Footer } from '@/components/Footer/Footer';
import { Header } from '@/components/Header/Header';
import styles from '@/components/layouts.module.css';

export default function PublicLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <><a className={styles.skipLink} href="#main-content">انتقل إلى المحتوى الرئيسي</a><Header /><main id="main-content" tabIndex={-1}>{children}</main><Footer /></>;
}
