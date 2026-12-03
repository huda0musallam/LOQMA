import type { ReactNode } from 'react';
import type { AsyncState } from '@/lib/hooks/useAsync';
import styles from './AsyncContent.module.css';

interface AsyncContentProps<T> {
  state: AsyncState<T>;
  /** Shows a retry ("حاول مجدداً") button on error when provided. */
  onRetry?: () => void;
  /** Return true when the loaded data should be treated as empty (e.g. an empty list). */
  isEmpty?: (data: T) => boolean;
  loadingMessage?: string;
  emptyMessage?: ReactNode;
  children: (data: T) => ReactNode;
}

/** Renders the loading, error, empty and success states of an async request consistently. */
export function AsyncContent<T>({
  state,
  onRetry,
  isEmpty,
  loadingMessage = 'جارٍ التحميل…',
  emptyMessage = 'لا توجد بيانات لعرضها بعد.',
  children,
}: AsyncContentProps<T>) {
  switch (state.status) {
    case 'loading':
      return (
        <p role="status" className={styles.message}>
          <span className={styles.spinner} aria-hidden="true" />
          {loadingMessage}
        </p>
      );
    case 'error':
      return (
        <div role="alert" className={`${styles.message} ${styles.error}`}>
          <p>{state.error.message}</p>
          {onRetry && (
            <button type="button" className={styles.retryButton} onClick={onRetry}>
              حاول مجدداً
            </button>
          )}
        </div>
      );
    case 'success':
      if (isEmpty?.(state.data)) {
        return <p className={styles.message}>{emptyMessage}</p>;
      }
      return children(state.data);
  }
}
