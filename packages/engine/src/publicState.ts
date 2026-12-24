import type { GameState, PublicGameState } from './types.js';

/** Strips the PRNG state and the hidden deck order. */
export function toPublicState(state: GameState): PublicGameState {
  const { rngState: _rng, decks, ...rest } = state;
  return {
    ...rest,
    decks: {
      chance: { remaining: decks.chance.order.length, held: [...decks.chance.held] },
      communityChest: { remaining: decks.communityChest.order.length, held: [...decks.communityChest.held] },
    },
  };
}
