import type { ReactNode } from 'react';
import type { AsyncState } from '@/lib/hooks/useAsync';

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
        <p role="status" className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <span
            className="size-4 animate-spin rounded-full border-2 border-border border-t-primary"
            aria-hidden="true"
          />
          {loadingMessage}
        </p>
      );
    case 'error':
      return (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-destructive">
          <p>{state.error.message}</p>
          {onRetry && (
            <button
              type="button"
              className="min-h-11 cursor-pointer rounded-control border border-primary px-4 py-2 font-semibold text-primary transition-colors hover:bg-card"
              onClick={onRetry}
            >
              حاول مجدداً
            </button>
          )}
        </div>
      );
    case 'success':
      if (isEmpty?.(state.data)) {
        return <p className="text-muted-foreground">{emptyMessage}</p>;
      }
      return children(state.data);
  }
}
