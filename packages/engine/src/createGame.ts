import { OWNABLE_INDICES } from './board.js';
import { CARDS } from './cards.js';
import { createCtx, emit, finishCtx } from './internal/context.js';
import type { HouseRules } from './rules.js';
import type { GameState, PlayerSetup } from './types.js';

export interface CreateGameOptions {
  id: string;
  /** 2..8 players, in turn order (the caller decides the order). */
  players: PlayerSetup[];
  /** Already normalized. */
  rules: HouseRules;
  /** 32-bit integer seed for the PRNG. */
  seed: number;
  /** ms epoch, stored as startedAt. */
  now: number;
}

function validatePlayers(players: PlayerSetup[]): void {
  if (!Array.isArray(players) || players.length < 2 || players.length > 8) {
    throw new Error(`createGame: a game needs 2 to 8 players (got ${Array.isArray(players) ? players.length : 'none'}).`);
  }
  const ids = new Set<string>();
  const tokens = new Set<string>();
  for (const p of players) {
    if (typeof p.id !== 'string' || p.id === '') throw new Error('createGame: every player needs a non-empty id.');
    if (p.id === 'system') throw new Error('createGame: "system" is reserved and cannot be a player id.');
    if (ids.has(p.id)) throw new Error(`createGame: duplicate player id "${p.id}".`);
    if (tokens.has(p.token)) throw new Error(`createGame: token "${p.token}" is used by more than one player.`);
    ids.add(p.id);
    tokens.add(p.token);
  }
}

/** Throws an Error on invalid options (2..8 players, unique ids and tokens); the caller is trusted. */
export function createGame(opts: CreateGameOptions): GameState {
  validatePlayers(opts.players);
  const { rules } = opts;
  const properties: GameState['properties'] = {};
  for (const i of OWNABLE_INDICES) properties[i] = { owner: null, mortgaged: false, houses: 0 };

  const state: GameState = {
    id: opts.id,
    version: 0,
    rules,
    players: opts.players.map((p) => ({
      id: p.id,
      name: p.name,
      token: p.token,
      color: p.color,
      cash: rules.startingCash,
      position: 0,
      inJail: false,
      jailTurns: 0,
      jailCards: [],
      bankrupt: false,
      passedGoOnce: false,
    })),
    currentPlayerIndex: 0,
    phase: 'pre-roll',
    resumePhase: 'pre-roll',
    properties,
    bank: { houses: rules.totalHouses, hotels: rules.totalHotels },
    freeParkingPot: rules.freeParking === 'pot' ? rules.freeParkingSeed : 0,
    decks: { chance: { order: [], held: [] }, communityChest: { order: [], held: [] } },
    lastRoll: null,
    doublesCount: 0,
    extraRollPending: false,
    auction: null,
    auctionQueue: [],
    trades: [],
    debts: [],
    mortgageDecisions: [],
    turnNumber: 1,
    log: [],
    nextEventId: 1,
    winner: null,
    endReason: null,
    startedAt: opts.now,
    rngState: opts.seed >>> 0,
  };

  const ctx = createCtx(state);
  state.decks.chance.order = ctx.rng.shuffle(CARDS.chance.map((c) => c.id));
  state.decks.communityChest.order = ctx.rng.shuffle(CARDS.communityChest.map((c) => c.id));
  emit(ctx, { type: 'GAME_STARTED', players: state.players.map((p) => p.id) });
  const first = state.players[0];
  if (first) emit(ctx, { type: 'TURN_STARTED', player: first.id });
  return finishCtx(ctx, false);
}
