import type { ReactNode } from 'react';
import { useSeatTakeovers, type SeatTakeover } from '../../../../core';
import { Button, type ButtonProps } from '../../ui/Button';
import { useConfirm } from '../../ui/Confirm';

/** Takes over a seat for this device (seat:assign 'me'), asking first when the bot plays it. */
export function TakeSeatButton({
  code,
  takeover,
  children,
  ...button
}: { code: string; takeover: SeatTakeover; children?: ReactNode } & Omit<ButtonProps, 'onClick' | 'children'>) {
  const { take } = useSeatTakeovers(code);
  const [dialog, confirm] = useConfirm();
  const { seat } = takeover;
  const onClick = async () => {
    if (takeover.confirm) {
      const ok = await confirm({
        title: takeover.confirm,
        body: <p>The bot stops playing {seat.name}. You'll make {seat.name}'s decisions from this device.</p>,
        confirmLabel: `Play as ${seat.name}`,
      });
      if (!ok) return;
    }
    await take(seat.playerId);
  };
  return (
    <>
      <Button {...button} onClick={onClick}>
        {children ?? takeover.label}
      </Button>
      {dialog}
    </>
  );
}
