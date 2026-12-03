import type { Metadata } from 'next';
import localFont from 'next/font/local';
import type { ReactNode } from 'react';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { AuthProvider } from '@/features/auth/context';
import '@/styles/tokens.css';
import '@/styles/global.css';
import styles from './layout.module.css';

const plexArabic = localFont({
  src: [
    { path: '../../public/fonts/ibm-plex-sans-arabic-regular.ttf', weight: '400', style: 'normal' },
    { path: '../../public/fonts/ibm-plex-sans-arabic-semibold.ttf', weight: '600', style: 'normal' },
    { path: '../../public/fonts/ibm-plex-sans-arabic-bold.ttf', weight: '700', style: 'normal' },
  ],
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
          <AuthProvider>{children}</AuthProvider>
        </div>
      </body>
    </html>
  );
}
