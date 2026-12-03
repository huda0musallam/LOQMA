import type { Metadata } from 'next';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
import type { ReactNode } from 'react';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { AuthProvider } from '@/features/auth/context';
import '@/styles/tokens.css';
import '@/styles/global.css';
import styles from './layout.module.css';

const plexArabic = IBM_Plex_Sans_Arabic({
  subsets: ['arabic', 'latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
  variable: '--font-ibm-plex-arabic',
});

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" className={plexArabic.variable}>
      <body>
        <div className={styles.shell}>
          <a className={styles.skipLink} href="#main-content">
            انتقل إلى المحتوى الرئيسي
          </a>
          <AuthProvider>{children}</AuthProvider>
        </div>
      </body>
    </html>
  );
}
