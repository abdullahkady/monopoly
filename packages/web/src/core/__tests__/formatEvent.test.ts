import { describe, expect, it } from 'vitest';
import type { GameEvent, Player } from '@monopoly/engine';
import { formatEvent } from '../formatEvent';

const player = (id: string, name: string) => ({ id, name }) as Player;
const state = { players: [player('a', 'Alice'), player('b', 'Bob')] };

type NewEvent = GameEvent extends infer T ? (T extends GameEvent ? Omit<T, 'id' | 'turn'> : never) : never;
const ev = (e: NewEvent, id = 1): GameEvent => ({ id, turn: 3, ...e }) as GameEvent;

describe('formatEvent', () => {
  it('describes dice rolls and doubles', () => {
    expect(formatEvent(ev({ type: 'DICE_ROLLED', player: 'a', dice: [3, 4], isDouble: false }), state).text).toBe('Alice rolled 3 + 4 = 7.');
    const doubles = formatEvent(ev({ type: 'DICE_ROLLED', player: 'a', dice: [2, 2], isDouble: true }), state);
    expect(doubles.text).toBe('Alice rolled 2 + 2 = 4 — doubles!');
    expect(doubles.tone).toBe('highlight');
  });

  it('names spaces and both parties for rent', () => {
    const line = formatEvent(ev({ type: 'RENT_PAID', from: 'a', to: 'b', amount: 50, space: 39 }), state);
    expect(line.text).toBe('Alice paid $50 rent to Bob for Boardwalk.');
    expect(line.players).toEqual(['a', 'b']);
    expect(line.space).toBe(39);
    expect(line.tone).toBe('negative');
  });

  it('handles bank transfers in both directions', () => {
    expect(formatEvent(ev({ type: 'MONEY_TRANSFER', from: null, to: 'a', amount: 200, reason: 'Community Chest' }), state).text).toBe(
      'Alice received $200 from the bank (Community Chest).',
    );
    expect(formatEvent(ev({ type: 'MONEY_TRANSFER', from: 'b', to: null, amount: 15, reason: '' }), state).text).toBe(
      'Bob paid $15 to the bank.',
    );
  });

  it('keeps id and turn for the log', () => {
    const line = formatEvent(ev({ type: 'TURN_STARTED', player: 'b' }, 42), state);
    expect(line).toMatchObject({ id: 42, turn: 3, icon: 'turn', text: "Bob's turn." });
  });

  it('falls back when a player is unknown', () => {
    expect(formatEvent(ev({ type: 'TURN_STARTED', player: 'zzz' }), state).text).toBe("Someone's turn.");
    expect(formatEvent(ev({ type: 'TURN_STARTED', player: 'a' }), null).text).toBe("Someone's turn.");
  });

  it('announces the winner', () => {
    const line = formatEvent(ev({ type: 'GAME_OVER', winner: 'b', reason: 'bankruptcy' }), state);
    expect(line.text).toContain('Bob');
    expect(line.icon).toBe('trophy');
  });

  it('formats every event type without throwing', () => {
    const samples: NewEvent[] = [
      { type: 'GAME_STARTED', players: ['a', 'b'] },
      { type: 'MOVED', player: 'a', from: 0, to: 5, passedGo: false, mode: 'walk' },
      { type: 'PROPERTY_BOUGHT', player: 'a', space: 1, price: 60 },
      { type: 'SENT_TO_JAIL', player: 'a', reason: 'doubles' },
      { type: 'AUCTION_NO_SALE', space: 24 },
      { type: 'BANKRUPT', player: 'a', creditor: 'b' },
    ] as NewEvent[];
    for (const s of samples) {
      const line = formatEvent(ev(s), state);
      expect(line.text.length).toBeGreaterThan(0);
      expect(line.text).not.toContain('undefined');
    }
  });
});
