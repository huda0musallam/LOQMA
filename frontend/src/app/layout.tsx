import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { Footer } from '@/components/Footer/Footer';
import { Header } from '@/components/Header/Header';
import '@/styles/tokens.css';
import '@/styles/global.css';
import styles from './layout.module.css';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl">
      <body>
        <div className={styles.shell}>
          <a className={styles.skipLink} href="#main-content">
            انتقل إلى المحتوى الرئيسي
          </a>
          <Header />
          <main id="main-content" className={styles.main} tabIndex={-1}>
            {children}
          </main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
