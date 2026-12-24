import { useState } from 'react';

export interface PendingAction<A extends unknown[]> {
  /** True while the promise returned by the last run is unsettled. */
  pending: boolean;
  /** Runs the action unless one is still pending. */
  run(...args: A): Promise<void>;
}

/**
 * Wraps a handler that may return a promise: while it is unsettled, `pending` is true and further runs
 * are ignored (buttons show a spinner and swallow repeated taps).
 */
export function usePendingAction<A extends unknown[]>(action: ((...args: A) => unknown) | undefined): PendingAction<A> {
  const [pending, setPending] = useState(false);
  const run = async (...args: A) => {
    if (pending || !action) return;
    const r = action(...args);
    if (r instanceof Promise) {
      setPending(true);
      try {
        await r;
      } finally {
        setPending(false);
      }
    }
  };
  return { pending, run };
}
