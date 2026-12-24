import type { RoomCode } from '@monopoly/protocol';
import type { SeatTakeover } from '../seats';
import type { AskConfirm } from './useConfirm';
import { useSeatTakeovers } from './useSeatTakeovers';

/** Takes over a seat for this device (seat:assign 'me'), asking first (via `ask`) when the bot plays it. */
export function useTakeSeat(code: RoomCode, takeover: SeatTakeover, ask: AskConfirm): () => Promise<void> {
  const { take } = useSeatTakeovers(code);
  const { seat } = takeover;
  return async () => {
    if (takeover.confirm) {
      const ok = await ask({
        title: takeover.confirm,
        message: `The bot stops playing ${seat.name}. You'll make ${seat.name}'s decisions from this device.`,
        confirmLabel: `Play as ${seat.name}`,
      });
      if (!ok) return;
    }
    await take(seat.playerId);
  };
}

export interface SpectatorModel {
  /** "You're watching this game." / "… take your seat back:" */
  hint: string;
  /** Every seat this device can take, reclaims first. */
  takeovers: SeatTakeover[];
  /** Seats that were mine; offered even to players who still hold another seat. */
  reclaims: SeatTakeover[];
}

export function useSpectatorModel(code: RoomCode): SpectatorModel {
  const { all, reclaims } = useSeatTakeovers(code);
  return {
    hint: !all.length
      ? "You're watching this game."
      : reclaims.length
        ? 'You played here before — take your seat back:'
        : "You're watching. You can take over a seat:",
    takeovers: all,
    reclaims,
  };
}
