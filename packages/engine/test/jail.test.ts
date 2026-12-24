import { describe, expect, it } from 'vitest';
import { getLegalActions } from '../src/index.js';
import { act, edit, expectReject, give, newGame, player, rig, types } from './helpers.js';

function jailed(rules = {}, setup: (s: ReturnType<typeof newGame>) => void = () => {}) {
  return edit(newGame(2, rules), (s) => {
    const p1 = player(s, 'p1');
    p1.position = 10;
    p1.inJail = true;
    give(s, 'p1', 13, 16);
    setup(s);
  });
}

describe('jail', () => {
  it('offers fine, card and roll before rolling', () => {
    const g = jailed({}, (s) => {
      player(s, 'p1').jailCards = ['chance-jail-free'];
      s.decks.chance.order = s.decks.chance.order.filter((c) => c !== 'chance-jail-free');
      s.decks.chance.held = ['chance-jail-free'];
    });
    const la = getLegalActions(g, 'p1');
    expect(la.canPayJailFine).toBe(true);
    expect(la.canUseJailCard).toBe(true);
    expect(la.canRoll).toBe(true);
  });

  it('paying the fine releases the player, who then rolls normally (doubles give an extra roll)', () => {
    let g = act(jailed(), 'p1', { type: 'PAY_JAIL_FINE' }).state;
    expect(player(g, 'p1')).toMatchObject({ inJail: false, cash: 1450 });
    expect(g.phase).toBe('pre-roll');
    expect(g.log.at(-1)).toMatchObject({ type: 'LEFT_JAIL', method: 'fine' });
    g = act(edit(g, (s) => rig(s, [3, 3])), 'p1', { type: 'ROLL_DICE' }).state;
    expect(player(g, 'p1').position).toBe(16);
    expect(g.extraRollPending).toBe(true);
  });

  it('cannot pay the fine without the cash', () => {
    const g = jailed({}, (s) => (player(s, 'p1').cash = 40));
    expect(getLegalActions(g, 'p1').canPayJailFine).toBe(false);
    expect(expectReject(g, 'p1', { type: 'PAY_JAIL_FINE' })).toMatch(/\$50/);
  });

  it('using a Get Out of Jail Free card returns it to the bottom of its deck', () => {
    const g = jailed({}, (s) => {
      player(s, 'p1').jailCards = ['cc-jail-free'];
      s.decks.communityChest.order = s.decks.communityChest.order.filter((c) => c !== 'cc-jail-free');
      s.decks.communityChest.held = ['cc-jail-free'];
    });
    const r = act(g, 'p1', { type: 'USE_JAIL_CARD' });
    expect(player(r.state, 'p1')).toMatchObject({ inJail: false, jailCards: [], cash: 1500 });
    expect(r.state.decks.communityChest.held).toEqual([]);
    expect(r.state.decks.communityChest.order.at(-1)).toBe('cc-jail-free');
    expect(r.state.decks.communityChest.order).toHaveLength(16);
    expect(r.events).toMatchObject([{ type: 'LEFT_JAIL', method: 'card' }]);
  });

  it('rolling doubles leaves jail and moves, without an extra roll', () => {
    const r = act(edit(jailed(), (s) => rig(s, [3, 3])), 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1')).toMatchObject({ inJail: false, position: 16, jailTurns: 0 });
    expect(r.state.extraRollPending).toBe(false);
    expect(getLegalActions(r.state, 'p1').canEndTurn).toBe(true);
    expect(types(r.events)).toEqual(['DICE_ROLLED', 'LEFT_JAIL', 'MOVED']);
  });

  it('a failed roll stays in jail and ends the turn', () => {
    const r = act(edit(jailed(), (s) => rig(s, [1, 2])), 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1')).toMatchObject({ inJail: true, position: 10, jailTurns: 1 });
    expect(r.events.at(-1)).toMatchObject({ type: 'JAIL_ROLL_FAILED', attempt: 1 });
    expect(getLegalActions(r.state, 'p1')).toMatchObject({ canEndTurn: true, canRoll: false });
  });

  it('the third failed roll forces the fine and moves by that roll', () => {
    const g = jailed({}, (s) => {
      player(s, 'p1').jailTurns = 2;
      rig(s, [1, 2]);
    });
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1')).toMatchObject({ inJail: false, position: 13, cash: 1450, jailTurns: 0 });
    expect(types(r.events)).toEqual(['DICE_ROLLED', 'MONEY_TRANSFER', 'LEFT_JAIL', 'MOVED']);
    expect(r.events.find((e) => e.type === 'LEFT_JAIL')).toMatchObject({ method: 'forced-fine' });
    expect(r.state.phase).toBe('post-roll');
  });

  it('a forced fine the player cannot afford becomes a debt', () => {
    const g = jailed({}, (s) => {
      const p1 = player(s, 'p1');
      p1.jailTurns = 2;
      p1.cash = 20;
      rig(s, [1, 2]);
    });
    let r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(r.state.phase).toBe('awaiting-debt');
    expect(r.state.debts).toEqual([{ debtor: 'p1', creditor: null, amount: 50, reason: 'Jail fine' }]);
    expect(player(r.state, 'p1').position).toBe(13);
    r = act(r.state, 'p1', { type: 'MORTGAGE', space: 16 });
    r = act(r.state, 'p1', { type: 'PAY_DEBT' });
    expect(r.state.phase).toBe('post-roll');
    expect(player(r.state, 'p1').cash).toBe(20 + 90 - 50);
  });

  it('honours maxJailTurns', () => {
    const g = jailed({ maxJailTurns: 1, jailFine: 100 }, (s) => rig(s, [1, 2]));
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1')).toMatchObject({ inJail: false, position: 13, cash: 1400 });
  });

  it('just visiting players are unaffected', () => {
    const g = edit(newGame(), (s) => {
      player(s, 'p1').position = 10;
      give(s, 'p1', 13);
      rig(s, [1, 2]);
    });
    expect(getLegalActions(g, 'p1').canPayJailFine).toBe(false);
    expect(player(act(g, 'p1', { type: 'ROLL_DICE' }).state, 'p1').position).toBe(13);
  });

  it('jail fines go to the Free Parking pot in pot mode', () => {
    const g = jailed({ freeParking: 'pot' });
    expect(act(g, 'p1', { type: 'PAY_JAIL_FINE' }).state.freeParkingPot).toBe(50);
  });
});
