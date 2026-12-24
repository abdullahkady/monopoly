import { describe, expect, it } from 'vitest';
import { getLegalActions, type GameState, type HouseRules } from '../src/index.js';
import { act, edit, expectReject, give, newGame, player, totalHousesHotels } from './helpers.js';

/** p1 owns the light blues (6, 8, 9; houses $50). */
function monopoly(rules: Partial<HouseRules> = {}, houses: [number, number, number] = [0, 0, 0], setup?: (s: GameState) => void) {
  return edit(newGame(2, rules), (s) => {
    give(s, 'p1', 6, 8, 9);
    [6, 8, 9].forEach((i, k) => (s.properties[i]!.houses = houses[k] ?? 0));
    if (s.rules.limitedBuildings) {
      for (const h of houses) {
        if (h === 5) s.bank.hotels--;
        else s.bank.houses -= h;
      }
    }
    setup?.(s);
  });
}

describe('building houses', () => {
  it('requires the full colour group', () => {
    const g = edit(newGame(), (s) => give(s, 'p1', 6, 8));
    expect(getLegalActions(g, 'p1').buildable).toEqual([]);
    expect(expectReject(g, 'p1', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/whole colour group/);
  });

  it('builds a house, paying the house cost to the bank', () => {
    const r = act(monopoly(), 'p1', { type: 'BUILD_HOUSE', space: 6 });
    expect(r.state.properties[6]?.houses).toBe(1);
    expect(player(r.state, 'p1').cash).toBe(1450);
    expect(r.state.bank.houses).toBe(31);
    expect(r.events).toMatchObject([{ type: 'HOUSE_BUILT', space: 6, houses: 1 }]);
  });

  it('enforces even building', () => {
    const g = monopoly({}, [1, 0, 0]);
    expect(getLegalActions(g, 'p1').buildable).toEqual([8, 9]);
    expect(expectReject(g, 'p1', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/evenly/);
    expect(getLegalActions(monopoly({ evenBuild: false }, [1, 0, 0]), 'p1').buildable).toEqual([6, 8, 9]);
  });

  it('cannot build while a lot in the group is mortgaged (unless the rule is off)', () => {
    const mortgaged = (rules = {}) => monopoly(rules, [0, 0, 0], (s) => (s.properties[9]!.mortgaged = true));
    expect(getLegalActions(mortgaged(), 'p1').buildable).toEqual([]);
    expect(getLegalActions(mortgaged({ requireUnmortgagedGroupToBuild: false }), 'p1').buildable).toEqual([6, 8]);
  });

  it('needs the cash', () => {
    const g = monopoly({}, [0, 0, 0], (s) => (player(s, 'p1').cash = 49));
    expect(expectReject(g, 'p1', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/\$50/);
  });

  it('builds a hotel as the fifth step, returning 4 houses to the bank', () => {
    const g = monopoly({}, [4, 4, 4]);
    expect(g.bank).toEqual({ houses: 20, hotels: 12 });
    const r = act(g, 'p1', { type: 'BUILD_HOUSE', space: 9 });
    expect(r.state.properties[9]?.houses).toBe(5);
    expect(r.state.bank).toEqual({ houses: 24, hotels: 11 });
    expect(getLegalActions(r.state, 'p1').buildable).toEqual([6, 8]);
  });

  it('respects the housing shortage (limited bank supply)', () => {
    const noHouses = monopoly({}, [0, 0, 0], (s) => (s.bank.houses = 0));
    expect(expectReject(noHouses, 'p1', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/no houses/);
    const noHotels = monopoly({}, [4, 4, 4], (s) => (s.bank.hotels = 0));
    expect(expectReject(noHotels, 'p1', { type: 'BUILD_HOUSE', space: 6 })).toMatch(/no hotels/);
    const unlimited = monopoly({ limitedBuildings: false }, [0, 0, 0], (s) => (s.bank.houses = 0));
    expect(act(unlimited, 'p1', { type: 'BUILD_HOUSE', space: 6 }).state.bank.houses).toBe(0);
  });
});

describe('selling buildings', () => {
  it('refunds half the house cost and must sell evenly', () => {
    const g = monopoly({}, [2, 1, 1]);
    expect(getLegalActions(g, 'p1').sellable).toEqual([6]);
    expect(expectReject(g, 'p1', { type: 'SELL_HOUSE', space: 8 })).toMatch(/evenly/);
    const r = act(g, 'p1', { type: 'SELL_HOUSE', space: 6 });
    expect(r.state.properties[6]?.houses).toBe(1);
    expect(player(r.state, 'p1').cash).toBe(1525);
    expect(r.events).toMatchObject([{ type: 'HOUSE_SOLD', space: 6, houses: 1 }]);
  });

  it('breaks a hotel down into 4 houses', () => {
    const r = act(monopoly({}, [5, 5, 5]), 'p1', { type: 'SELL_HOUSE', space: 6 });
    expect(r.state.properties[6]?.houses).toBe(4);
    expect(r.state.bank).toEqual({ houses: 28, hotels: 10 });
    expect(player(r.state, 'p1').cash).toBe(1525);
  });

  it('during a housing shortage, a hotel sale leaves only the houses the bank can supply', () => {
    const g = monopoly({}, [5, 5, 5], (s) => (s.bank.houses = 2));
    const r = act(g, 'p1', { type: 'SELL_HOUSE', space: 6 });
    expect(r.state.properties[6]?.houses).toBe(2);
    expect(r.state.bank).toEqual({ houses: 0, hotels: 10 });
    expect(player(r.state, 'p1').cash).toBe(1500 + 3 * 25);
    // The broken-down lot is now the lowest, so the hotels must be sold next.
    expect(getLegalActions(r.state, 'p1').sellable).toEqual([8, 9]);
    expect(getLegalActions(r.state, 'p1').buildable).toEqual([]);
  });

  it('keeps the house and hotel totals constant', () => {
    let g = monopoly({}, [5, 5, 4], (s) => (s.bank.houses = 3));
    const before = totalHousesHotels(g);
    for (const space of [6, 8, 9]) g = act(g, 'p1', { type: 'SELL_HOUSE', space }).state;
    expect(totalHousesHotels(g)).toEqual(before);
  });

  it('uses the configured resale ratio, rounded down', () => {
    const r = act(monopoly({ buildingSellRatio: 0.35 }, [1, 1, 1]), 'p1', { type: 'SELL_HOUSE', space: 6 });
    expect(player(r.state, 'p1').cash).toBe(1517);
  });
});

describe('mortgages', () => {
  it('mortgages for the mortgage value and unmortgages for value + 10%', () => {
    let g = edit(newGame(), (s) => give(s, 'p1', 1));
    let r = act(g, 'p1', { type: 'MORTGAGE', space: 1 });
    expect(r.state.properties[1]?.mortgaged).toBe(true);
    expect(player(r.state, 'p1').cash).toBe(1530);
    expect(r.events).toMatchObject([{ type: 'MORTGAGED', space: 1, amount: 30 }]);
    g = r.state;
    expect(getLegalActions(g, 'p1').unmortgageable).toEqual([1]);
    r = act(g, 'p1', { type: 'UNMORTGAGE', space: 1 });
    expect(player(r.state, 'p1').cash).toBe(1497);
    expect(r.events).toMatchObject([{ type: 'UNMORTGAGED', space: 1, amount: 33 }]);
  });

  it('rounds the interest up to the next dollar', () => {
    const g = edit(newGame(), (s) => {
      give(s, 'p1', 12);
      s.properties[12]!.mortgaged = true;
    });
    expect(act(g, 'p1', { type: 'UNMORTGAGE', space: 12 }).events[0]).toMatchObject({ amount: 83 });
    const g2 = edit(newGame(2, { mortgageInterestRate: 0.15 }), (s) => {
      give(s, 'p1', 1);
      s.properties[1]!.mortgaged = true;
    });
    expect(act(g2, 'p1', { type: 'UNMORTGAGE', space: 1 }).events[0]).toMatchObject({ amount: 35 });
  });

  it('cannot unmortgage without the cash or mortgage twice', () => {
    const g = edit(newGame(), (s) => {
      give(s, 'p1', 39);
      s.properties[39]!.mortgaged = true;
      player(s, 'p1').cash = 219;
    });
    expect(expectReject(g, 'p1', { type: 'UNMORTGAGE', space: 39 })).toMatch(/\$220/);
    expect(expectReject(g, 'p1', { type: 'MORTGAGE', space: 39 })).toMatch(/already/);
    expect(expectReject(g, 'p2', { type: 'MORTGAGE', space: 39 })).toMatch(/do not own/);
  });

  it('cannot mortgage a lot while any lot in its group has buildings', () => {
    const g = monopoly({}, [1, 1, 0]);
    expect(getLegalActions(g, 'p1').mortgageable).toEqual([]);
    expect(expectReject(g, 'p1', { type: 'MORTGAGE', space: 9 })).toMatch(/Sell all buildings/);
  });
});
