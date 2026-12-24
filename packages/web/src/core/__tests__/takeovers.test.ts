import { describe, expect, it } from 'vitest';
import type { Seat } from '@monopoly/protocol';
import { seatTakeovers, type SeatTakeoverInput } from '../seats';
import { rememberHeldSeats } from '../store';

const human = (playerId: string, clientId: string, connected = true, original: string | null = clientId): Seat => ({
  playerId,
  name: playerId.toUpperCase(),
  token: 'car',
  color: '#000',
  controller: { kind: 'human', clientId },
  connected,
  originalClientId: original,
});
const bot = (playerId: string, original: string | null = 'host'): Seat => ({
  ...human(playerId, 'x'),
  controller: { kind: 'bot' },
  originalClientId: original,
});
const vacant = (playerId: string, original: string | null = 'x'): Seat => ({
  ...human(playerId, 'x'),
  controller: { kind: 'vacant' },
  originalClientId: original,
});

const input = (over: Partial<SeatTakeoverInput>): SeatTakeoverInput => ({
  seats: [],
  clientId: 'me',
  status: 'playing',
  bankrupt: [],
  heldBefore: [],
  ...over,
});

const summary = (i: SeatTakeoverInput) => seatTakeovers(i).map((t) => `${t.seat.playerId}:${t.reason}`);

describe('seatTakeovers', () => {
  it('offers a returning player their seat back once the bot plays it', () => {
    const seats = [human('alice', 'host'), bot('carol', 'me'), bot('rich', 'host')];
    const list = seatTakeovers(input({ seats, heldBefore: ['carol'] }));
    expect(list.map((t) => `${t.seat.playerId}:${t.reason}`)).toEqual(['carol:reclaim', 'rich:bot']);
    expect(list[0]!.label).toBe('Take back your seat');
    expect(list[0]!.confirm).toBeNull();
  });

  it('asks before taking a seat away from the bot', () => {
    const [t] = seatTakeovers(input({ seats: [bot('rich')] }));
    expect(t!.reason).toBe('bot');
    expect(t!.label).toBe('Play as RICH');
    expect(t!.confirm).toBe('Play as RICH?');
  });

  it('a bot I added (never played by me) is a bot seat, not a reclaim', () => {
    expect(summary(input({ clientId: 'host', seats: [human('alice', 'host'), bot('rich', 'host')] }))).toEqual(['rich:bot']);
  });

  it('without local memory, my own non-bot seat still counts as a reclaim', () => {
    const seats = [human('carol', 'dave', true, 'me'), vacant('bob', 'me'), bot('rich', 'me')];
    expect(summary(input({ seats, heldBefore: undefined }))).toEqual(['carol:reclaim', 'bob:reclaim', 'rich:bot']);
  });

  it('reclaims a seat another member holds now', () => {
    expect(summary(input({ seats: [human('carol', 'dave', true, 'me')], heldBefore: ['carol'] }))).toEqual(['carol:reclaim']);
  });

  it('offers vacant and disconnected seats, never connected humans', () => {
    const seats = [human('alice', 'host'), human('bob', 'other', false), vacant('carol'), bot('rich')];
    expect(summary(input({ seats }))).toEqual(['carol:vacant', 'bob:disconnected', 'rich:bot']);
  });

  it('skips my own seats and bankrupt seats', () => {
    const seats = [human('alice', 'me'), bot('rich'), vacant('carol')];
    expect(summary(input({ seats, bankrupt: ['rich'] }))).toEqual(['carol:vacant']);
  });

  it('only applies to a running game and a known client', () => {
    const seats = [bot('rich'), vacant('carol')];
    expect(summary(input({ seats, status: 'lobby' }))).toEqual([]);
    expect(summary(input({ seats, status: 'finished' }))).toEqual([]);
    expect(summary(input({ seats, clientId: null }))).toEqual([]);
  });

  it('lists reclaims first, then open, offline and bot seats (seat order within)', () => {
    const seats = [bot('b1'), human('h1', 'o', false), vacant('v1'), bot('mine', 'me'), vacant('v2')];
    expect(summary(input({ seats, heldBefore: ['mine'] }))).toEqual(['mine:reclaim', 'v1:vacant', 'v2:vacant', 'h1:disconnected', 'b1:bot']);
  });
});

describe('rememberHeldSeats', () => {
  it('records seats I control and keeps the same object when nothing is new', () => {
    const snap = { code: 'ABCDE', seats: [human('a', 'me'), human('b', 'other'), bot('c')] };
    const held = rememberHeldSeats({}, snap, 'me');
    expect(held).toEqual({ ABCDE: ['a'] });
    expect(rememberHeldSeats(held, snap, 'me')).toBe(held);
  });

  it('keeps seats I no longer control', () => {
    const held = rememberHeldSeats({ ABCDE: ['a'] }, { code: 'ABCDE', seats: [bot('a'), human('b', 'me')] }, 'me');
    expect(held).toEqual({ ABCDE: ['a', 'b'] });
  });

  it('caps the number of remembered rooms, dropping the oldest', () => {
    let held = {};
    for (let i = 0; i < 35; i++) held = rememberHeldSeats(held, { code: `R${String(i).padStart(4, '0')}`, seats: [human('a', 'me')] }, 'me');
    const codes = Object.keys(held);
    expect(codes).toHaveLength(30);
    expect(codes[0]).toBe('R0005');
    expect(codes.at(-1)).toBe('R0034');
  });

  it('does nothing without a client id', () => {
    const held = {};
    expect(rememberHeldSeats(held, { code: 'ABCDE', seats: [human('a', 'me')] }, null)).toBe(held);
  });
});
