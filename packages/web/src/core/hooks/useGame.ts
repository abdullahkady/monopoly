import { useCallback, useEffect, useMemo } from 'react';
import { getPlayersToAct, type Player, type PlayerId, type PublicGameState } from '@monopoly/engine';
import type { RoomCode, RoomSnapshot, Seat } from '@monopoly/protocol';
import { deriveSeatContext, type SeatContext } from '../seats';
import { useCoreStore } from '../store';

export interface GameView extends SeatContext {
  room: RoomSnapshot | null;
  game: PublicGameState | null;
  players: Player[];
  currentPlayer: Player | null;
  /** Everyone the game is blocked on (engine getPlayersToAct), in engine order. */
  playersToAct: PlayerId[];
  /** Player and seat of `activeSeat` / `controlledSeat` for convenience. */
  activePlayer: Player | null;
  controlledPlayer: Player | null;
  paused: boolean;
  finished: boolean;
  winner: Player | null;
  player(id: PlayerId | null | undefined): Player | null;
  seat(id: PlayerId | null | undefined): Seat | null;
  /** Hot-seat: act as this seat of mine when nothing of mine is blocking. */
  setViewAs(id: PlayerId): void;
  /** Hot-seat: the user confirmed the device was handed to activeSeat. */
  acknowledgeHandoff(): void;
}

const EMPTY: PlayerId[] = [];

/** Game state of a room plus everything derived from "which seats does this device control". */
export function useGame(code: RoomCode): GameView {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const clientId = useCoreStore((s) => s.clientId);
  const viewAs = useCoreStore((s) => s.viewAs[code]);
  const handoffAck = useCoreStore((s) => s.handoffAck[code]);
  const game = room?.game ?? null;

  const playersToAct = useMemo(() => (game && game.phase !== 'game-over' ? getPlayersToAct(game) : EMPTY), [game]);

  const ctx = useMemo(
    () =>
      deriveSeatContext({
        seats: room?.seats ?? [],
        clientId,
        playersToAct,
        currentPlayerId: game?.players[game.currentPlayerIndex]?.id ?? null,
        bankrupt: game?.players.filter((p) => p.bankrupt).map((p) => p.id) ?? [],
        viewAs,
        handoffAck,
      }),
    [room?.seats, clientId, playersToAct, game, viewAs, handoffAck],
  );

  const player = useCallback((id: PlayerId | null | undefined) => game?.players.find((p) => p.id === id) ?? null, [game]);
  const seat = useCallback((id: PlayerId | null | undefined) => room?.seats.find((s) => s.playerId === id) ?? null, [room]);
  const setViewAs = useCallback((id: PlayerId) => useCoreStore.getState().setViewAs(code, id), [code]);
  const activeId = ctx.activeSeat?.playerId;
  const acknowledgeHandoff = useCallback(() => {
    if (activeId) useCoreStore.getState().acknowledgeHandoff(code, activeId);
  }, [code, activeId]);

  // Whoever opened the page holds the device: only later changes of seat need a handoff.
  useEffect(() => {
    if (activeId && handoffAck === undefined) useCoreStore.getState().acknowledgeHandoff(code, activeId);
  }, [code, activeId, handoffAck]);

  return useMemo(
    () => ({
      ...ctx,
      room,
      game,
      players: game?.players ?? [],
      currentPlayer: game?.players[game.currentPlayerIndex] ?? null,
      playersToAct,
      activePlayer: player(ctx.activeSeat?.playerId),
      controlledPlayer: player(ctx.controlledSeat?.playerId),
      paused: !!room?.paused,
      finished: room?.status === 'finished' || game?.phase === 'game-over',
      winner: player(game?.winner),
      player,
      seat,
      setViewAs,
      acknowledgeHandoff,
    }),
    [ctx, room, game, playersToAct, player, seat, setViewAs, acknowledgeHandoff],
  );
}
