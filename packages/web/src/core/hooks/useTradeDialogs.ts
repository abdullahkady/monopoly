import { useEffect } from 'react';
import type { Player, PlayerId, SpaceIndex, TradeOffer, TradeOfferSide } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { useGameUi } from '../gameUi';
import { tradeFromPerspective, type TradeSide } from '../trade';
import { useActions, type ActionResult } from './useActions';
import { useGame } from './useGame';
import { useLegal } from './useLegal';
import { useTradeBuilder, type TradeBuilder } from './useTradeBuilder';

export interface TradeSideEditor {
  side: TradeSide;
  owner: Player;
  /** "You give" / "Bob gives". */
  heading: string;
  properties: SpaceIndex[];
  selected(index: SpaceIndex): boolean;
  toggle(index: SpaceIndex): void;
  cash: number;
  maxCash: number;
  setCash(amount: number): void;
  jailCards: number;
  /** 0 when neither side has a jail card to trade (hide the field). */
  maxJailCards: number;
  setJailCards(count: number): void;
}

export interface TradeComposerModel {
  b: TradeBuilder;
  open: boolean;
  title: string;
  /** "As Alice" in hot-seat. */
  subtitle: string | undefined;
  isCounter: boolean;
  /** Both sides, for the compose step (null on the other steps). */
  sides: [TradeSideEditor, TradeSideEditor] | null;
  /** Validation error worth showing while composing (not the "empty trade" one). */
  composeError: string | null;
  mortgagedOf(index: SpaceIndex): boolean;
  submit(): Promise<void>;
}

/** Trade composer state (partner → compose → review); starts over whenever the sheet opens or its target changes. */
export function useTradeComposerModel(
  code: RoomCode,
  { open, onClose, partner, counter }: { open: boolean; onClose(): void; partner?: PlayerId; counter?: TradeOffer },
): TradeComposerModel {
  const g = useGame(code);
  const b = useTradeBuilder(code, g.controlledSeat?.playerId ?? null);
  const { reset, counter: startCounter } = b;

  useEffect(() => {
    if (!open) return;
    if (counter) startCounter(counter);
    else reset(partner ?? null);
    // Only when the sheet opens or its target changes, not on every builder update.
  }, [open, partner, counter?.id]);

  const me = b.me;
  const editor = (side: TradeSide, owner: Player): TradeSideEditor => {
    const draft = b.draft[side];
    const give = side === 'give';
    return {
      side,
      owner,
      heading: give ? 'You give' : `${owner.name} gives`,
      properties: give ? b.limits.giveProperties : b.limits.receiveProperties,
      selected: (i) => draft.properties.includes(i),
      toggle: (i) => b.toggleProperty(side, i),
      cash: draft.cash,
      maxCash: give ? b.limits.giveCash : b.limits.receiveCash,
      setCash: (v) => b.setCash(side, v),
      jailCards: draft.jailCards,
      maxJailCards: give ? b.limits.giveJailCards : b.limits.receiveJailCards,
      setJailCards: (v) => b.setJailCards(side, v),
    };
  };
  const [firstError] = b.errors;

  return {
    b,
    open: open && !!me,
    title: counter ? 'Counter-offer' : b.partner && b.step !== 'partner' ? `Trade with ${b.partner.name}` : 'Trade with…',
    subtitle: me && g.isHotSeat ? `As ${me.name}` : undefined,
    isCounter: !!counter,
    sides: me && b.partner && b.step === 'compose' ? [editor('give', me), editor('receive', b.partner)] : null,
    composeError:
      b.step === 'compose' && firstError && !(b.errors.length === 1 && firstError === 'Add something to the trade.') ? firstError : null,
    mortgagedOf: (i) => !!g.game?.properties[i]?.mortgaged,
    submit: async () => {
      const res = await b.submit();
      if (res.ok) onClose();
    },
  };
}

/** Open trades involving my seats, each with the seat that sees it (recipient first). */
export function useOpenTrades(code: RoomCode): { trade: TradeOffer; viewer: PlayerId }[] {
  const g = useGame(code);
  const mine = new Set(g.myPlayerIds);
  return (g.game?.trades ?? [])
    .filter((t) => t.status === 'open' && (mine.has(t.to) || mine.has(t.from)))
    .map((t) => ({ trade: t, viewer: mine.has(t.to) ? t.to : t.from }));
}

export interface TradeCardModel {
  me: Player;
  other: Player;
  incoming: boolean;
  isHotSeat: boolean;
  /** Both sides, top first: incoming shows what I get then give; outgoing what they get then I get. */
  sides: { label: string; side: TradeOfferSide }[];
  canAccept: boolean;
  canCancel: boolean;
  mortgagedOf(index: SpaceIndex): boolean;
  accept(): ActionResult;
  reject(): ActionResult;
  withdraw(): ActionResult;
  /** Opens the composer with a counter-offer as the viewing seat. */
  counter(): void;
}

/** One open trade as seen by `viewer`; null while the players aren't known. */
export function useTradeCardModel(code: RoomCode, trade: TradeOffer, viewer: PlayerId): TradeCardModel | null {
  const g = useGame(code);
  const ui = useGameUi();
  const legal = useLegal(code, viewer);
  const actions = useActions(code);
  const view = tradeFromPerspective(trade, viewer);
  const me = g.player(viewer);
  const other = g.player(view.counterpart);
  if (!me || !other) return null;
  return {
    me,
    other,
    incoming: view.incoming,
    isHotSeat: g.isHotSeat,
    sides: view.incoming
      ? [
          { label: 'You get', side: view.gets },
          { label: 'You give', side: view.gives },
        ]
      : [
          { label: 'They get', side: view.gives },
          { label: 'You get', side: view.gets },
        ],
    canAccept: !!legal?.tradesToRespond.includes(trade.id),
    canCancel: !!legal?.tradesToCancel.includes(trade.id),
    mortgagedOf: (i) => !!g.game?.properties[i]?.mortgaged,
    accept: () => actions.acceptTrade(viewer, trade.id),
    reject: () => actions.rejectTrade(viewer, trade.id),
    withdraw: () => actions.cancelTrade(viewer, trade.id),
    counter: () => {
      g.setViewAs(viewer);
      ui.open({ kind: 'trade', counter: trade });
    },
  };
}
