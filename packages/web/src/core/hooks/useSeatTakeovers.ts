import { useCallback, useMemo } from 'react';
import type { PlayerId } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { seatTakeovers, type SeatTakeover } from '../seats';
import { useCoreStore } from '../store';
import { useActions, type ActionResult } from './useActions';

export interface SeatTakeoversView {
  /** Every seat this device can take right now, reclaims first. Empty outside a running game. */
  all: SeatTakeover[];
  /** Seats that were mine (show these prominently, also to players who still hold another seat). */
  reclaims: SeatTakeover[];
  forSeat(playerId: PlayerId): SeatTakeover | null;
  /** seat:assign { kind: 'me' }. Themes ask `takeover.confirm` first when it is set. */
  take(playerId: PlayerId): ActionResult;
}

const NONE: PlayerId[] = [];

export function useSeatTakeovers(code: RoomCode): SeatTakeoversView {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const clientId = useCoreStore((s) => s.clientId);
  const held = useCoreStore((s) => s.heldSeats[code] ?? NONE);
  const actions = useActions(code);

  const all = useMemo(
    () =>
      room
        ? seatTakeovers({
            seats: room.seats,
            clientId,
            status: room.status,
            bankrupt: room.game?.players.filter((p) => p.bankrupt).map((p) => p.id) ?? [],
            heldBefore: held,
          })
        : [],
    [room, clientId, held],
  );
  const take = useCallback((playerId: PlayerId) => actions.assignSeat(playerId, { kind: 'me' }), [actions]);

  return useMemo(
    () => ({
      all,
      reclaims: all.filter((t) => t.reason === 'reclaim'),
      forSeat: (playerId) => all.find((t) => t.seat.playerId === playerId) ?? null,
      take,
    }),
    [all, take],
  );
}
