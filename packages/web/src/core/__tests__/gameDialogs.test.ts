import { describe, expect, it } from 'vitest';
import { DEFAULT_RULES, getLegalActions, type Player } from '@monopoly/engine';
import type { PauseInfo, RoomMember, Seat } from '@monopoly/protocol';
import { buildFixtureState } from '../dev/fixtures';
import { describeSpace, pauseReason, propertyActionOptions, rentStatus, seatsNeedingHelp, seatStatus, titleDeedContext } from '../gameDialogs';

const member = (clientId: string, displayName: string) => ({ clientId, displayName, connected: true }) as RoomMember;
const seat = (playerId: string, controller: Seat['controller'], connected = true) => ({ playerId, name: playerId, controller, connected }) as Seat;

describe('describeSpace', () => {
  it('uses the room rules', () => {
    expect(describeSpace('go', DEFAULT_RULES)).toBe('Collect $200 salary every time you pass GO.');
    expect(describeSpace('freeParking', { ...DEFAULT_RULES, freeParking: 'pot' })).toBe('House rule: collect the jackpot of taxes and fees!');
    expect(describeSpace('street', DEFAULT_RULES)).toBe('');
  });
});

describe('rentStatus and titleDeedContext', () => {
  it('describes rent for owned, mortgaged and unowned properties', () => {
    const s = buildFixtureState('turn');
    const owned = Object.entries(s.properties).find(([, p]) => p?.owner && !p.mortgaged && p.houses === 0)!;
    expect(rentStatus(s, Number(owned[0]))).toMatch(/^Rent (\$[\d,]+|\d+× dice)$/);
    s.properties[Number(owned[0])]!.mortgaged = true;
    expect(rentStatus(s, Number(owned[0]))).toBe('No rent (mortgaged)');
    const unowned = [1, 3, 6, 8, 9, 11, 13, 14, 16, 18, 19].find((i) => !s.properties[i]?.owner)!;
    expect(rentStatus(s, unowned)).toBe('');
  });

  it('counts the owner’s railroads for the deed', () => {
    const s = buildFixtureState('turn');
    for (const i of [5, 15, 25]) s.properties[i] = { owner: 'p2', houses: 0, mortgaged: false };
    s.properties[35] = { owner: 'p3', houses: 0, mortgaged: false };
    expect(titleDeedContext(s, 5, 'p2')).toMatchObject({ ownerRailroads: 3, ownerUtilities: 0, fullGroup: false });
    expect(titleDeedContext(s, 5, null).ownerRailroads).toBe(0);
  });
});

describe('propertyActionOptions', () => {
  it('lists only the legal moves, with prices', () => {
    const s = buildFixtureState('turn');
    const legal = getLegalActions(s, 'p1');
    const [buildable] = legal.buildable;
    if (buildable !== undefined) {
      expect(propertyActionOptions(s, legal, buildable).map((o) => o.kind)).toContain('build');
      expect(propertyActionOptions(s, legal, buildable).find((o) => o.kind === 'build')!.label).toMatch(/^(House|Hotel) \$\d+$/);
    }
    const [mortgageable] = legal.mortgageable;
    expect(propertyActionOptions(s, legal, mortgageable!)).toContainEqual({ kind: 'mortgage', label: expect.stringMatching(/^Mortgage \+\$\d+$/) });
    expect(propertyActionOptions(s, { ...legal, buildable: [], sellable: [], mortgageable: [], unmortgageable: [] }, mortgageable!)).toEqual([]);
    expect(propertyActionOptions(s, legal, 0)).toEqual([]);
  });
});

describe('pause texts', () => {
  const room = { members: [member('c1', 'Ann')], serverNow: 1_000_000 };
  const pause = (over: Partial<PauseInfo>) => ({ reason: 'manual', by: null, since: 1_000_000, disconnectedPlayers: [], ...over }) as PauseInfo;

  it('explains why the game is paused', () => {
    expect(pauseReason(pause({ reason: 'disconnect', disconnectedPlayers: ['p1', 'p2'] }), room, (id) => id.toUpperCase())).toBe(
      'P1 and P2 lost connection.',
    );
    expect(pauseReason(pause({ by: 'c1' }), room, String)).toMatch(/^Paused by Ann .+\.$/);
    expect(pauseReason(pause({}), room, String)).toBe('The game is on hold.');
  });

  it('describes who plays a seat', () => {
    expect(seatStatus(seat('p1', { kind: 'vacant' }), room.members)).toBe('Open seat');
    expect(seatStatus(seat('p1', { kind: 'bot' }), room.members)).toBe('Played by the bot');
    expect(seatStatus(seat('p1', { kind: 'human', clientId: 'c1' }, false), room.members)).toBe('Disconnected');
    expect(seatStatus(seat('p1', { kind: 'human', clientId: 'c1' }), room.members)).toBe('Played by Ann');
    expect(seatStatus(seat('p1', { kind: 'human', clientId: 'zz' }), room.members)).toBe('Played by someone else');
  });

  it('lists seats that need someone: mine from before, open or offline seats still in the game', () => {
    const seats = [
      seat('a', { kind: 'human', clientId: 'c1' }),
      seat('b', { kind: 'vacant' }),
      seat('c', { kind: 'human', clientId: 'c2' }, false),
      seat('d', { kind: 'vacant' }),
      seat('e', { kind: 'bot' }),
    ];
    const players = [{ id: 'd', bankrupt: true }] as Player[];
    expect(seatsNeedingHelp(seats, players, new Set(['e'])).map((s) => s.playerId)).toEqual(['b', 'c', 'e']);
  });
});
