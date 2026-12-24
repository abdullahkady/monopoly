import { describe, expect, it } from 'vitest';
import type { Seat } from '@monopoly/protocol';
import { seatPermissions, suggestSeat } from '../lobby';

const room = { hostClientId: 'host', status: 'lobby' as const };
const bot = (originalClientId: string | null): Seat => ({
  playerId: 'b',
  name: 'Bot',
  token: 'car',
  color: '#000',
  controller: { kind: 'bot' },
  connected: true,
  originalClientId,
});

describe('suggestSeat', () => {
  it('suggests "Player N" for the next seat, skipping taken names', () => {
    const seats = [bot('a'), { ...bot('a'), playerId: 'c', name: 'Player 3', token: 'dog' as const }];
    expect(suggestSeat([], { bot: false }).name).toBe('Player 1');
    expect(suggestSeat(seats, { bot: false }).name).toBe('Player 4');
    expect(suggestSeat(seats.slice(0, 1), { bot: false }).name).toBe('Player 2');
  });
});

describe('seatPermissions (bot seats)', () => {
  it('lets only the host or the adder edit/remove a bot', () => {
    const hostBot = bot('host');
    expect(seatPermissions(hostBot, room, 'guest')).toMatchObject({ canEdit: false, canRemove: false });
    expect(seatPermissions(hostBot, room, 'host')).toMatchObject({ canEdit: true, canRemove: true });
    const guestBot = bot('guest');
    expect(seatPermissions(guestBot, room, 'guest')).toMatchObject({ canEdit: true, canRemove: true });
    expect(seatPermissions(guestBot, room, 'other')).toMatchObject({ canEdit: false, canRemove: false });
    expect(seatPermissions(guestBot, room, 'host')).toMatchObject({ canEdit: true, canRemove: true });
  });

  it('treats legacy bots without an adder as host-only', () => {
    expect(seatPermissions(bot(null), room, 'guest')).toMatchObject({ canEdit: false, canRemove: false });
    expect(seatPermissions(bot(null), room, null)).toMatchObject({ canEdit: false, canRemove: false });
    expect(seatPermissions(bot(null), room, 'host')).toMatchObject({ canEdit: true, canRemove: true });
  });

  it('allows nothing outside the lobby', () => {
    expect(seatPermissions(bot('host'), { ...room, status: 'playing' }, 'host')).toMatchObject({ canEdit: false, canRemove: false });
  });
});
