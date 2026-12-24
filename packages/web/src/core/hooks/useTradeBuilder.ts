import { useCallback, useMemo, useReducer } from 'react';
import { getLegalActions, type Player, type PlayerId, type SpaceIndex, type TradeOffer } from '@monopoly/engine';
import type { Ack, RoomCode } from '@monopoly/protocol';
import { useCoreStore } from '../store';
import {
  createTradeDraft,
  tradeDraftReducer,
  validateTradeDraft,
  type TradeDraft,
  type TradeLimits,
  type TradeSide,
  type TradeStep,
} from '../trade';
import { useActions } from './useActions';

export interface TradeBuilder {
  draft: TradeDraft;
  step: TradeStep;
  me: Player | null;
  partner: Player | null;
  /** Players I can trade with (in the game, not me). */
  partners: Player[];
  limits: TradeLimits;
  errors: string[];
  canSubmit: boolean;
  setPartner(id: PlayerId): void;
  toggleProperty(side: TradeSide, space: SpaceIndex): void;
  setCash(side: TradeSide, amount: number): void;
  setJailCards(side: TradeSide, count: number): void;
  goto(step: TradeStep): void;
  /** Start composing a counter-offer to an incoming trade (sides swapped). */
  counter(trade: TradeOffer): void;
  reset(to?: PlayerId | null): void;
  /** Sends the proposal (rejecting the countered trade first). Resets on success. */
  submit(): Promise<Ack<undefined>>;
}

const NO_LIMITS: TradeLimits = {
  giveProperties: [],
  receiveProperties: [],
  giveCash: 0,
  receiveCash: 0,
  giveJailCards: 0,
  receiveJailCards: 0,
};

/** State machine for composing a trade as `from` (partner → compose → review → submit). */
export function useTradeBuilder(code: RoomCode, from: PlayerId | null, initialPartner: PlayerId | null = null): TradeBuilder {
  const game = useCoreStore((s) => s.rooms[code]?.game ?? null);
  const actions = useActions(code);
  const [draft, dispatch] = useReducer(tradeDraftReducer, null, () => createTradeDraft(from ?? '', initialPartner));

  // If the acting seat changed (hot-seat), start over for the new seat.
  const current = draft.from === (from ?? '') ? draft : createTradeDraft(from ?? '', null);
  if (current !== draft) dispatch({ type: 'reset', from: from ?? '' });

  const me = game?.players.find((p) => p.id === current.from) ?? null;
  const partner = game?.players.find((p) => p.id === current.to) ?? null;
  const partners = useMemo(
    () => game?.players.filter((p) => p.id !== current.from && !p.bankrupt) ?? [],
    [game, current.from],
  );

  const limits = useMemo<TradeLimits>(() => {
    if (!game || !me) return NO_LIMITS;
    const mine = getLegalActions(game, me.id);
    const theirs = partner ? getLegalActions(game, partner.id) : null;
    return {
      giveProperties: mine.tradeableProperties,
      receiveProperties: theirs?.tradeableProperties ?? [],
      giveCash: me.cash,
      receiveCash: partner?.cash ?? 0,
      giveJailCards: me.jailCards.length,
      receiveJailCards: partner?.jailCards.length ?? 0,
    };
  }, [game, me, partner]);

  const errors = useMemo(() => validateTradeDraft(current, limits), [current, limits]);

  const submit = useCallback(async (): Promise<Ack<undefined>> => {
    if (!current.to || errors.length) return { ok: false, error: errors[0] ?? 'Choose who to trade with.' };
    if (current.counterOf) {
      const rejected = await actions.rejectTrade(current.from, current.counterOf);
      if (!rejected.ok) return rejected;
    }
    const res = await actions.proposeTrade(current.from, current.to, current.give, current.receive);
    if (res.ok) dispatch({ type: 'reset', from: current.from });
    return res;
  }, [current, errors, actions]);

  return {
    draft: current,
    step: current.step,
    me,
    partner,
    partners,
    limits,
    errors,
    canSubmit: errors.length === 0 && !!me,
    setPartner: (to) => dispatch({ type: 'setPartner', to }),
    toggleProperty: (side, space) => dispatch({ type: 'toggleProperty', side, space }),
    setCash: (side, amount) => dispatch({ type: 'setCash', side, amount }),
    setJailCards: (side, count) => dispatch({ type: 'setJailCards', side, count }),
    goto: (step) => dispatch({ type: 'goto', step }),
    counter: (trade) => dispatch({ type: 'counter', trade }),
    reset: (to = null) => dispatch({ type: 'reset', from: current.from, to }),
    submit,
  };
}
