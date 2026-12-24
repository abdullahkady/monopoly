import type { ReactNode } from 'react';
import { useTakeSeat, type SeatTakeover } from '../../../../core';
import { Button, type ButtonProps } from '../../ui/Button';
import { useAskConfirm } from '../../ui/Confirm';

/** Takes over a seat for this device (seat:assign 'me'), asking first when the bot plays it. */
export function TakeSeatButton({
  code,
  takeover,
  children,
  ...button
}: { code: string; takeover: SeatTakeover; children?: ReactNode } & Omit<ButtonProps, 'onClick' | 'children'>) {
  const [dialog, ask] = useAskConfirm();
  const take = useTakeSeat(code, takeover, ask);
  return (
    <>
      <Button {...button} onClick={take}>
        {children ?? takeover.label}
      </Button>
      {dialog}
    </>
  );
}
