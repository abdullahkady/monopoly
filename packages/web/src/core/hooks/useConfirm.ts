import { useCallback, useRef, useState } from 'react';

export interface ConfirmState<O> {
  /** Options of the open confirmation, or null when none is open. */
  options: O | null;
  /** Opens the confirmation; resolves true (confirmed) or false (cancelled / dismissed). */
  confirm(options: O): Promise<boolean>;
  /** Close with an answer. */
  finish(confirmed: boolean): void;
}

/** Promise-based confirmation state; the theme renders `options` in its own dialog. */
export function useConfirmState<O>(): ConfirmState<O> {
  const [options, setOptions] = useState<O | null>(null);
  const resolver = useRef<(v: boolean) => void>();

  const confirm = useCallback((o: O) => {
    setOptions(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = useCallback((v: boolean) => {
    resolver.current?.(v);
    resolver.current = undefined;
    setOptions(null);
  }, []);

  return { options, confirm, finish };
}
