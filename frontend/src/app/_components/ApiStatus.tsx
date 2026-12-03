'use client';

import { AsyncContent } from '@/components/AsyncContent/AsyncContent';
import { getHealth } from '@/lib/api/health';
import { useAsync } from '@/lib/hooks/useAsync';

/** Client Component: calls the Express API from the browser and offers a retry. */
export function ApiStatus() {
  const { state, retry } = useAsync(getHealth);

  return (
    <section
      className="grid max-w-2xl gap-3 rounded-card border border-border bg-card p-6"
      aria-labelledby="api-status-heading"
    >
      <h2 id="api-status-heading" className="text-xl font-semibold">
        الاتصال بالخادم
      </h2>
      <AsyncContent state={state} onRetry={retry} loadingMessage="جارٍ التحقق من الاتصال بالخادم…">
        {(health) => (
          <p className="text-brand-charcoal">
            الخادم متصل ويعمل (مدة التشغيل: {health.uptimeSeconds} ثانية).
          </p>
        )}
      </AsyncContent>
    </section>
  );
}
