import { useCallback, useEffect, useState } from 'react';
import { type ApiError, toApiError } from '../api/client';

export type AsyncState<T> =
  { status: 'loading' } | { status: 'error'; error: ApiError } | { status: 'success'; data: T };

interface SettledResult<T> {
  load: (signal: AbortSignal) => Promise<T>;
  attempt: number;
  state: AsyncState<T>;
}

/**
 * Runs `load` on mount, whenever `load` changes, and on retry(). Aborts superseded requests.
 *
 * `load` must be stable: define it at module level, or wrap it in useCallback with the values it
 * depends on (e.g. a route ID). A new function every render would refetch on every render.
 */
export function useAsync<T>(load: (signal: AbortSignal) => Promise<T>) {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<SettledResult<T> | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    load(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) {
          setSettled({ load, attempt, state: { status: 'success', data } });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setSettled({ load, attempt, state: { status: 'error', error: toApiError(error) } });
        }
      },
    );

    return () => controller.abort();
  }, [load, attempt]);

  // A result only counts if it belongs to the current request; otherwise we are loading.
  // Deriving this avoids showing stale data from a previous `load` or attempt.
  const isCurrent = settled !== null && settled.load === load && settled.attempt === attempt;
  const state: AsyncState<T> = isCurrent ? settled.state : { status: 'loading' };

  const retry = useCallback(() => setAttempt((current) => current + 1), []);

  return { state, retry };
}
