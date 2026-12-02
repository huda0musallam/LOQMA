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
      <h1>Something went wrong</h1>
      <p>This page could not be displayed. Try again, or go back to the home page.</p>
      <div className={styles.actions}>
        <button type="button" className={styles.button} onClick={reset}>
          Try again
        </button>
        <Link href="/">Back to the home page</Link>
      </div>
    </div>
  );
}
