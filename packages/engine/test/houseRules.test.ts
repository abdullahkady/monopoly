import { describe, expect, it } from 'vitest';
import { getLegalActions, netWorth } from '../src/index.js';
import { act, edit, expectReject, give, newGame, player, rig } from './helpers.js';

describe('Free Parking pot', () => {
  it('collects taxes and fees; landing collects the pot and the bank reseeds it', () => {
    let g = edit(newGame(2, { freeParking: 'pot', freeParkingSeed: 100 }), (s) => {
      player(s, 'p1').position = 1;
      rig(s, [1, 2]);
    });
    expect(g.freeParkingPot).toBe(100);
    g = act(g, 'p1', { type: 'ROLL_DICE' }).state;
    expect(g.freeParkingPot).toBe(300);
    g = act(g, 'p1', { type: 'END_TURN' }).state;
    g = edit(g, (s) => {
      player(s, 'p2').position = 15;
      rig(s, [2, 3]);
    });
    const r = act(g, 'p2', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p2').cash).toBe(1800);
    expect(r.state.freeParkingPot).toBe(100);
    expect(r.events.at(-1)).toMatchObject({ type: 'FREE_PARKING_COLLECTED', amount: 300 });
  });

  it('does nothing under official rules', () => {
    const g = edit(newGame(), (s) => {
      player(s, 'p1').position = 15;
      rig(s, [2, 3]);
    });
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1').cash).toBe(1500);
    expect(r.state.freeParkingPot).toBe(0);
  });

  it('tax debts paid later still go to the pot', () => {
    let g = edit(newGame(2, { freeParking: 'pot' }), (s) => {
      player(s, 'p1').position = 1;
      player(s, 'p1').cash = 10;
      give(s, 'p1', 39);
      rig(s, [1, 2]);
    });
    g = act(g, 'p1', { type: 'ROLL_DICE' }).state;
    expect(g.debts[0]).toMatchObject({ amount: 200, toFreeParking: true });
    g = act(g, 'p1', { type: 'MORTGAGE', space: 39 }).state;
    g = act(g, 'p1', { type: 'PAY_DEBT' }).state;
    expect(g.freeParkingPot).toBe(200);
  });
});

describe('taxes', () => {
  it('Income Tax and Luxury Tax use the configured amounts', () => {
    const land = (from: number, rules = {}) =>
      act(edit(newGame(2, rules), (s) => {
        player(s, 'p1').position = from;
        rig(s, [1, 2]);
      }), 'p1', { type: 'ROLL_DICE' });
    const income = land(1);
    expect(player(income.state, 'p1').cash).toBe(1300);
    expect(income.events.at(-1)).toMatchObject({ type: 'TAX_PAID', space: 4, amount: 200 });
    expect(player(land(35).state, 'p1').cash).toBe(1400);
    expect(player(land(35, { luxuryTaxAmount: 75 }).state, 'p1').cash).toBe(1425);
  });

  it('with the choice rule, the player picks flat or a percentage of net worth before paying', () => {
    const g = act(edit(newGame(2, { incomeTaxMode: 'choice' }), (s) => {
      player(s, 'p1').position = 1;
      give(s, 'p1', 39);
      rig(s, [1, 2]);
    }), 'p1', { type: 'ROLL_DICE' }).state;
    expect(g.phase).toBe('awaiting-tax-choice');
    expect(netWorth(g, 'p1')).toBe(1900);
    expect(getLegalActions(g, 'p1').canChooseIncomeTax).toEqual({ flat: 200, percent: 190 });
    expect(expectReject(g, 'p1', { type: 'END_TURN' })).toBeTruthy();
    expect(expectReject(g, 'p1', { type: 'CHOOSE_INCOME_TAX', option: 'half' as never })).toMatch(/flat/);
    const pct = act(g, 'p1', { type: 'CHOOSE_INCOME_TAX', option: 'percent' });
    expect(player(pct.state, 'p1').cash).toBe(1310);
    expect(pct.state.phase).toBe('post-roll');
    expect(player(act(g, 'p1', { type: 'CHOOSE_INCOME_TAX', option: 'flat' }).state, 'p1').cash).toBe(1300);
  });

  it('the percentage uses printed prices of all property (mortgaged too) plus buildings at cost', () => {
    const g = act(edit(newGame(2, { incomeTaxMode: 'choice' }), (s) => {
      player(s, 'p1').position = 1;
      give(s, 'p1', 39, 37, 5);
      s.properties[5]!.mortgaged = true;
      s.properties[39]!.houses = 2;
      s.properties[37]!.houses = 1;
      rig(s, [1, 2]);
    }), 'p1', { type: 'ROLL_DICE' }).state;
    // cash 1500 + 400 + 350 + 200 (mortgaged, printed price) + 3 houses x $200 = 3050
    expect(netWorth(g, 'p1')).toBe(2950);
    expect(getLegalActions(g, 'p1').canChooseIncomeTax).toEqual({ flat: 200, percent: 305 });
    expect(player(act(g, 'p1', { type: 'CHOOSE_INCOME_TAX', option: 'percent' }).state, 'p1').cash).toBe(1195);
  });
});

describe('manageOnlyOnOwnTurn', () => {
  const g = (rules = {}) =>
    edit(newGame(2, { manageOnlyOnOwnTurn: true, ...rules }), (s) => {
      give(s, 'p2', 6, 8, 9);
      give(s, 'p1', 1);
    });

  it('blocks building, mortgaging and proposing off-turn, but responding is always allowed', () => {
    const s = g();
    expect(expectReject(s, 'p2', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/own turn/);
    expect(expectReject(s, 'p2', { type: 'MORTGAGE', space: 6 })).toMatch(/own turn/);
    expect(getLegalActions(s, 'p2')).toMatchObject({ buildable: [], mortgageable: [], canProposeTrade: false });
    const proposed = act(s, 'p1', {
      type: 'PROPOSE_TRADE',
      to: 'p2',
      give: { cash: 0, properties: [1], jailCards: 0 },
      receive: { cash: 10, properties: [], jailCards: 0 },
    }).state;
    const id = proposed.trades[0]?.id as string;
    expect(act(proposed, 'p2', { type: 'ACCEPT_TRADE', tradeId: id }).state.properties[1]?.owner).toBe('p2');
  });

  it('lets a debtor raise funds off-turn', () => {
    const s = edit(newGame(3, { manageOnlyOnOwnTurn: true }), (st) => {
      player(st, 'p1').position = 14;
      player(st, 'p2').cash = 0;
      give(st, 'p2', 39);
      st.decks.communityChest.order = ['cc-birthday', ...st.decks.communityChest.order.filter((c) => c !== 'cc-birthday')];
      rig(st, [1, 2]);
    });
    const r = act(s, 'p1', { type: 'ROLL_DICE' });
    expect(r.state.debts[0]).toMatchObject({ debtor: 'p2' });
    const raised = act(r.state, 'p2', { type: 'MORTGAGE', space: 39 });
    expect(act(raised.state, 'p2', { type: 'PAY_DEBT' }).state.phase).toBe('post-roll');
    expect(expectReject(r.state, 'p3', { type: 'PROPOSE_TRADE', to: 'p1', give: { cash: 1, properties: [], jailCards: 0 }, receive: { cash: 0, properties: [], jailCards: 0 } })).toMatch(/own turn/);
  });

  it('official rules allow management at any time', () => {
    expect(act(g({ manageOnlyOnOwnTurn: false }), 'p2', { type: 'BUILD_HOUSE', space: 6 }).state.properties[6]?.houses).toBe(1);
  });
});
