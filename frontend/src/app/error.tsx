'use client';

import Link from 'next/link';
import styles from './statusPage.module.css';

interface ErrorPageProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Error boundary for every route below the root layout. Shows a generic message only:
 * in production Next.js strips server error details, and we never display raw errors.
 */
export default function ErrorPage({ reset }: ErrorPageProps) {
  return (
    <div className={styles.page} role="alert">
      <h1>حدث خطأ</h1>
      <p>تعذر عرض هذه الصفحة. حاول مجدداً أو عد إلى الصفحة الرئيسية.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={reset}>
          حاول مجدداً
        </button>
        <Link href="/">العودة إلى الصفحة الرئيسية</Link>
      </div>
    </div>
  );
}
