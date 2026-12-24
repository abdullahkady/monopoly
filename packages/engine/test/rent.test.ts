import { describe, expect, it } from 'vitest';
import { calculateRent, netWorth, ownsFullGroup, toPublicState } from '../src/index.js';
import { act, edit, give, newGame, player, rig } from './helpers.js';

const base = (rules = {}) => newGame(2, rules);

describe('calculateRent', () => {
  it('charges base street rent, doubled on an unimproved full group', () => {
    let g = edit(base(), (s) => give(s, 'p2', 1));
    expect(calculateRent(g, 1, 7)).toBe(2);
    g = edit(g, (s) => give(s, 'p2', 3));
    expect(ownsFullGroup(g, 'p2', 'brown')).toBe(true);
    expect(calculateRent(g, 1, 7)).toBe(4);
    expect(calculateRent(g, 3, 7)).toBe(8);
    expect(calculateRent(edit(base({ doubleRentOnUnimprovedMonopoly: false }), (s) => give(s, 'p2', 1, 3)), 1, 7)).toBe(2);
  });

  it('counts mortgaged lots towards the full group, but charges nothing on a mortgaged lot', () => {
    const g = edit(base(), (s) => {
      give(s, 'p2', 37, 39);
      (s.properties[37] as { mortgaged: boolean }).mortgaged = true;
    });
    expect(calculateRent(g, 39, 7)).toBe(100);
    expect(calculateRent(g, 37, 7)).toBe(0);
  });

  it('uses house and hotel rents', () => {
    const g = edit(base(), (s) => {
      give(s, 'p2', 37, 39);
      s.properties[39]!.houses = 3;
      s.properties[37]!.houses = 5;
    });
    expect(calculateRent(g, 39, 7)).toBe(1400);
    expect(calculateRent(g, 37, 7)).toBe(1500);
  });

  it('charges railroads 25/50/100/200 by number owned', () => {
    const rails = [5, 15, 25, 35];
    for (let n = 1; n <= 4; n++) {
      const g = edit(base(), (s) => give(s, 'p2', ...rails.slice(0, n)));
      expect(calculateRent(g, 5, 7)).toBe([25, 50, 100, 200][n - 1]);
    }
  });

  it('charges utilities 4x dice with one, 10x with both', () => {
    expect(calculateRent(edit(base(), (s) => give(s, 'p2', 12)), 12, 9)).toBe(36);
    expect(calculateRent(edit(base(), (s) => give(s, 'p2', 12, 28)), 28, 9)).toBe(90);
  });

  it('is zero for unowned property and, with collectRentInJail off, when the owner is in jail', () => {
    expect(calculateRent(base(), 1, 7)).toBe(0);
    const jailed = (rules = {}) =>
      edit(base(rules), (s) => {
        give(s, 'p2', 39);
        player(s, 'p2').inJail = true;
      });
    expect(calculateRent(jailed(), 39, 7)).toBe(50);
    expect(calculateRent(jailed({ collectRentInJail: false }), 39, 7)).toBe(0);
  });

  it('works on the public state', () => {
    const g = edit(base(), (s) => give(s, 'p2', 39));
    expect(calculateRent(toPublicState(g), 39, 7)).toBe(50);
    expect(netWorth(toPublicState(g), 'p2')).toBe(1900);
  });
});

describe('netWorth', () => {
  it('adds cash, prices (mortgage value when mortgaged) and buildings at cost', () => {
    const g = edit(base(), (s) => {
      give(s, 'p1', 37, 39, 5);
      s.properties[39]!.houses = 5;
      s.properties[5]!.mortgaged = true;
    });
    expect(netWorth(g, 'p1')).toBe(1500 + 350 + 400 + 1000 + 100);
  });
});

describe('paying rent on landing', () => {
  it('transfers rent to the owner', () => {
    const g = edit(base(), (s) => {
      give(s, 'p2', 9);
      rig(s, [4, 5]);
    });
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1').cash).toBe(1492);
    expect(player(r.state, 'p2').cash).toBe(1508);
    expect(r.events.at(-1)).toMatchObject({ type: 'RENT_PAID', from: 'p1', to: 'p2', space: 9, amount: 8 });
  });

  it('charges utility rent from the roll that moved the player', () => {
    const g = edit(base(), (s) => {
      player(s, 'p1').position = 6;
      give(s, 'p2', 12);
      rig(s, [2, 4]);
    });
    expect(player(act(g, 'p1', { type: 'ROLL_DICE' }).state, 'p2').cash).toBe(1524);
  });

  it('charges nothing on your own or mortgaged property', () => {
    const own = edit(base(), (s) => {
      give(s, 'p1', 9);
      rig(s, [4, 5]);
    });
    expect(player(act(own, 'p1', { type: 'ROLL_DICE' }).state, 'p1').cash).toBe(1500);
    const mortgaged = edit(base(), (s) => {
      give(s, 'p2', 9);
      s.properties[9]!.mortgaged = true;
      rig(s, [4, 5]);
    });
    expect(player(act(mortgaged, 'p1', { type: 'ROLL_DICE' }).state, 'p1').cash).toBe(1500);
  });
});
