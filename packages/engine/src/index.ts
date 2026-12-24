/**
 * Public API of the Monopoly rules engine.
 *
 * The engine is pure and deterministic: no I/O, no Date.now(), no Math.random().
 * All randomness comes from GameState.rngState. Server and web both import this package.
 */
export * from './types.js';
export * from './rules.js';
export { BOARD, COLOR_GROUPS, isOwnable, getSpace } from './board.js';
export { CARDS, getCard } from './cards.js';
export { createGame, type CreateGameOptions } from './createGame.js';
export { applyAction } from './applyAction.js';
export { getLegalActions, getPlayersToAct } from './legal.js';
export { toPublicState } from './publicState.js';
export { calculateRent, netWorth, ownsFullGroup } from './selectors.js';
export { chooseBotAction } from './bot/index.js';
