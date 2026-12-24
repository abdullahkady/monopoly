import type { GameAction, PlayerId, SpaceIndex, TradeOffer, TradeOfferSide } from '@monopoly/engine';

export type TradeSide = 'give' | 'receive';
export type TradeStep = 'partner' | 'compose' | 'review';

/** A trade being composed by `from`. `give` = what `from` hands over, `receive` = what `from` gets. */
export interface TradeDraft {
  step: TradeStep;
  from: PlayerId;
  to: PlayerId | null;
  give: TradeOfferSide;
  receive: TradeOfferSide;
  /** Set when this draft counters an incoming offer; that offer is rejected when the counter is sent. */
  counterOf: string | null;
}

export type TradeDraftAction =
  | { type: 'reset'; from: PlayerId; to?: PlayerId | null }
  | { type: 'setPartner'; to: PlayerId }
  | { type: 'toggleProperty'; side: TradeSide; space: SpaceIndex }
  | { type: 'setCash'; side: TradeSide; amount: number }
  | { type: 'setJailCards'; side: TradeSide; count: number }
  | { type: 'goto'; step: TradeStep }
  | { type: 'counter'; trade: TradeOffer };

/** What each side is able to put on the table. */
export interface TradeLimits {
  giveProperties: SpaceIndex[];
  receiveProperties: SpaceIndex[];
  giveCash: number;
  receiveCash: number;
  giveJailCards: number;
  receiveJailCards: number;
}

export const emptySide = (): TradeOfferSide => ({ cash: 0, properties: [], jailCards: 0 });

export function createTradeDraft(from: PlayerId, to: PlayerId | null = null): TradeDraft {
  return { step: to ? 'compose' : 'partner', from, to, give: emptySide(), receive: emptySide(), counterOf: null };
}

function clampInt(n: number): number {
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function tradeDraftReducer(draft: TradeDraft, action: TradeDraftAction): TradeDraft {
  switch (action.type) {
    case 'reset':
      return createTradeDraft(action.from, action.to ?? null);
    case 'setPartner':
      if (action.to === draft.from) return draft;
      // Their side only makes sense for the partner it was picked for.
      return { ...draft, to: action.to, receive: action.to === draft.to ? draft.receive : emptySide(), step: 'compose' };
    case 'toggleProperty': {
      const side = draft[action.side];
      const has = side.properties.includes(action.space);
      const properties = has
        ? side.properties.filter((p) => p !== action.space)
        : [...side.properties, action.space].sort((a, b) => a - b);
      return { ...draft, [action.side]: { ...side, properties } };
    }
    case 'setCash':
      return { ...draft, [action.side]: { ...draft[action.side], cash: clampInt(action.amount) } };
    case 'setJailCards':
      return { ...draft, [action.side]: { ...draft[action.side], jailCards: clampInt(action.count) } };
    case 'goto':
      if (action.step !== 'partner' && !draft.to) return draft;
      return { ...draft, step: action.step };
    case 'counter': {
      const t = action.trade;
      // The counter is proposed by the original recipient, so the sides swap.
      return {
        step: 'compose',
        from: t.to,
        to: t.from,
        give: { ...t.receive, properties: [...t.receive.properties] },
        receive: { ...t.give, properties: [...t.give.properties] },
        counterOf: t.id,
      };
    }
  }
}

export function isSideEmpty(side: TradeOfferSide): boolean {
  return side.cash === 0 && side.jailCards === 0 && side.properties.length === 0;
}

/** Human-readable problems that prevent sending the draft. Empty array = ready to send. */
export function validateTradeDraft(draft: TradeDraft, limits: TradeLimits): string[] {
  const errors: string[] = [];
  if (!draft.to) errors.push('Choose who to trade with.');
  if (isSideEmpty(draft.give) && isSideEmpty(draft.receive)) errors.push('Add something to the trade.');
  if (draft.give.cash > limits.giveCash) errors.push("You can't offer more cash than you have.");
  if (draft.receive.cash > limits.receiveCash) errors.push("They don't have that much cash.");
  if (draft.give.jailCards > limits.giveJailCards) errors.push("You don't have that many Get Out of Jail Free cards.");
  if (draft.receive.jailCards > limits.receiveJailCards) errors.push("They don't have that many Get Out of Jail Free cards.");
  if (draft.give.properties.some((p) => !limits.giveProperties.includes(p))) {
    errors.push('Some of your properties can no longer be traded (sell the buildings first).');
  }
  if (draft.receive.properties.some((p) => !limits.receiveProperties.includes(p))) {
    errors.push('Some of their properties can no longer be traded.');
  }
  return errors;
}

export function tradeDraftToAction(draft: TradeDraft): Extract<GameAction, { type: 'PROPOSE_TRADE' }> | null {
  if (!draft.to) return null;
  return { type: 'PROPOSE_TRADE', to: draft.to, give: draft.give, receive: draft.receive };
}

/** A trade from the perspective of `viewer`: what they give and get. */
export function tradeFromPerspective(
  trade: TradeOffer,
  viewer: PlayerId,
): { counterpart: PlayerId; gives: TradeOfferSide; gets: TradeOfferSide; incoming: boolean } {
  const incoming = trade.to === viewer;
  return incoming
    ? { counterpart: trade.from, gives: trade.receive, gets: trade.give, incoming }
    : { counterpart: trade.to, gives: trade.give, gets: trade.receive, incoming };
}
