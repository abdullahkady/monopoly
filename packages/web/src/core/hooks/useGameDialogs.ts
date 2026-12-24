import { useEffect, useState } from 'react';
import type { Player, PlayerId } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { GROUP_COLORS } from '../colors';
import { formatMoney } from '../format';
import { useGameUi } from '../gameUi';
import { useActions } from './useActions';
import { useAuction, type AuctionView } from './useAuction';
import type { ConfirmRequest } from './useConfirm';
import { useGame } from './useGame';
import { useLiveEvents } from './useLiveEvents';
import { useAppNavigation } from './useNavigation';
import { useNotices } from './usePreferences';
import { useRoom } from './useRoom';
import { useRoomRules, type RulesEditor } from './useRulesEditor';

export interface GameDialogsModel {
  /** Auctions pop open for everyone (bidders can't dismiss); observers may minimise until the next auction. */
  auctionOpen: boolean;
  minimizeAuction(): void;
  /** Final standings: shown once when the game ends, and again from "Final standings". */
  resultsOpen: boolean;
  closeResults(): void;
  /** Hide the card reveal behind the hot-seat handoff. */
  cardSuppressed: boolean;
}

/** Which game overlays are open, plus the "trade offer received" notice. */
export function useGameDialogsModel(code: RoomCode): GameDialogsModel {
  const ui = useGameUi();
  const g = useGame(code);
  const auction = useAuction(code);
  const { push } = useNotices();
  const panel = ui.panel;

  const auctionKey = g.game?.auction ? `${g.game.turnNumber}-${g.game.auction.space}` : null;
  const [minimized, setMinimized] = useState<string | null>(null);
  const myBid = !!auction?.mySeat && auction.canPass;
  const [resultsDismissed, setResultsDismissed] = useState(false);

  useLiveEvents(code, (e) => {
    if (e.type === 'TRADE_PROPOSED' && g.myPlayerIds.includes(e.to)) {
      const from = g.player(e.from)?.name ?? 'Someone';
      const to = g.isHotSeat ? ` to ${g.player(e.to)?.name ?? ''}` : '';
      push({ level: 'info', message: `${from} sent a trade offer${to}. Open Trades to respond.`, code });
    }
  });

  return {
    auctionOpen: !!auctionKey && !g.paused && (myBid || panel?.kind === 'auction' || (minimized !== auctionKey && panel === null)),
    minimizeAuction: () => {
      setMinimized(auctionKey);
      if (panel?.kind === 'auction') ui.close();
    },
    resultsOpen: panel?.kind === 'results' || (!resultsDismissed && panel === null),
    closeResults: () => {
      setResultsDismissed(true);
      ui.close();
    },
    cardSuppressed: g.needsHandoff && g.game?.phase !== 'auction',
  };
}

export interface AuctionSheetModel {
  a: AuctionView;
  /** Colour band of the property card. */
  band: string;
  subtitle: string;
  /** One of my seats has to bid now (the sheet can't be dismissed). */
  myTurn: boolean;
  /** Everyone still in the game, marking who is still bidding and whose turn it is. */
  bidders: { player: Player; active: boolean; current: boolean }[];
  /** "Your bid" / "Alice, your bid". */
  turnLabel: string;
  waitLabel: string;
  /** Custom bid amount and its limits. */
  custom: number;
  setCustom(amount: number): void;
  customMin: number;
  customMax: number;
  canBidCustom: boolean;
  bidCustom(): void;
}

/** The running auction for the auction sheet; null without one. */
export function useAuctionSheetModel(code: RoomCode): AuctionSheetModel | null {
  const a = useAuction(code);
  const g = useGame(code);
  const [custom, setCustom] = useState(0);
  const minBid = a?.minBid ?? null;

  useEffect(() => {
    if (minBid !== null) setCustom(minBid);
  }, [minBid]);

  if (!a || !a.space) return null;
  const space = a.space;
  const customMin = minBid ?? 1;
  return {
    a,
    band: space.kind === 'street' ? GROUP_COLORS[space.group] : '#2b2b2b',
    subtitle: `${space.name} · list price ${formatMoney(space.price)}`,
    myTurn: !!a.mySeat && a.canPass,
    bidders: g.players
      .filter((p) => !p.bankrupt)
      .map((p) => ({ player: p, active: a.auction.activeBidders.includes(p.id), current: a.auction.currentBidder === p.id })),
    turnLabel: g.isHotSeat && a.me ? `${a.me.name}, your bid` : 'Your bid',
    waitLabel: a.currentBidder ? `Waiting for ${a.currentBidder.name} to bid or drop out…` : 'Waiting…',
    custom,
    setCustom,
    customMin,
    customMax: Math.max(customMin, a.maxBid),
    canBidCustom: minBid !== null && custom <= a.maxBid && custom >= customMin,
    bidCustom: () => a.bid(custom),
  };
}

export interface MenuModel {
  roomName: string | null;
  isHost: boolean;
  /** House rules of the room (editable by the host while paused). */
  rules: RulesEditor | null;
  editingRules: boolean;
  toggleEditRules(): void;
  appearanceOpen: boolean;
  setAppearanceOpen(open: boolean): void;
  finished: boolean;
  /** My seats still in the game that can resign (empty when not playing). */
  resignable: { playerId: PlayerId; label: string; resign(): Promise<void> }[];
  openResults(): void;
  leave(): Promise<void>;
  deleteRoom(): Promise<void>;
}

/** Game menu: rules, appearance, resign, leave, end game. `ask` shows the theme's confirm dialog. */
export function useMenuModel(code: RoomCode, onClose: () => void, ask: (request: ConfirmRequest) => Promise<boolean>): MenuModel {
  const view = useRoom(code);
  const g = useGame(code);
  const rules = useRoomRules(code);
  const actions = useActions(code);
  const nav = useAppNavigation();
  const ui = useGameUi();
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const [editingRules, setEditingRules] = useState(false);
  const playing = !!g.game && !g.finished;
  const mine = g.mySeats.filter((s) => !g.player(s.playerId)?.bankrupt);

  const leave = async () => {
    const ok =
      !playing ||
      mine.length === 0 ||
      (await ask({
        title: 'Leave the game?',
        message: 'Your seats become vacant. Anyone in the room (or you, if you come back) can take them over.',
        confirmLabel: 'Leave',
        danger: true,
      }));
    if (!ok) return;
    await actions.leave();
    nav.goHome();
  };

  const resign = async (playerId: PlayerId, name: string) => {
    const ok = await ask({
      title: mine.length > 1 ? `Resign ${name}?` : 'Resign from the game?',
      message: 'All properties go back to the bank and the player is out of the game.',
      confirmLabel: 'Resign',
      danger: true,
    });
    if (ok) {
      await actions.resign(playerId);
      onClose();
    }
  };

  const deleteRoom = async () => {
    const ok = await ask({
      title: 'End the game for everyone?',
      message: 'The room is closed and everyone is sent home.',
      confirmLabel: 'End game',
      danger: true,
    });
    if (ok) {
      await actions.deleteRoom();
      nav.goHome();
    }
  };

  return {
    roomName: view.room?.name ?? null,
    isHost: view.isHost,
    rules,
    editingRules,
    toggleEditRules: () => setEditingRules((v) => !v),
    appearanceOpen,
    setAppearanceOpen,
    finished: g.finished,
    resignable: playing
      ? mine.map((s) => ({ playerId: s.playerId, label: `Resign${mine.length > 1 ? ` ${s.name}` : ''}`, resign: () => resign(s.playerId, s.name) }))
      : [],
    openResults: () => ui.open({ kind: 'results' }),
    leave,
    deleteRoom,
  };
}
