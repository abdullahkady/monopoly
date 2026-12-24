import { describe, expect, it } from 'vitest';
import { BOARD, CARDS, COLOR_GROUPS, getCard, getSpace, isOwnable, type StreetSpace } from '../src/index.js';

describe('board data', () => {
  it('has 40 spaces indexed by position', () => {
    expect(BOARD).toHaveLength(40);
    BOARD.forEach((s, i) => expect(s.index).toBe(i));
    expect(getSpace(0).name).toBe('GO');
    expect(getSpace(39).name).toBe('Boardwalk');
    expect(() => getSpace(40)).toThrow();
  });

  it('has the classic US layout', () => {
    const kinds = BOARD.map((s) => s.kind);
    expect(kinds.filter((k) => k === 'street')).toHaveLength(22);
    expect(kinds.filter((k) => k === 'railroad')).toHaveLength(4);
    expect(kinds.filter((k) => k === 'utility')).toHaveLength(2);
    expect(kinds.filter((k) => k === 'chance')).toHaveLength(3);
    expect(kinds.filter((k) => k === 'communityChest')).toHaveLength(3);
    expect(BOARD.filter((s) => s.kind === 'chance').map((s) => s.index)).toEqual([7, 22, 36]);
    expect(BOARD.filter((s) => s.kind === 'communityChest').map((s) => s.index)).toEqual([2, 17, 33]);
    expect(BOARD.filter((s) => s.kind === 'railroad').map((s) => s.name)).toEqual([
      'Reading Railroad', 'Pennsylvania Railroad', 'B. & O. Railroad', 'Short Line',
    ]);
    expect(BOARD.filter((s) => s.kind === 'utility').map((s) => s.name)).toEqual(['Electric Company', 'Water Works']);
    expect(getSpace(4).kind).toBe('incomeTax');
    expect(getSpace(38).kind).toBe('luxuryTax');
    expect(getSpace(10).kind).toBe('jail');
    expect(getSpace(20).kind).toBe('freeParking');
    expect(getSpace(30).kind).toBe('goToJail');
  });

  it('matches official price, mortgage and rent totals', () => {
    const ownable = BOARD.filter(isOwnable);
    expect(ownable.reduce((sum, s) => sum + s.price, 0)).toBe(5690);
    expect(ownable.reduce((sum, s) => sum + s.mortgage, 0)).toBe(2845);
    for (const s of ownable) expect(s.mortgage).toBe(s.price / 2);
    const streets = BOARD.filter((s): s is StreetSpace => s.kind === 'street');
    expect(streets.reduce((sum, s) => sum + s.price, 0)).toBe(4590);
    expect(streets.reduce((sum, s) => sum + s.rent[0], 0)).toBe(391);
    expect(streets.reduce((sum, s) => sum + s.rent[5], 0)).toBe(21850);
    expect(streets.reduce((sum, s) => sum + s.houseCost, 0)).toBe(2750);
    const boardwalk = getSpace(39) as StreetSpace;
    expect(boardwalk).toMatchObject({ price: 400, houseCost: 200, mortgage: 200, rent: [50, 200, 600, 1400, 1700, 2000] });
    const med = getSpace(1) as StreetSpace;
    expect(med).toMatchObject({ name: 'Mediterranean Avenue', price: 60, houseCost: 50, rent: [2, 10, 30, 90, 160, 250] });
  });

  it('defines the 8 colour groups', () => {
    expect(Object.values(COLOR_GROUPS).map((g) => g.length)).toEqual([2, 3, 3, 3, 3, 3, 3, 2]);
    for (const [group, lots] of Object.entries(COLOR_GROUPS)) {
      for (const i of lots) expect((getSpace(i) as StreetSpace).group).toBe(group);
    }
  });
});

describe('card data', () => {
  it('has 16 cards per deck with unique ids', () => {
    expect(CARDS.chance).toHaveLength(16);
    expect(CARDS.communityChest).toHaveLength(16);
    const ids = [...CARDS.chance, ...CARDS.communityChest].map((c) => c.id);
    expect(new Set(ids).size).toBe(32);
    for (const c of CARDS.chance) expect(c.deck).toBe('chance');
    for (const c of CARDS.communityChest) expect(c.deck).toBe('communityChest');
    expect(getCard('chance-boardwalk').effect).toEqual({ kind: 'advanceTo', space: 39, collectGo: true });
    expect(() => getCard('nope')).toThrow();
  });

  it('contains exactly one Get Out of Jail Free card per deck and two nearest-railroad cards', () => {
    expect(CARDS.chance.filter((c) => c.effect.kind === 'getOutOfJailFree')).toHaveLength(1);
    expect(CARDS.communityChest.filter((c) => c.effect.kind === 'getOutOfJailFree')).toHaveLength(1);
    expect(CARDS.chance.filter((c) => c.effect.kind === 'advanceToNearest' && c.effect.target === 'railroad')).toHaveLength(2);
  });
});
