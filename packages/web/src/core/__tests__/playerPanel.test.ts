import { describe, expect, it } from 'vitest';
import type { Player } from '@monopoly/engine';
import type { Seat } from '@monopoly/protocol';
import { propertiesByGroup } from '../board';
import { buildFixtureState } from '../dev/fixtures';
import { ownershipStrip, playerOrder, seatBadges } from '../playerPanel';

const player = (over: Partial<Player> = {}) => ({ id: 'p1', name: 'Alice', bankrupt: false, inJail: false, jailCards: [], ...over }) as Player;
const seat = (controller: Seat['controller'], connected = true) => ({ playerId: 'p1', controller, connected }) as Seat;
const labels = (...args: Parameters<typeof seatBadges>) => seatBadges(...args).map((b) => b.label);

describe('playerOrder', () => {
  it('moves bankrupt players to the end, keeping seat order otherwise', () => {
    const ps = [player({ id: 'a' }), player({ id: 'b', bankrupt: true }), player({ id: 'c' })];
    expect(playerOrder(ps).map((p) => p.id)).toEqual(['a', 'c', 'b']);
  });
});

describe('seatBadges', () => {
  it('marks the current turn and my seat', () => {
    expect(labels(player(), seat({ kind: 'human', clientId: 'me' }), { mine: true, current: true })).toEqual(['Turn', 'You']);
  });

  it('shows who controls the seat', () => {
    expect(labels(player(), seat({ kind: 'bot' }), { mine: false, current: false })).toEqual(['Bot']);
    expect(labels(player(), seat({ kind: 'vacant' }), { mine: false, current: false })).toEqual(['Open seat']);
    expect(labels(player(), seat({ kind: 'human', clientId: 'x' }, false), { mine: false, current: false })).toEqual(['Offline']);
  });

  it('shows jail, bankruptcy and jail cards; no turn badge for a bankrupt player', () => {
    const badges = seatBadges(player({ inJail: true, bankrupt: true, jailCards: ['c1', 'c2'] }), null, { mine: false, current: true });
    expect(badges.map((b) => [b.label, b.tone])).toEqual([
      ['In jail', 'warn'],
      ['Bankrupt', 'danger'],
      ['🎟 2', 'neutral'],
    ]);
    expect(badges[2]!.title).toBe('Get Out of Jail Free cards');
  });
});

describe('ownershipStrip', () => {
  it('has a pip for every ownable space, marking owned and mortgaged ones', () => {
    const state = buildFixtureState('turn');
    const strip = ownershipStrip(propertiesByGroup(state, 'p1'));
    expect(strip.flatMap((g) => g.pips)).toHaveLength(28);
    const owned = strip.flatMap((g) => g.pips.filter((p) => p.owned).map((p) => p.index));
    const expected = Object.entries(state.properties)
      .filter(([, s]) => s?.owner === 'p1')
      .map(([i]) => Number(i));
    expect(owned.sort((a, b) => a - b)).toEqual(expected.sort((a, b) => a - b));
    for (const g of strip) for (const p of g.pips) expect(p.mortgaged).toBe(!!(p.owned && state.properties[p.index]?.mortgaged));
  });
});
