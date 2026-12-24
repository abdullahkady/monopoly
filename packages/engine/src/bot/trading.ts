/**
 * Bot trade valuation, shared by proposing and answering so bot-to-bot offers are built to be acceptable.
 *
 * A trade's benefit for a party = value received - value given + change in its own colour-group score
 * - RIVAL_WEIGHT * change in the other party's group score. Group score: SET_BONUS of the group's total price for
 * a completed group, PAIR_BONUS for 2 lots of a 3-lot group. A party accepts when benefit >= a small margin.
 */
import { COLOR_GROUPS, OWNABLE_INDICES, ownableAt, streetAt } from '../board.js';
import { isTradeable } from '../internal/checks.js';
import { activePlayers, mortgageInterest, unmortgageCost } from '../selectors.js';
import type { GameAction, GameStateView, LegalActions, Player, PlayerId, SpaceIndex, TradeOffer, TradeOfferSide } from '../types.js';

const SET_BONUS = 0.5;
const PAIR_BONUS = 0.2;
const RIVAL_WEIGHT = 0.6;
const JAIL_CARD_VALUE = 50;
/** Minimum total value offered for a property, as a multiple of its value. */
const MIN_PREMIUM = 1.3;
/** Share of the bot's own gain added to the offer, by number of earlier failed attempts at the same (player, property). */
const RETRY_SURPLUS_SHARE = [0, 0.5, 0.9];
const MAX_ATTEMPTS = RETRY_SURPLUS_SHARE.length;
/** Rounds (turns per active player) to wait before retrying a rejected offer. */
const RETRY_ROUNDS = 4;
const MAX_SWEETENERS = 6;

type Owners = Map<SpaceIndex, PlayerId | null>;
export type Offer = Pick<TradeOffer, 'from' | 'to' | 'give' | 'receive'>;

const GROUP_TOTALS = new Map(
  Object.entries(COLOR_GROUPS).map(([g, lots]) => [g, lots.reduce((sum, i) => sum + (streetAt(i)?.price ?? 0), 0)]),
);

export function ownersOf(state: GameStateView): Owners {
  return new Map(OWNABLE_INDICES.map((i) => [i, state.properties[i]?.owner ?? null]));
}

function groupScore(owners: Owners, player: PlayerId): number {
  let score = 0;
  for (const [group, lots] of Object.entries(COLOR_GROUPS)) {
    const owned = lots.filter((i) => owners.get(i) === player).length;
    const total = GROUP_TOTALS.get(group) ?? 0;
    if (owned === lots.length) score += SET_BONUS * total;
    else if (lots.length === 3 && owned === 2) score += PAIR_BONUS * total;
  }
  return score;
}

/** Value of a property as a trade asset: its price, less the cost of lifting the mortgage if mortgaged. */
function assetValue(state: GameStateView, space: SpaceIndex): number {
  const sp = ownableAt(space);
  const prop = state.properties[space];
  if (!sp || !prop) return 0;
  if (!prop.mortgaged) return sp.price;
  const fee = state.rules.mortgageTransferFee ? mortgageInterest(state, sp.mortgage) : 0;
  return sp.price - unmortgageCost(state, sp.mortgage) - fee;
}

function sideValue(state: GameStateView, side: TradeOfferSide): number {
  return side.cash + side.jailCards * JAIL_CARD_VALUE + side.properties.reduce((sum, i) => sum + assetValue(state, i), 0);
}

/** Net benefit of `offer` for `me` (either party). */
export function tradeBenefit(state: GameStateView, me: PlayerId, offer: Offer): number {
  const owners = ownersOf(state);
  const after = new Map(owners);
  for (const i of offer.give.properties) after.set(i, offer.to);
  for (const i of offer.receive.properties) after.set(i, offer.from);
  const iAmProposer = offer.from === me;
  const got = iAmProposer ? offer.receive : offer.give;
  const gave = iAmProposer ? offer.give : offer.receive;
  const other = iAmProposer ? offer.to : offer.from;
  const own = groupScore(after, me) - groupScore(owners, me);
  const rival = groupScore(after, other) - groupScore(owners, other);
  return sideValue(state, got) - sideValue(state, gave) + own - RIVAL_WEIGHT * rival;
}

function acceptMargin(state: GameStateView, me: PlayerId, offer: Offer): number {
  const gave = offer.from === me ? offer.give : offer.receive;
  return Math.max(20, 0.1 * sideValue(state, gave));
}

export function wouldAccept(state: GameStateView, me: PlayerId, offer: Offer): boolean {
  return tradeBenefit(state, me, offer) >= acceptMargin(state, me, offer);
}

const side = (cash: number, properties: SpaceIndex[]): TradeOfferSide => ({ cash, properties, jailCards: 0 });

/** Earlier closed-without-success offers from `me` to `to` asking for `space` (from the public trade history). */
function failedAttempts(state: GameStateView, me: PlayerId, to: PlayerId, space: SpaceIndex): TradeOffer[] {
  return state.trades.filter(
    (t) =>
      t.from === me && t.to === to && (t.status === 'rejected' || t.status === 'cancelled') && t.receive.properties.includes(space),
  );
}

interface Candidate {
  offer: Offer;
  benefit: number;
}

/**
 * Cheapest offer the owner would accept (at least MIN_PREMIUM x the lot's value), plus `surplusShare` of the bot's
 * own gain on retries. Null when no such offer benefits the bot within its cash reserve.
 */
function bestOfferFor(state: GameStateView, me: Player, owner: PlayerId, target: SpaceIndex, surplusShare: number, reserve: number): Candidate | null {
  const owners = ownersOf(state);
  const targetGroup = streetAt(target)?.group;
  const countIn = (player: PlayerId, space: SpaceIndex) => {
    const g = streetAt(space)?.group;
    return g ? COLOR_GROUPS[g].filter((i) => owners.get(i) === player).length : 0;
  };
  // Properties the bot doesn't need (lone lots outside the target group), preferring ones that help the owner.
  const sweeteners = OWNABLE_INDICES.filter(
    (i) => streetAt(i) && streetAt(i)?.group !== targetGroup && countIn(me.id, i) === 1 && isTradeable(state, me.id, i),
  )
    .sort((a, b) => countIn(owner, b) - countIn(owner, a) || a - b)
    .slice(0, MAX_SWEETENERS);

  const targetValue = assetValue(state, target);
  let best: Candidate | null = null;
  for (const sweetener of [null, ...sweeteners]) {
    const props = sweetener === null ? [] : [sweetener];
    const base: Offer = { from: me.id, to: owner, give: side(0, props), receive: side(0, [target]) };
    const needed = acceptMargin(state, owner, base) - tradeBenefit(state, owner, base);
    const floor = MIN_PREMIUM * targetValue - sideValue(state, base.give);
    const minCash = Math.ceil(Math.max(0, needed, floor) / 10) * 10;
    const surplus = tradeBenefit(state, me.id, { ...base, give: side(minCash, props) });
    if (surplus <= 0) continue;
    const cash = Math.min(minCash + Math.floor((surplus * surplusShare) / 10) * 10, me.cash - reserve);
    if (cash < minCash) continue;
    const offer: Offer = { ...base, give: side(cash, props) };
    const benefit = surplus - (cash - minCash);
    if (!best || benefit > best.benefit) best = { offer, benefit };
  }
  return best;
}

/**
 * A trade proposal for the bot's own turn: buy a lot that completes (or brings within one of completing) one of
 * its colour groups, paying a premium in cash and/or a lot it doesn't need. Null when nothing sensible exists.
 */
export function proposeTradeAction(state: GameStateView, me: Player, la: LegalActions, reserve: number): GameAction | null {
  if (!la.canProposeTrade || !la.isCurrentPlayer) return null;
  if (state.phase !== 'pre-roll' && state.phase !== 'post-roll') return null;
  if (state.trades.some((t) => t.from === me.id && (t.status === 'open' || t.proposedTurn === state.turnNumber))) return null;

  const owners = ownersOf(state);
  const retryTurns = RETRY_ROUNDS * activePlayers(state).length;
  let best: Candidate | null = null;
  for (const lots of Object.values(COLOR_GROUPS)) {
    const mine = lots.filter((i) => owners.get(i) === me.id).length;
    if (mine === 0 || mine === lots.length) continue;
    for (const target of lots) {
      const owner = owners.get(target);
      if (!owner || owner === me.id || !isTradeable(state, owner, target)) continue;
      const attempts = failedAttempts(state, me.id, owner, target);
      if (attempts.length >= MAX_ATTEMPTS) continue;
      const lastTry = Math.max(-Infinity, ...attempts.map((t) => t.closedTurn ?? t.proposedTurn ?? state.turnNumber));
      if (state.turnNumber - lastTry < retryTurns) continue;
      const share = RETRY_SURPLUS_SHARE[attempts.length] ?? 1;
      const candidate = bestOfferFor(state, me, owner, target, share, reserve);
      if (candidate && (!best || candidate.benefit > best.benefit)) best = candidate;
    }
  }
  if (!best) return null;
  return { type: 'PROPOSE_TRADE', to: best.offer.to, give: best.offer.give, receive: best.offer.receive };
}

/** The bot's own open proposal from an earlier turn, which it withdraws so it can try something else. */
export function staleProposal(state: GameStateView, me: PlayerId): TradeOffer | undefined {
  return state.trades.find((t) => t.from === me && t.status === 'open' && (t.proposedTurn ?? -1) < state.turnNumber);
}
