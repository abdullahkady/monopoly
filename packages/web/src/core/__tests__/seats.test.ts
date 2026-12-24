import { describe, expect, it } from 'vitest';
import type { Seat } from '@monopoly/protocol';
import { deriveSeatContext, type SeatContextInput } from '../seats';

const human = (playerId: string, clientId: string, connected = true): Seat => ({
  playerId,
  name: playerId.toUpperCase(),
  token: 'car',
  color: '#000',
  controller: { kind: 'human', clientId },
  connected,
  originalClientId: clientId,
});
const bot = (playerId: string): Seat => ({ ...human(playerId, 'x'), controller: { kind: 'bot' }, originalClientId: null });
const vacant = (playerId: string): Seat => ({ ...human(playerId, 'x'), controller: { kind: 'vacant' } });

const base = (over: Partial<SeatContextInput>): SeatContextInput => ({
  seats: [human('a', 'me'), human('b', 'me'), bot('c'), human('d', 'other')],
  clientId: 'me',
  playersToAct: [],
  currentPlayerId: null,
  bankrupt: [],
  ...over,
});

describe('deriveSeatContext (hot-seat)', () => {
  it('detects hot-seat and my seats', () => {
    const ctx = deriveSeatContext(base({}));
    expect(ctx.isHotSeat).toBe(true);
    expect(ctx.myPlayerIds).toEqual(['a', 'b']);
    expect(ctx.isSpectator).toBe(false);
  });

  it('activeSeat is the seat of mine the game waits on', () => {
    const ctx = deriveSeatContext(base({ playersToAct: ['b'], currentPlayerId: 'b' }));
    expect(ctx.activeSeat?.playerId).toBe('b');
    expect(ctx.controlledSeat?.playerId).toBe('b');
    expect(ctx.isMyTurn).toBe(true);
    expect(ctx.waitingOn).toEqual([]);
  });

  it('is null (waiting on others) when a bot or remote player acts', () => {
    const ctx = deriveSeatContext(base({ playersToAct: ['c'], currentPlayerId: 'c' }));
    expect(ctx.activeSeat).toBeNull();
    expect(ctx.isMyTurn).toBe(false);
    expect(ctx.waitingOn.map((s) => s.playerId)).toEqual(['c']);
    // Still controls something for manage/trade.
    expect(ctx.controlledSeat?.playerId).toBe('a');
  });

  it('prefers viewAs among several blocked seats of mine', () => {
    expect(deriveSeatContext(base({ playersToAct: ['a', 'b'] })).activeSeat?.playerId).toBe('a');
    expect(deriveSeatContext(base({ playersToAct: ['a', 'b'], viewAs: 'b' })).activeSeat?.playerId).toBe('b');
    // viewAs that isn't blocked doesn't steal the turn.
    expect(deriveSeatContext(base({ playersToAct: ['a'], viewAs: 'b' })).activeSeat?.playerId).toBe('a');
  });

  it('controlledSeat follows viewAs when nothing of mine is blocked', () => {
    const ctx = deriveSeatContext(base({ playersToAct: ['d'], currentPlayerId: 'd', viewAs: 'b' }));
    expect(ctx.activeSeat).toBeNull();
    expect(ctx.controlledSeat?.playerId).toBe('b');
  });

  it('asks for a handoff when the active seat changes, until acknowledged', () => {
    expect(deriveSeatContext(base({ playersToAct: ['b'] })).needsHandoff).toBe(false);
    expect(deriveSeatContext(base({ playersToAct: ['b'], handoffAck: 'a' })).needsHandoff).toBe(true);
    expect(deriveSeatContext(base({ playersToAct: ['b'], handoffAck: 'b' })).needsHandoff).toBe(false);
  });

  it('is not hot-seat once only one of my seats is still in', () => {
    const ctx = deriveSeatContext(base({ playersToAct: ['b'], bankrupt: ['a'], handoffAck: 'a' }));
    expect(ctx.isHotSeat).toBe(false);
    expect(ctx.needsHandoff).toBe(false);
    expect(ctx.controlledSeat?.playerId).toBe('b');
  });

  it('handles spectators and vacant seats', () => {
    const ctx = deriveSeatContext(base({ seats: [vacant('a'), bot('c')], playersToAct: ['a'] }));
    expect(ctx.isSpectator).toBe(true);
    expect(ctx.activeSeat).toBeNull();
    expect(ctx.controlledSeat).toBeNull();
    expect(ctx.vacantSeats.map((s) => s.playerId)).toEqual(['a']);
  });

  it('does not treat another client’s seat as mine', () => {
    const ctx = deriveSeatContext(base({ clientId: null, playersToAct: ['a'] }));
    expect(ctx.mySeats).toEqual([]);
    expect(ctx.isMyTurn).toBe(false);
  });
});
