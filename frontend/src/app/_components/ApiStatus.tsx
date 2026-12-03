'use client';

import { getHealth } from '@/lib/api/health';
import { AsyncContent } from '@/components/AsyncContent/AsyncContent';
import { useAsync } from '@/lib/hooks/useAsync';
import styles from './ApiStatus.module.css';

/** Client Component: calls the Express API from the browser and offers a retry. */
export function ApiStatus() {
  const { state, retry } = useAsync(getHealth);

  return (
    <section className={styles.card} aria-labelledby="api-status-heading">
      <h2 id="api-status-heading" className={styles.title}>
        الاتصال بالخادم
      </h2>
      <AsyncContent state={state} onRetry={retry} loadingMessage="جارٍ التحقق من الاتصال بالخادم…">
        {(health) => (
          <p className={styles.ok}>
            الخادم متصل ويعمل (مدة التشغيل: {health.uptimeSeconds} ثانية).
          </p>
        )}
      </AsyncContent>
    </section>
  );
}
