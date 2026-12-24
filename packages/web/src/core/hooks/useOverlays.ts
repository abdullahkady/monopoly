import { useEffect } from 'react';
import type { Player } from '@monopoly/engine';
import type { RoomCode, RoomMember, RoomSnapshot, Seat } from '@monopoly/protocol';
import { pauseReason, seatsNeedingHelp, seatStatus } from '../gameDialogs';
import { useGameUi } from '../gameUi';
import { seatPermissions } from '../lobby';
import type { SeatTakeover } from '../seats';
import { standings, type Standing } from '../selectors';
import { useActions, type ActionResult } from './useActions';
import { useGame } from './useGame';
import { useCardReveal, type CardView } from './useLiveEvents';
import { useAppNavigation } from './useNavigation';
import { useRoom } from './useRoom';
import { useSeatTakeovers } from './useSeatTakeovers';
import { useSession } from './useSession';

export interface PauseOverlayModel {
  /** Paused while playing: show the overlay. */
  show: boolean;
  room: RoomSnapshot | null;
  reason: string;
  /** Seats someone could take over (or that were mine), with the hint above them. */
  needsHelp: Seat[];
  helpHint: string;
  canResume: boolean;
  resume(): ActionResult;
  menuLabel: string;
  openMenu(): void;
}

export function usePauseOverlayModel(code: RoomCode): PauseOverlayModel {
  const view = useRoom(code);
  const g = useGame(code);
  const ui = useGameUi();
  const actions = useActions(code);
  const { reclaims } = useSeatTakeovers(code);
  const room = view.room;
  const pause = room?.paused ?? null;
  const show = !!room && !!pause && !g.finished;
  const reclaimIds = new Set(reclaims.map((t) => t.seat.playerId));
  const needsHelp = show && room ? seatsNeedingHelp(room.seats, g.players, reclaimIds) : [];
  return {
    show,
    room,
    reason: show && room && pause ? pauseReason(pause, room, (id) => g.seat(id)?.name ?? id) : '',
    needsHelp,
    helpHint: needsHelp.every((s) => reclaimIds.has(s.playerId))
      ? 'You played here before — take your seat back:'
      : 'Wait for them to come back, or let someone else take over:',
    canResume: view.isHost || g.mySeats.length > 0,
    resume: () => actions.resume(),
    menuLabel: view.isHost ? 'Rules & menu' : 'Menu',
    openMenu: () => ui.open({ kind: 'menu' }),
  };
}

export interface SeatFixModel {
  /** "Open seat", "Played by the bot", ... */
  status: string;
  /** My former seat: offer it back (with the takeover button). */
  reclaim: SeatTakeover | null;
  canTake: boolean;
  take(): ActionResult;
  canHandToBot: boolean;
  handToBot(): ActionResult;
  /** Connected members I can give the seat to (empty: hide the picker). */
  giveTo: RoomMember[];
  give(clientId: string): ActionResult | undefined;
}

/** What a member can do about one seat of a paused game. */
export function useSeatFixModel(code: RoomCode, seat: Seat, room: RoomSnapshot): SeatFixModel {
  const { clientId } = useSession();
  const actions = useActions(code);
  const takeover = useSeatTakeovers(code).forSeat(seat.playerId);
  const perms = seatPermissions(seat, room, clientId);
  const others = room.members.filter((m) => m.connected && m.clientId !== clientId);
  return {
    status: seatStatus(seat, room.members),
    reclaim: takeover?.reason === 'reclaim' ? takeover : null,
    canTake: perms.canTake,
    take: () => actions.assignSeat(seat.playerId, { kind: 'me' }),
    canHandToBot: perms.canHandToBot,
    handToBot: () => actions.assignSeat(seat.playerId, { kind: 'bot' }),
    giveTo: perms.canAssignToOthers ? others : [],
    give: (to) => (to ? actions.assignSeat(seat.playerId, { kind: 'client', clientId: to }) : undefined),
  };
}

export interface GameOverModel {
  show: boolean;
  winner: Player | null;
  /** "You win!" / "Winner". */
  winnerLabel: string;
  endReason: 'time-limit' | 'resignation' | 'bankruptcy' | null;
  standings: Standing[];
  goHome(): void;
}

export function useGameOverModel(code: RoomCode, open: boolean): GameOverModel {
  const g = useGame(code);
  const nav = useAppNavigation();
  const game = g.game;
  const winner = g.winner;
  const iWon = !!winner && g.myPlayerIds.includes(winner.id);
  return {
    show: open && g.finished && !!game,
    winner,
    winnerLabel: iWon && !g.isHotSeat ? 'You win!' : 'Winner',
    endReason: game?.endReason ?? null,
    standings: game ? standings(game) : [],
    goHome: nav.goHome,
  };
}

/**
 * Hot-seat: the seat to hand the device to (null: no handoff). Skipped during auctions, where bids are
 * public and the bidder changes every few seconds.
 */
export function useHandoffModel(code: RoomCode): { seat: Seat; player: Player; acknowledge(): void } | null {
  const g = useGame(code);
  const seat = g.needsHandoff && !g.paused && !g.finished && g.game?.phase !== 'auction' ? g.activeSeat : null;
  const player = seat ? g.player(seat.playerId) : null;
  return seat && player ? { seat, player, acknowledge: g.acknowledgeHandoff } : null;
}

/** The freshly drawn card to show (null when none or `suppressed`); dismissed on tap or after `showMs`. */
export function useTimedCardReveal(code: RoomCode, showMs: number, suppressed = false): { card: CardView | null; dismiss(): void } {
  const { reveal, dismiss } = useCardReveal(code);

  useEffect(() => {
    if (!reveal) return;
    const t = setTimeout(dismiss, showMs);
    return () => clearTimeout(t);
    // `dismiss` is recreated every render; the timer belongs to the card.
  }, [reveal?.id]);

  return { card: suppressed ? null : reveal, dismiss };
}
