import { describe, expect, it } from 'vitest';
import type { RoomMember, Seat } from '@monopoly/protocol';
import { controllerBadge, roomPlayersMeta, roomStatusBadge, ruleControl, rulesBadge } from '../lobbyView';
import { PERCENT_FORMAT } from '../numberField';
import { RULE_DEFINITIONS } from '../rules';

const room = { members: [{ clientId: 'c2', displayName: 'Ann', connected: true } as RoomMember] };
const seat = (controller: Seat['controller'], connected = true) => ({ playerId: 'p1', controller, connected }) as Seat;
const def = (key: string) => RULE_DEFINITIONS.find((d) => d.key === key)!;

describe('controllerBadge', () => {
  it('names who plays a lobby seat', () => {
    expect(controllerBadge(seat({ kind: 'bot' }), room, 'me')).toEqual({ label: 'Bot', tone: 'info' });
    expect(controllerBadge(seat({ kind: 'vacant' }), room, 'me')).toEqual({ label: 'Open seat', tone: 'warn' });
    expect(controllerBadge(seat({ kind: 'human', clientId: 'me' }), room, 'me')).toEqual({ label: 'This device', tone: 'accent' });
    expect(controllerBadge(seat({ kind: 'human', clientId: 'c2' }), room, 'me')).toEqual({ label: 'Ann', tone: 'neutral' });
    expect(controllerBadge(seat({ kind: 'human', clientId: 'c3' }), room, 'me')).toEqual({ label: 'Remote', tone: 'neutral' });
    expect(controllerBadge(seat({ kind: 'human', clientId: 'c2' }, false), room, 'me')).toEqual({ label: 'Offline', tone: 'danger' });
  });
});

describe('room list helpers', () => {
  it('labels room status, paused first', () => {
    expect(roomStatusBadge('playing', true)).toEqual({ label: 'Paused', tone: 'warn' });
    expect(roomStatusBadge('lobby')).toEqual({ label: 'Lobby', tone: 'info' });
    expect(roomStatusBadge('unknown')).toBeNull();
  });

  it('counts players and open seats', () => {
    expect(roomPlayersMeta({ playerCount: 1, vacantSeats: 0 })).toBe('1 player');
    expect(roomPlayersMeta({ playerCount: 3, vacantSeats: 1 })).toBe('3 players · 1 open seat');
    expect(roomPlayersMeta({ playerCount: 4, vacantSeats: 2 })).toBe('4 players · 2 open seats');
  });

  it('summarises house rules', () => {
    expect(rulesBadge({ isOfficial: true, diffs: [] })).toEqual({ label: 'Official', tone: 'accent' });
    expect(rulesBadge({ isOfficial: false, diffs: [1] })).toEqual({ label: '1 house rule', tone: 'warn' });
    expect(rulesBadge({ isOfficial: false, diffs: [1, 2] }).label).toBe('2 house rules');
  });
});

describe('ruleControl', () => {
  it('picks a control per rule type', () => {
    expect(ruleControl(def('auctionsEnabled'))).toEqual({ kind: 'switch' });
    expect(ruleControl(def('freeParking'))).toEqual({
      kind: 'segmented',
      options: [
        { value: 'nothing', label: 'Nothing happens' },
        { value: 'pot', label: 'Jackpot of taxes and fees' },
      ],
    });
    expect(ruleControl(def('startingCash'))).toMatchObject({ kind: 'number', prefix: '$', suffix: undefined, format: undefined });
    expect(ruleControl(def('incomeTaxPercent'))).toMatchObject({ kind: 'number', prefix: undefined, suffix: ' %' });
  });

  it('shows rate rules (unit x) as percentages', () => {
    const rate = RULE_DEFINITIONS.find((d) => d.type === 'number' && d.unit === 'x');
    if (rate) expect(ruleControl(rate)).toMatchObject({ suffix: '%', format: PERCENT_FORMAT });
    const select = RULE_DEFINITIONS.find((d) => d.type === 'select' && d.options.length > 2);
    if (select) expect(ruleControl(select).kind).toBe('select');
  });
});
