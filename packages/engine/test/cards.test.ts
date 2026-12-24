import { describe, expect, it } from 'vitest';
import type { DeckId, GameState, HouseRules } from '../src/index.js';
import { act, edit, give, newGame, player, rig, topCard, types } from './helpers.js';

/** Start positions + dice that land on each card space without passing GO. */
const LANDINGS: Record<number, { from: number; dice: [number, number] }> = {
  7: { from: 4, dice: [1, 2] },
  22: { from: 19, dice: [1, 2] },
  36: { from: 33, dice: [1, 2] },
  17: { from: 14, dice: [1, 2] },
  33: { from: 29, dice: [1, 3] },
};

function draw(cardId: string, on: number, opts: { players?: number; rules?: Partial<HouseRules>; setup?: (s: GameState) => void; extraDice?: [number, number] } = {}) {
  const deck: DeckId = on === 17 || on === 33 || on === 2 ? 'communityChest' : 'chance';
  const landing = LANDINGS[on];
  if (!landing) throw new Error(`no landing for ${on}`);
  const g = edit(newGame(opts.players ?? 2, opts.rules), (s) => {
    player(s, 'p1').position = landing.from;
    topCard(s, deck, cardId);
    opts.setup?.(s);
    rig(s, landing.dice, ...(opts.extraDice ? [opts.extraDice] : []));
  });
  const r = act(g, 'p1', { type: 'ROLL_DICE' });
  expect(r.events.find((e) => e.type === 'CARD_DRAWN')).toMatchObject({ cardId, deck });
  return r;
}

const cash = (s: GameState, id = 'p1') => player(s, id).cash;
const pos = (s: GameState) => player(s, 'p1').position;

describe('Chance cards', () => {
  it('Advance to Boardwalk', () => {
    const r = draw('chance-boardwalk', 7);
    expect(pos(r.state)).toBe(39);
    expect(r.state.phase).toBe('awaiting-buy');
    expect(cash(r.state)).toBe(1500);
    expect(r.events.find((e) => e.type === 'MOVED' && e.mode === 'teleport')).toMatchObject({ from: 7, to: 39 });
  });

  it('Advance to Go collects salary (double with the exact-GO rule)', () => {
    expect(cash(draw('chance-go', 7).state)).toBe(1700);
    expect(cash(draw('chance-go', 7, { rules: { doubleSalaryOnExactGo: true } }).state)).toBe(1900);
  });

  it('Advance to Illinois / St. Charles collect salary only when passing GO', () => {
    expect(cash(draw('chance-illinois', 7).state)).toBe(1500);
    const r = draw('chance-illinois', 36);
    expect(pos(r.state)).toBe(24);
    expect(cash(r.state)).toBe(1700);
    expect(cash(draw('chance-st-charles', 7).state)).toBe(1500);
    const r2 = draw('chance-st-charles', 22);
    expect(pos(r2.state)).toBe(11);
    expect(cash(r2.state)).toBe(1700);
  });

  it('Take a trip to Reading Railroad passes GO from every Chance space', () => {
    const r = draw('chance-reading', 7);
    expect(pos(r.state)).toBe(5);
    expect(cash(r.state)).toBe(1700);
  });

  it('Advance to the nearest Railroad: may buy if unowned, pays double rent if owned', () => {
    expect(pos(draw('chance-railroad-1', 7).state)).toBe(15);
    expect(draw('chance-railroad-1', 7).state.phase).toBe('awaiting-buy');
    expect(pos(draw('chance-railroad-2', 22).state)).toBe(25);
    const fromLast = draw('chance-railroad-1', 36);
    expect(pos(fromLast.state)).toBe(5);
    expect(cash(fromLast.state)).toBe(1700);
    const owned = draw('chance-railroad-2', 7, { setup: (s) => give(s, 'p2', 15, 25) });
    expect(owned.events.at(-1)).toMatchObject({ type: 'RENT_PAID', amount: 100 });
  });

  it('Advance to the nearest Utility: may buy if unowned, pays 10x a fresh throw if owned', () => {
    expect(pos(draw('chance-utility', 7).state)).toBe(12);
    expect(pos(draw('chance-utility', 22).state)).toBe(28);
    const fromLast = draw('chance-utility', 36);
    expect(pos(fromLast.state)).toBe(12);
    expect(cash(fromLast.state)).toBe(1700);
    expect(fromLast.state.phase).toBe('awaiting-buy');
    const owned = draw('chance-utility', 7, { setup: (s) => give(s, 'p2', 12), extraDice: [3, 4] });
    expect(owned.events.filter((e) => e.type === 'DICE_ROLLED')).toHaveLength(2);
    expect(owned.events.at(-1)).toMatchObject({ type: 'RENT_PAID', amount: 70 });
    expect(owned.state.lastRoll?.total).toBe(3);
  });

  it('Go Back 3 Spaces resolves the new space', () => {
    const tax = draw('chance-back-3', 7);
    expect(pos(tax.state)).toBe(4);
    expect(cash(tax.state)).toBe(1300);
    expect(tax.events.find((e) => e.type === 'MOVED' && e.mode === 'back')).toMatchObject({ from: 7, to: 4, passedGo: false });
    const chest = draw('chance-back-3', 36, { setup: (s) => topCard(s, 'communityChest', 'cc-inherit') });
    expect(pos(chest.state)).toBe(33);
    expect(cash(chest.state)).toBe(1600);
  });

  it('Go to Jail', () => {
    const r = draw('chance-jail', 36);
    expect(player(r.state, 'p1')).toMatchObject({ position: 10, inJail: true, cash: 1500 });
    expect(r.events.find((e) => e.type === 'SENT_TO_JAIL')).toMatchObject({ reason: 'card' });
  });

  it('Get Out of Jail Free is held by the player', () => {
    const r = draw('chance-jail-free', 7);
    expect(player(r.state, 'p1').jailCards).toEqual(['chance-jail-free']);
    expect(r.state.decks.chance.held).toEqual(['chance-jail-free']);
    expect(r.state.decks.chance.order).toHaveLength(15);
  });

  it('General repairs: $25 per house, $100 per hotel', () => {
    const r = draw('chance-repairs', 7, {
      setup: (s) => {
        give(s, 'p1', 37, 39, 1, 3);
        s.properties[37]!.houses = 5;
        s.properties[1]!.houses = 2;
        s.properties[3]!.houses = 1;
      },
    });
    expect(cash(r.state)).toBe(1500 - 3 * 25 - 100);
  });

  it('Chairman of the Board pays each player $50', () => {
    const r = draw('chance-chairman', 7, { players: 3 });
    expect(r.state.players.map((p) => p.cash)).toEqual([1400, 1550, 1550]);
  });

  it.each([
    ['chance-dividend', 50],
    ['chance-loan', 150],
    ['chance-speeding', -15],
  ])('%s changes cash by %i', (id, delta) => {
    expect(cash(draw(id, 22).state)).toBe(1500 + delta);
  });
});

describe('Community Chest cards', () => {
  it.each([
    ['cc-bank-error', 200],
    ['cc-doctor', -50],
    ['cc-stock', 50],
    ['cc-holiday', 100],
    ['cc-tax-refund', 20],
    ['cc-life-insurance', 100],
    ['cc-hospital', -100],
    ['cc-school', -50],
    ['cc-consultancy', 25],
    ['cc-beauty', 10],
    ['cc-inherit', 100],
  ])('%s changes cash by %i', (id, delta) => {
    expect(cash(draw(id, 17).state)).toBe(1500 + delta);
  });

  it('Advance to Go', () => {
    const r = draw('cc-go', 33);
    expect(pos(r.state)).toBe(0);
    expect(cash(r.state)).toBe(1700);
  });

  it('Go to Jail', () => {
    expect(player(draw('cc-jail', 17).state, 'p1')).toMatchObject({ position: 10, inJail: true });
  });

  it('Get Out of Jail Free', () => {
    const r = draw('cc-jail-free', 17);
    expect(player(r.state, 'p1').jailCards).toEqual(['cc-jail-free']);
    expect(r.state.decks.communityChest.held).toEqual(['cc-jail-free']);
  });

  it('Birthday: collect $10 from every player', () => {
    const r = draw('cc-birthday', 17, { players: 4 });
    expect(r.state.players.map((p) => p.cash)).toEqual([1530, 1490, 1490, 1490]);
  });

  it('Street repairs: $40 per house, $115 per hotel', () => {
    const r = draw('cc-street-repairs', 17, {
      setup: (s) => {
        give(s, 'p1', 37, 39);
        s.properties[37]!.houses = 5;
        s.properties[39]!.houses = 4;
      },
    });
    expect(cash(r.state)).toBe(1500 - 4 * 40 - 115);
  });

  it('puts drawn cards at the bottom of the deck', () => {
    const r = draw('cc-inherit', 17);
    expect(r.state.decks.communityChest.order.at(-1)).toBe('cc-inherit');
    expect(r.state.decks.communityChest.order).toHaveLength(16);
    expect(types(r.events)).toEqual(['DICE_ROLLED', 'MOVED', 'CARD_DRAWN', 'MONEY_TRANSFER']);
  });

  it('card fees go to the Free Parking pot in pot mode', () => {
    expect(draw('cc-hospital', 17, { rules: { freeParking: 'pot' } }).state.freeParkingPot).toBe(100);
    expect(draw('cc-hospital', 17).state.freeParkingPot).toBe(0);
  });
});
