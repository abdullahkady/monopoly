import { Rng } from '../rng.js';
import type { GameEvent, GameState, Player, PlayerId, TradeOfferSide } from '../types.js';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type EventInput = DistributiveOmit<GameEvent, 'id' | 'turn'>;

export const LOG_LIMIT = 300;

/** Working copy of the state for one applyAction call. Everything below mutates `ctx.s`, never the input. */
export interface Ctx {
  s: GameState;
  events: GameEvent[];
  rng: Rng;
}

export function createCtx(state: GameState): Ctx {
  return { s: state, events: [], rng: new Rng(state.rngState) };
}

export function emit(ctx: Ctx, ev: EventInput): void {
  const event = { ...ev, id: ctx.s.nextEventId++, turn: ctx.s.turnNumber } as GameEvent;
  ctx.events.push(event);
}

/** Writes rng state, events and version back into the state. */
export function finishCtx(ctx: Ctx, bumpVersion: boolean): GameState {
  const s = ctx.s;
  s.rngState = ctx.rng.state;
  if (bumpVersion) s.version++;
  const log = s.log.concat(ctx.events);
  s.log = log.length > LOG_LIMIT ? log.slice(log.length - LOG_LIMIT) : log;
  return s;
}

export function getPlayer(ctx: Ctx, id: PlayerId): Player {
  const p = ctx.s.players.find((x) => x.id === id);
  if (!p) throw new Error(`Unknown player ${id}`);
  return p;
}

export function current(ctx: Ctx): Player {
  const p = ctx.s.players[ctx.s.currentPlayerIndex];
  if (!p) throw new Error('No current player');
  return p;
}

function cloneSide(side: TradeOfferSide): TradeOfferSide {
  return { cash: side.cash, jailCards: side.jailCards, properties: [...side.properties] };
}

/** Deep copy of everything the engine mutates. Events and rules are immutable and shared. */
export function cloneState(s: GameState): GameState {
  const properties: GameState['properties'] = {};
  for (const key of Object.keys(s.properties)) {
    const i = Number(key);
    const prop = s.properties[i];
    if (prop) properties[i] = { ...prop };
  }
  return {
    ...s,
    players: s.players.map((p) => ({ ...p, jailCards: [...p.jailCards] })),
    properties,
    bank: { ...s.bank },
    decks: {
      chance: { order: [...s.decks.chance.order], held: [...s.decks.chance.held] },
      communityChest: { order: [...s.decks.communityChest.order], held: [...s.decks.communityChest.held] },
    },
    lastRoll: s.lastRoll ? { ...s.lastRoll, dice: [s.lastRoll.dice[0], s.lastRoll.dice[1]] } : null,
    auction: s.auction ? { ...s.auction, activeBidders: [...s.auction.activeBidders] } : null,
    trades: s.trades.map((t) => ({ ...t, give: cloneSide(t.give), receive: cloneSide(t.receive) })),
    debts: s.debts.map((d) => ({ ...d })),
    mortgageDecisions: s.mortgageDecisions.map((d) => ({ ...d })),
    auctionQueue: s.auctionQueue ? [...s.auctionQueue] : [],
    log: s.log,
  };
}
