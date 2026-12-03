import type { Metadata } from 'next';
import { IBM_Plex_Sans_Arabic } from 'next/font/google';
import type { ReactNode } from 'react';
import { Footer } from '@/components/Footer/Footer';
import { Header } from '@/components/Header/Header';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import '@/styles/tokens.css';
import '@/styles/global.css';

// Self-hosted by Next.js at build time (the build downloads it once; no request at runtime).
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
        <div className="flex min-h-screen flex-col">
          <a
            href="#main-content"
            className="absolute start-2 top-2 z-[60] -translate-y-[200%] rounded-control bg-primary px-4 py-2 text-primary-foreground focus-visible:translate-y-0"
          >
            انتقل إلى المحتوى الرئيسي
          </a>
          <Header />
          <main
            id="main-content"
            tabIndex={-1}
            className="mx-auto w-full max-w-content flex-1 px-4 py-8 focus:outline-none md:px-6 lg:px-10"
          >
            {children}
          </main>
          <Footer />
        </div>
      </body>
    </html>
  );
}
