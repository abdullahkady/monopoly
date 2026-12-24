import { describe, expect, it } from 'vitest';
import type { TradeOffer } from '@monopoly/engine';
import {
  createTradeDraft,
  tradeDraftReducer,
  tradeDraftToAction,
  tradeFromPerspective,
  validateTradeDraft,
  type TradeDraft,
  type TradeDraftAction,
  type TradeLimits,
} from '../trade';

const limits: TradeLimits = {
  giveProperties: [1, 3, 5],
  receiveProperties: [6, 8],
  giveCash: 500,
  receiveCash: 100,
  giveJailCards: 1,
  receiveJailCards: 0,
};

const run = (draft: TradeDraft, ...actions: TradeDraftAction[]) => actions.reduce(tradeDraftReducer, draft);

describe('trade draft', () => {
  it('starts at partner selection unless a partner is given', () => {
    expect(createTradeDraft('a').step).toBe('partner');
    expect(createTradeDraft('a', 'b')).toMatchObject({ step: 'compose', to: 'b' });
  });

  it('toggles properties, keeping them sorted', () => {
    const d = run(
      createTradeDraft('a', 'b'),
      { type: 'toggleProperty', side: 'give', space: 5 },
      { type: 'toggleProperty', side: 'give', space: 1 },
      { type: 'toggleProperty', side: 'receive', space: 8 },
    );
    expect(d.give.properties).toEqual([1, 5]);
    expect(d.receive.properties).toEqual([8]);
    expect(run(d, { type: 'toggleProperty', side: 'give', space: 5 }).give.properties).toEqual([1]);
  });

  it('clamps cash and jail cards to non-negative integers', () => {
    const d = run(createTradeDraft('a', 'b'), { type: 'setCash', side: 'give', amount: 12.7 }, { type: 'setJailCards', side: 'give', count: -3 });
    expect(d.give.cash).toBe(12);
    expect(d.give.jailCards).toBe(0);
  });

  it('clears their side when the partner changes', () => {
    const d = run(createTradeDraft('a', 'b'), { type: 'toggleProperty', side: 'receive', space: 6 }, { type: 'toggleProperty', side: 'give', space: 1 });
    const same = run(d, { type: 'setPartner', to: 'b' });
    expect(same.receive.properties).toEqual([6]);
    const other = run(d, { type: 'setPartner', to: 'c' });
    expect(other.receive.properties).toEqual([]);
    expect(other.give.properties).toEqual([1]);
    expect(run(d, { type: 'setPartner', to: 'a' })).toBe(d);
  });

  it('cannot go to review without a partner', () => {
    const d = createTradeDraft('a');
    expect(run(d, { type: 'goto', step: 'review' }).step).toBe('partner');
  });

  it('validates against what each side has', () => {
    const empty = createTradeDraft('a', 'b');
    expect(validateTradeDraft(empty, limits)).toContain('Add something to the trade.');
    expect(validateTradeDraft(createTradeDraft('a'), limits)).toContain('Choose who to trade with.');

    const ok = run(empty, { type: 'toggleProperty', side: 'give', space: 3 }, { type: 'setCash', side: 'receive', amount: 100 });
    expect(validateTradeDraft(ok, limits)).toEqual([]);

    const bad = run(
      empty,
      { type: 'setCash', side: 'receive', amount: 101 },
      { type: 'setJailCards', side: 'receive', count: 1 },
      { type: 'toggleProperty', side: 'give', space: 39 },
    );
    expect(validateTradeDraft(bad, limits)).toHaveLength(3);
  });

  it('builds the engine action', () => {
    expect(tradeDraftToAction(createTradeDraft('a'))).toBeNull();
    const d = run(createTradeDraft('a', 'b'), { type: 'setCash', side: 'give', amount: 50 });
    expect(tradeDraftToAction(d)).toEqual({
      type: 'PROPOSE_TRADE',
      to: 'b',
      give: { cash: 50, properties: [], jailCards: 0 },
      receive: { cash: 0, properties: [], jailCards: 0 },
    });
  });

  const offer: TradeOffer = {
    id: 't1',
    from: 'a',
    to: 'b',
    give: { cash: 100, properties: [1], jailCards: 0 },
    receive: { cash: 0, properties: [6], jailCards: 1 },
    status: 'open',
  };

  it('counter-offers swap sides and remember the original', () => {
    const d = tradeDraftReducer(createTradeDraft('b'), { type: 'counter', trade: offer });
    expect(d).toMatchObject({ from: 'b', to: 'a', step: 'compose', counterOf: 't1' });
    expect(d.give).toEqual(offer.receive);
    expect(d.receive).toEqual(offer.give);
    // Editing the counter doesn't mutate the original offer.
    run(d, { type: 'toggleProperty', side: 'give', space: 8 });
    expect(offer.receive.properties).toEqual([6]);
  });

  it('shows a trade from either side', () => {
    expect(tradeFromPerspective(offer, 'b')).toEqual({ counterpart: 'a', gives: offer.receive, gets: offer.give, incoming: true });
    expect(tradeFromPerspective(offer, 'a')).toEqual({ counterpart: 'b', gives: offer.give, gets: offer.receive, incoming: false });
  });
});
