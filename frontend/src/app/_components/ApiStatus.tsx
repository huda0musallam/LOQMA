'use client';

import { getHealth } from '@/shared/api/health';
import { AsyncContent } from '@/shared/components/AsyncContent/AsyncContent';
import { useAsync } from '@/shared/hooks/useAsync';
import styles from './ApiStatus.module.css';

/** Client Component: calls the Express API from the browser and offers a retry. */
export function ApiStatus() {
  const { state, retry } = useAsync(getHealth);

  return (
    <section className={styles.card} aria-labelledby="api-status-heading">
      <h2 id="api-status-heading" className={styles.title}>
        Backend connection
      </h2>
      <AsyncContent state={state} onRetry={retry} loadingMessage="Checking the API…">
        {(health) => (
          <p className={styles.ok}>
            API is reachable (status: {health.status}, uptime: {health.uptimeSeconds}s).
          </p>
        )}
      </AsyncContent>
    </section>
  );
}
