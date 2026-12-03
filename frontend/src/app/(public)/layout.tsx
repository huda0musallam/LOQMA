import type { ReactNode } from 'react';
import { Footer } from '@/shared/components/Footer/Footer';
import { Header } from '@/shared/components/Header/Header';
import { ApiModeNotice } from '@/shared/components';
import styles from './public.module.css';

export default function PublicLayout({ children }: { children: ReactNode }) {
  return <div className={styles.shell}><a className={styles.skipLink} href="#main-content">تجاوز إلى المحتوى</a><Header /><ApiModeNotice/><main id="main-content" className={styles.main} tabIndex={-1}>{children}</main><Footer /></div>;
}
