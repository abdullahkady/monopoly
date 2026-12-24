import { useState } from 'react';
import type { Player, PlayerId, SpaceIndex } from '@monopoly/engine';
import type { RoomCode, Seat } from '@monopoly/protocol';
import { propertiesByGroup, type PropertyGroupView } from '../board';
import { formatDuration } from '../format';
import type { EventLine } from '../formatEvent';
import { useGameUi } from '../gameUi';
import { ownershipStrip, playerOrder, seatBadges, type OwnershipStripGroup, type SeatBadge } from '../playerPanel';
import type { SeatTakeover } from '../seats';
import { netWorth } from '../selectors';
import { useActions, type ActionResult } from './useActions';
import { useAppNavigation } from './useNavigation';
import { useRoomTimers } from './useCountdown';
import { useGame } from './useGame';
import { useLegal } from './useLegal';
import { useEventFeed } from './useLiveEvents';
import { useRoom } from './useRoom';
import { useSeatTakeovers } from './useSeatTakeovers';

export interface PlayerListModel {
  /** False before the game state arrived: render nothing. */
  ready: boolean;
  players: { player: Player; seat: Seat | null; expanded: boolean; toggle(): void }[];
}

/** Player cards in display order; at most one is expanded. */
export function usePlayerListModel(code: RoomCode): PlayerListModel {
  const g = useGame(code);
  const [expanded, setExpanded] = useState<PlayerId | null>(null);
  return {
    ready: !!g.game,
    players: playerOrder(g.players).map((p) => ({
      player: p,
      seat: g.seat(p.id),
      expanded: expanded === p.id,
      toggle: () => setExpanded((e) => (e === p.id ? null : p.id)),
    })),
  };
}

export interface PlayerCardModel {
  /** It's this player's turn (and the game isn't over). */
  current: boolean;
  /** Seat controlled by this device. */
  mine: boolean;
  worth: number;
  badges: SeatBadge[];
  groups: PropertyGroupView[];
  strip: OwnershipStripGroup[];
  /** The controlled seat may propose a trade to this player. */
  canTrade: boolean;
  /** This device can take the seat (reclaim, open, offline or bot). */
  takeover: SeatTakeover | null;
  /** `takeover` when it is this device's own former seat (shown prominently). */
  reclaim: SeatTakeover | null;
  openSpace(index: SpaceIndex): void;
  proposeTrade(): void;
}

export function usePlayerCardModel(code: RoomCode, player: Player, seat: Seat | null): PlayerCardModel {
  const g = useGame(code);
  const ui = useGameUi();
  const legal = useLegal(code, g.controlledSeat?.playerId);
  const takeover = useSeatTakeovers(code).forSeat(player.id);
  const game = g.game!;
  const current = !g.finished && g.currentPlayer?.id === player.id;
  const mine = g.myPlayerIds.includes(player.id);
  const groups = propertiesByGroup(game, player.id);
  return {
    current,
    mine,
    worth: netWorth(game, player.id),
    badges: seatBadges(player, seat, { mine, current }),
    groups,
    strip: ownershipStrip(groups),
    canTrade: !!legal?.canProposeTrade && !mine && !player.bankrupt && g.controlledSeat?.playerId !== player.id,
    takeover,
    reclaim: takeover?.reason === 'reclaim' ? takeover : null,
    openSpace: (index) => ui.open({ kind: 'space', index }),
    proposeTrade: () => ui.open({ kind: 'trade', partner: player.id }),
  };
}

export interface EventLogLine extends EventLine {
  /** First line of a turn. */
  newTurn: boolean;
  /** Show "T12" (new turns except the newest line). */
  showTurnNumber: boolean;
  /** Colour of the main player mentioned. */
  color: string | undefined;
}

/** Game log, newest first. */
export function useEventLogModel(code: RoomCode, limit = 120): EventLogLine[] {
  const lines = useEventFeed(code, { limit });
  const g = useGame(code);
  return lines.map((l, i) => {
    const newTurn = l.type === 'TURN_STARTED';
    return { ...l, newTurn, showTurnNumber: newTurn && i > 0, color: g.player(l.players[0])?.color };
  });
}

export interface GameHeaderModel {
  /** False before the room and game state arrived: render nothing. */
  ready: boolean;
  roomName: string;
  roomCode: string;
  turnNumber: number;
  /** Game time limit countdown; `low` under five minutes. */
  timeLeft: { text: string; low: boolean } | null;
  /** Open trades involving my seats; null when there are none. */
  trades: { incoming: number; label: string } | null;
  canPause: boolean;
  pause(): ActionResult;
  goHome(): void;
  openTrades(): void;
  openMenu(): void;
}

export function useGameHeaderModel(code: RoomCode): GameHeaderModel {
  const { room, isHost } = useRoom(code);
  const g = useGame(code);
  const timers = useRoomTimers(code);
  const actions = useActions(code);
  const nav = useAppNavigation();
  const ui = useGameUi();
  const mine = new Set(g.myPlayerIds);
  const open = g.game?.trades.filter((t) => t.status === 'open') ?? [];
  const incoming = open.filter((t) => mine.has(t.to)).length;
  const outgoing = open.filter((t) => mine.has(t.from)).length;
  const { timeLimit } = timers;
  return {
    ready: !!room && !!g.game,
    roomName: room?.name ?? '',
    roomCode: room?.code ?? '',
    turnNumber: g.game?.turnNumber ?? 0,
    timeLeft: timeLimit.active ? { text: formatDuration(timeLimit.remainingMs), low: timeLimit.remainingMs < 5 * 60_000 } : null,
    trades: incoming > 0 || outgoing > 0 ? { incoming, label: `Trades (${incoming} incoming)` } : null,
    canPause: !g.finished && !g.paused && (isHost || g.mySeats.length > 0),
    pause: actions.pause,
    goHome: nav.goHome,
    openTrades: () => ui.open({ kind: 'trades' }),
    openMenu: () => ui.open({ kind: 'menu' }),
  };
}
