import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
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
          {children}
        </div>
      </body>
    </html>
  );
}
