import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { APP_DESCRIPTION, APP_NAME } from '@/config/site';
import { AuthProvider } from '@/features/auth/context';
import '@/styles/tokens.css';
import '@/styles/global.css';

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_DESCRIPTION,
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="ar" dir="rtl"><body><AuthProvider>{children}</AuthProvider></body></html>;
}
