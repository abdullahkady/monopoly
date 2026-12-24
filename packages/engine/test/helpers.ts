import { applyAction, createGame, DEFAULT_RULES, getPlayersToAct, type HouseRules } from '../src/index.js';
import { BOARD, isOwnable } from '../src/board.js';
import { Rng } from '../src/rng.js';
import type { GameAction, GameEvent, GameState, PlayerId, SpaceIndex, TokenId } from '../src/types.js';

const TOKENS: TokenId[] = ['car', 'dog', 'hat', 'boot', 'ship', 'iron', 'thimble', 'wheelbarrow'];

export function newGame(players = 2, rules: Partial<HouseRules> = {}, seed = 1): GameState {
  return createGame({
    id: 'g1',
    players: Array.from({ length: players }, (_, i) => ({
      id: `p${i + 1}`,
      name: `Player ${i + 1}`,
      token: TOKENS[i % TOKENS.length] as TokenId,
      color: '#000000',
    })),
    rules: { ...DEFAULT_RULES, ...rules },
    seed,
    now: 0,
  });
}

/** Returns a modified deep copy of the state (test setup only). */
export function edit(state: GameState, fn: (s: GameState) => void): GameState {
  const s = structuredClone(state);
  fn(s);
  return s;
}

export function player(state: GameState, id: PlayerId) {
  const p = state.players.find((x) => x.id === id);
  if (!p) throw new Error(`no player ${id}`);
  return p;
}

export function give(s: GameState, id: PlayerId, ...spaces: SpaceIndex[]): void {
  for (const i of spaces) {
    const prop = s.properties[i];
    if (!prop) throw new Error(`space ${i} is not ownable`);
    prop.owner = id;
  }
}

/** An rng state whose next d6 throws are exactly `values` (brute force search). */
export function seedFor(values: number[]): number {
  for (let seed = 1; seed < 50_000_000; seed++) {
    const rng = new Rng(seed);
    if (values.every((v) => rng.int(1, 6) === v)) return seed;
  }
  throw new Error('no seed found');
}

/** Rigs the next dice throws: pairs of dice, e.g. dice(s, [3, 4], [6, 6]). */
export function rig(s: GameState, ...rolls: [number, number][]): void {
  s.rngState = seedFor(rolls.flat());
}

/** Puts a card on top of its deck. */
export function topCard(s: GameState, deck: 'chance' | 'communityChest', cardId: string): void {
  const d = s.decks[deck];
  d.order = [cardId, ...d.order.filter((c) => c !== cardId)];
}

export function act(state: GameState, actor: PlayerId | 'system', action: GameAction | { type: 'END_GAME_TIME_LIMIT' }) {
  const r = applyAction(state, actor, action);
  if (!r.ok) throw new Error(`Action ${action.type} by ${actor} rejected: ${r.error}`);
  return r;
}

export function expectReject(state: GameState, actor: PlayerId, action: GameAction): string {
  const r = applyAction(state, actor, action);
  if (r.ok) throw new Error(`Expected ${action.type} by ${actor} to be rejected`);
  return r.error;
}

export function types(events: GameEvent[]): string[] {
  return events.map((e) => e.type);
}

export function totalHousesHotels(s: GameState): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const sp of BOARD) {
    if (!isOwnable(sp)) continue;
    const h = s.properties[sp.index]?.houses ?? 0;
    if (h === 5) hotels++;
    else houses += h;
  }
  return { houses: houses + s.bank.houses, hotels: hotels + s.bank.hotels };
}

export { getPlayersToAct };
