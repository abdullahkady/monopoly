import { describe, expect, it } from 'vitest';
import { getLegalActions, getPlayersToAct, type GameAction, type GameState, type TradeOfferSide } from '../src/index.js';
import { act, edit, expectReject, give, newGame, player, rig } from './helpers.js';

const side = (cash = 0, properties: number[] = [], jailCards = 0): TradeOfferSide => ({ cash, properties, jailCards });

function propose(g: GameState, giveSide: TradeOfferSide, receiveSide: TradeOfferSide, from = 'p1', to = 'p2') {
  const r = act(g, from, { type: 'PROPOSE_TRADE', to, give: giveSide, receive: receiveSide });
  const id = r.state.trades.at(-1)?.id as string;
  return { state: r.state, id };
}

const setup = (rules = {}, fn: (s: GameState) => void = () => {}) =>
  edit(newGame(3, rules), (s) => {
    give(s, 'p1', 1, 3);
    give(s, 'p2', 39, 5);
    fn(s);
  });

describe('trades', () => {
  it('swaps cash, properties and jail cards when accepted', () => {
    const g = setup({}, (s) => {
      player(s, 'p1').jailCards = ['chance-jail-free'];
      s.decks.chance.order = s.decks.chance.order.filter((c) => c !== 'chance-jail-free');
      s.decks.chance.held = ['chance-jail-free'];
    });
    const { state, id } = propose(g, side(100, [1], 1), side(0, [39]));
    expect(state.trades.at(-1)).toMatchObject({ from: 'p1', to: 'p2', status: 'open' });
    expect(getLegalActions(state, 'p2').tradesToRespond).toEqual([id]);
    expect(getLegalActions(state, 'p1').tradesToCancel).toEqual([id]);
    expect(getPlayersToAct(state)).toEqual(['p1']);
    const r = act(state, 'p2', { type: 'ACCEPT_TRADE', tradeId: id });
    expect(r.state.properties[1]?.owner).toBe('p2');
    expect(r.state.properties[39]?.owner).toBe('p1');
    expect(player(r.state, 'p1')).toMatchObject({ cash: 1400, jailCards: [] });
    expect(player(r.state, 'p2')).toMatchObject({ cash: 1600, jailCards: ['chance-jail-free'] });
    expect(r.state.decks.chance.held).toEqual(['chance-jail-free']);
    expect(r.events).toMatchObject([{ type: 'TRADE_ACCEPTED', tradeId: id }]);
  });

  it('can be rejected by the recipient or cancelled by the proposer', () => {
    const { state, id } = propose(setup(), side(10), side(0, [5]));
    expect(expectReject(state, 'p3', { type: 'ACCEPT_TRADE', tradeId: id })).toMatch(/no open trade/);
    expect(act(state, 'p2', { type: 'REJECT_TRADE', tradeId: id }).state.trades.at(-1)?.status).toBe('rejected');
    expect(act(state, 'p1', { type: 'CANCEL_TRADE', tradeId: id }).events).toMatchObject([{ type: 'TRADE_CANCELLED' }]);
    expect(expectReject(state, 'p2', { type: 'CANCEL_TRADE', tradeId: id })).toBeTruthy();
  });

  it('validates proposals', () => {
    const g = setup();
    const bad: [GameAction, RegExp][] = [
      [{ type: 'PROPOSE_TRADE', to: 'p1', give: side(1), receive: side() }, /yourself/],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(1501), receive: side() }, /does not have \$1501/],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(0, [39]), receive: side() }, /does not own/],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(), receive: side() }, /empty/],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(-5), receive: side() }, /non-negative/],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(0, [], 1), receive: side() }, /jail/i],
      [{ type: 'PROPOSE_TRADE', to: 'p2', give: side(0, [1, 1]), receive: side() }, /Duplicate/],
      [{ type: 'PROPOSE_TRADE', to: 'zz', give: side(1), receive: side() }, /active player/],
    ];
    for (const [action, msg] of bad) expect(expectReject(g, 'p1', action)).toMatch(msg);
    expect(expectReject(setup({ tradingEnabled: false }), 'p1', { type: 'PROPOSE_TRADE', to: 'p2', give: side(1), receive: side() })).toMatch(/disabled/);
  });

  it('refuses properties whose colour group has buildings', () => {
    const g = setup({}, (s) => (s.properties[3]!.houses = 1));
    expect(getLegalActions(g, 'p1').tradeableProperties).toEqual([]);
    expect(expectReject(g, 'p1', { type: 'PROPOSE_TRADE', to: 'p2', give: side(0, [1]), receive: side() })).toMatch(/cannot be traded/);
  });

  it('auto-cancels open trades that become invalid', () => {
    const { state, id } = propose(setup(), side(0, [1]), side(0, [5]));
    const r = act(state, 'p1', { type: 'PROPOSE_TRADE', to: 'p3', give: side(0, [1]), receive: side(5) });
    const other = r.state.trades.at(-1)?.id as string;
    const done = act(r.state, 'p3', { type: 'ACCEPT_TRADE', tradeId: other });
    expect(done.state.trades.find((t) => t.id === id)?.status).toBe('cancelled');
    expect(done.events.map((e) => e.type)).toEqual(['TRADE_ACCEPTED', 'TRADE_CANCELLED']);
    expect(getLegalActions(done.state, 'p2').tradesToRespond).toEqual([]);
  });

  it('does not block the game and can be answered by anyone at any time', () => {
    let { state, id } = propose(setup(), side(10), side(0, [5]));
    state = act(edit(state, (s) => rig(s, [6, 4])), 'p1', { type: 'ROLL_DICE' }).state;
    expect(getPlayersToAct(state)).toEqual(['p1']);
    expect(act(state, 'p2', { type: 'ACCEPT_TRADE', tradeId: id }).state.properties[5]?.owner).toBe('p1');
  });

  it('is cancelled when either party goes bankrupt', () => {
    const { state, id } = propose(setup(), side(10), side(0, [5]));
    const r = act(state, 'p2', { type: 'RESIGN' });
    expect(r.state.trades.find((t) => t.id === id)?.status).toBe('cancelled');
  });
});

describe('receiving mortgaged property', () => {
  const mortgagedDeal = (rules = {}, fn: (s: GameState) => void = () => {}) => {
    const g = setup(rules, (s) => {
      s.properties[39]!.mortgaged = true;
      fn(s);
    });
    const { state, id } = propose(g, side(50), side(0, [39]));
    return act(state, 'p2', { type: 'ACCEPT_TRADE', tradeId: id }).state;
  };

  it('creates a decision that blocks only the receiver', () => {
    const g = mortgagedDeal();
    expect(g.mortgageDecisions).toEqual([{ player: 'p1', space: 39 }]);
    expect(getLegalActions(g, 'p1')).toMatchObject({ mortgageDecisions: [39], canRoll: false });
    expect(expectReject(g, 'p1', { type: 'ROLL_DICE' })).toMatch(/mortgaged property/);
    expect(getLegalActions(g, 'p1').unmortgageable).toEqual([]);
    expect(getLegalActions(g, 'p1').tradeableProperties).not.toContain(39);
  });

  it('lifting the mortgage costs value + 10%', () => {
    const r = act(mortgagedDeal(), 'p1', { type: 'RESOLVE_MORTGAGED_PROPERTY', space: 39, unmortgage: true });
    expect(r.state.properties[39]?.mortgaged).toBe(false);
    expect(player(r.state, 'p1').cash).toBe(1450 - 220);
    expect(r.state.mortgageDecisions).toEqual([]);
    expect(getLegalActions(r.state, 'p1').canRoll).toBe(true);
  });

  it('keeping it costs 10% now and the full value + 10% later', () => {
    let g = act(mortgagedDeal(), 'p1', { type: 'RESOLVE_MORTGAGED_PROPERTY', space: 39, unmortgage: false }).state;
    expect(player(g, 'p1').cash).toBe(1450 - 20);
    expect(g.properties[39]?.mortgaged).toBe(true);
    g = act(g, 'p1', { type: 'UNMORTGAGE', space: 39 }).state;
    expect(player(g, 'p1').cash).toBe(1430 - 220);
  });

  it('keeping it is free without the transfer-fee rule', () => {
    const g = act(mortgagedDeal({ mortgageTransferFee: false }), 'p1', { type: 'RESOLVE_MORTGAGED_PROPERTY', space: 39, unmortgage: false }).state;
    expect(player(g, 'p1').cash).toBe(1450);
  });

  it('an unaffordable fee becomes a debt', () => {
    const g = mortgagedDeal({}, (s) => (player(s, 'p1').cash = 60));
    const r = act(g, 'p1', { type: 'RESOLVE_MORTGAGED_PROPERTY', space: 39, unmortgage: false });
    expect(r.state.phase).toBe('awaiting-debt');
    expect(r.state.debts[0]).toMatchObject({ debtor: 'p1', creditor: null, amount: 20 });
  });

  it('a non-current receiver is listed in getPlayersToAct', () => {
    const g = setup({}, (s) => (s.properties[1]!.mortgaged = true));
    const { state, id } = propose(g, side(0, [1]), side(10), 'p1', 'p3');
    const r = act(state, 'p3', { type: 'ACCEPT_TRADE', tradeId: id });
    expect(getPlayersToAct(r.state)).toEqual(['p1', 'p3']);
  });
});
