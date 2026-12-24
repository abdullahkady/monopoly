import type { ReactNode } from 'react';
import { useConfirmState, type AskConfirm } from '../../../core';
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
  const { options: opts, confirm, finish } = useConfirmState<ConfirmOptions>();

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

/** useConfirm for core models: the request's message becomes the dialog's paragraph. */
export function useAskConfirm(): [ReactNode, AskConfirm] {
  const [dialog, confirm] = useConfirm();
  return [dialog, ({ message, ...request }) => confirm({ ...request, body: <p>{message}</p> })];
}
