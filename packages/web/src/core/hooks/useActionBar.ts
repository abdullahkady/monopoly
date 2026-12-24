import type { MouseEvent } from 'react';
import type { LegalActions, Player, PlayerId } from '@monopoly/engine';
import type { RoomCode, Seat } from '@monopoly/protocol';
import { ownedSpaces, spaceName } from '../board';
import { formatMoney } from '../format';
import { useGameUi } from '../gameUi';
import { actionBarHeadline, decisionShape, describeTurn, type ActionBarHeadline, type TurnDecision } from '../turnActions';
import { useActions, type ActionResult } from './useActions';
import type { AskConfirm } from './useConfirm';
import { useRoomTimers } from './useCountdown';
import { useGame } from './useGame';
import { useLegal } from './useLegal';
import { useTapGuard } from './useTapGuard';

export interface ActionBarModel {
  /** False before the game state arrived: render nothing. */
  ready: boolean;
  headline: ActionBarHeadline;
  /** Highlight the bar: this device has a decision to make. */
  myTurn: boolean;
  isMyTurn: boolean;
  finished: boolean;
  isSpectator: boolean;
  /** Decision countdown, when the room uses one. */
  timer: { seconds: number; low: boolean } | null;
  showSeatSwitcher: boolean;
  /** Remount key of the decision area: changes with the active seat and phase. */
  bodyKey: string;
  /** Put on the decision area (onClickCapture). */
  tapGuard: { onClickCapture(e: MouseEvent<HTMLElement>): void };
  /** "Auction: Illinois Avenue · $120" while an auction runs. */
  auctionLabel: string | null;
  openAuction(): void;
  openResults(): void;
  /** The seat this device acts as, with its legal actions; null for spectators and after the game. */
  turn: { legal: LegalActions; player: Player } | null;
}

export function useActionBarModel(code: RoomCode): ActionBarModel {
  const g = useGame(code);
  const legal = useLegal(code, g.controlledSeat?.playerId);
  const timers = useRoomTimers(code);
  const ui = useGameUi();
  const game = g.game;
  const bodyKey = `${g.activeSeat?.playerId ?? 'none'}-${game?.phase}-${g.finished}`;
  // The second tap of a double-tap must not land on whatever slid under the finger (Buy, Trade, ...).
  const tapGuard = useTapGuard(`${bodyKey}:${g.paused}:${g.isMyTurn ? decisionShape(legal) : ''}`);

  const actor = g.controlledPlayer;
  const waitingSeat = g.waitingOn[0] ?? null;
  const headline = actionBarHeadline({
    finished: g.finished,
    paused: g.paused,
    isMyTurn: g.isMyTurn,
    isHotSeat: g.isHotSeat,
    phase: game?.phase,
    winner: g.winner,
    actor,
    current: g.currentPlayer,
    waitingSeat,
    waiting: waitingSeat ? g.player(waitingSeat.playerId) : null,
  });
  const auction = game?.auction && !g.paused ? game.auction : null;

  return {
    ready: !!game,
    headline,
    myTurn: g.isMyTurn && !g.paused,
    isMyTurn: g.isMyTurn,
    finished: g.finished,
    isSpectator: g.isSpectator,
    timer:
      timers.decision.active && !g.finished ? { seconds: timers.decision.seconds, low: timers.decision.seconds <= 10 } : null,
    showSeatSwitcher: g.isHotSeat && !g.finished,
    bodyKey,
    tapGuard,
    auctionLabel: auction ? `Auction: ${spaceName(auction.space)} · ${formatMoney(auction.highestBid)}` : null,
    openAuction: () => ui.open({ kind: 'auction' }),
    openResults: () => ui.open({ kind: 'results' }),
    turn: !g.isSpectator && legal && actor && !g.finished ? { legal, player: actor } : null,
  };
}

export interface TurnActionsModel {
  decision: TurnDecision;
  roll(): ActionResult;
  endTurn(): ActionResult;
  payJailFine(): ActionResult;
  playJailCard(): ActionResult;
  buy(): ActionResult;
  decline(): ActionResult;
  payDebt(): ActionResult;
  payIncomeTax(choice: 'flat' | 'percent'): ActionResult;
  /** Opens the manage sheet to sell or mortgage. */
  raiseCash(): void;
  /** Opens the title deed of the property on offer. */
  openOffer(): void;
  /** Asks (via `ask`), then declares bankruptcy. */
  declareBankruptcy(): Promise<void>;
}

/** The decision buttons for the seat the game is waiting on; `ask` shows the theme's confirm dialog. */
export function useTurnActionsModel(code: RoomCode, legal: LegalActions, player: Player, ask: AskConfirm): TurnActionsModel {
  const actions = useActions(code);
  const g = useGame(code);
  const ui = useGameUi();
  const decision = describeTurn(g.game!, legal, player);
  const id = player.id;
  return {
    decision,
    roll: () => actions.roll(id),
    endTurn: () => actions.endTurn(id),
    payJailFine: () => actions.payJailFine(id),
    playJailCard: () => actions.useJailCard(id),
    buy: () => actions.buy(id),
    decline: () => actions.decline(id),
    payDebt: () => actions.payDebt(id),
    payIncomeTax: (choice) => actions.chooseIncomeTax(id, choice),
    raiseCash: () => ui.open({ kind: 'manage' }),
    openOffer: () => {
      if (decision.kind === 'buy' && decision.offer) ui.open({ kind: 'space', index: decision.offer.index });
    },
    declareBankruptcy: async () => {
      const to = decision.kind === 'debt' ? decision.to : 'the bank';
      const ok = await ask({
        title: 'Declare bankruptcy?',
        message: `${player.name} will leave the game and everything goes to ${to}. This can't be undone.`,
        confirmLabel: 'Declare bankruptcy',
        danger: true,
      });
      if (ok) await actions.declareBankruptcy(id);
    },
  };
}

export interface ManageTradeModel {
  /** Neither button applies: render nothing. */
  hidden: boolean;
  showManage: boolean;
  /** Something can be built (badge on Manage). */
  canBuild: boolean;
  showTrade: boolean;
  openManage(): void;
  openTrade(): void;
}

/** Always-available Manage / Trade buttons for the controlled seat. */
export function useManageTradeModel(code: RoomCode, legal: LegalActions): ManageTradeModel {
  const g = useGame(code);
  const ui = useGameUi();
  const owns = g.game ? ownedSpaces(g.game, legal.player).length : 0;
  return {
    hidden: !owns && !legal.canProposeTrade,
    showManage: owns > 0,
    canBuild: legal.buildable.length > 0,
    showTrade: legal.canProposeTrade,
    openManage: () => ui.open({ kind: 'manage' }),
    openTrade: () => ui.open({ kind: 'trade' }),
  };
}

export interface SeatSwitcherModel {
  /** This device's seats still in the game. */
  seats: Seat[];
  value: PlayerId | '';
  /** Locked while only one of my seats can make the pending decision. */
  disabled: boolean;
  select(playerId: PlayerId): void;
}

/** Hot-seat: which of this device's players manages / trades when nothing is blocking on them. Null with < 2 seats. */
export function useSeatSwitcher(code: RoomCode): SeatSwitcherModel | null {
  const g = useGame(code);
  const seats = g.mySeats.filter((s) => !g.player(s.playerId)?.bankrupt);
  if (seats.length < 2) return null;
  return {
    seats,
    value: g.controlledSeat?.playerId ?? '',
    disabled: g.isMyTurn && g.playersToAct.filter((p) => g.myPlayerIds.includes(p)).length < 2,
    select: g.setViewAs,
  };
}
