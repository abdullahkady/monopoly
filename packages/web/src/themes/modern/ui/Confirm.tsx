import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Sheet } from './Sheet';

interface ConfirmOptions {
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
}

/** `const [dialog, confirm] = useConfirm(); if (await confirm({...})) ...` — render `dialog` somewhere. */
export function useConfirm(): [ReactNode, (opts: ConfirmOptions) => Promise<boolean>] {
  const [opts, setOpts] = useState<ConfirmOptions | null>(null);
  const resolver = useRef<(v: boolean) => void>();

  const confirm = useCallback((o: ConfirmOptions) => {
    setOpts(o);
    return new Promise<boolean>((resolve) => {
      resolver.current = resolve;
    });
  }, []);

  const finish = (v: boolean) => {
    resolver.current?.(v);
    resolver.current = undefined;
    setOpts(null);
  };

  const dialog = (
    <Sheet
      open={!!opts}
      onClose={() => finish(false)}
      title={opts?.title}
      size="sm"
      footer={
        <>
          <Button onClick={() => finish(false)}>Cancel</Button>
          <Button variant={opts?.danger ? 'danger' : 'primary'} onClick={() => finish(true)}>
            {opts?.confirmLabel}
          </Button>
        </>
      }
    >
      {opts?.body}
    </Sheet>
  );
  return [dialog, confirm];
}
