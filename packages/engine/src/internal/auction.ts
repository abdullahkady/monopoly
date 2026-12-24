import { getSpace, isOwnable } from '../board.js';
import { canOwnYet } from '../selectors.js';
import type { AuctionState, PlayerId, SpaceIndex } from '../types.js';
import { emit, getPlayer, type Ctx } from './context.js';
import { BANK, pay } from './payments.js';

/** Eligible bidders in turn order, starting with the current player (the one who declined). */
function eligibleBidders(ctx: Ctx): PlayerId[] {
  const { players, currentPlayerIndex } = ctx.s;
  const out: PlayerId[] = [];
  for (let k = 0; k < players.length; k++) {
    const p = players[(currentPlayerIndex + k) % players.length];
    if (p && !p.bankrupt && canOwnYet(ctx.s, p)) out.push(p.id);
  }
  return out;
}

/** Starts an auction; if nobody is eligible to bid the property silently stays with the bank. */
export function startAuction(ctx: Ctx, space: SpaceIndex, reason: AuctionState['reason']): void {
  const bidders = eligibleBidders(ctx);
  const first = bidders[0];
  if (first === undefined) return;
  ctx.s.auction = { space, highestBid: 0, highestBidder: null, activeBidders: bidders, currentBidder: first, reason };
  emit(ctx, { type: 'AUCTION_STARTED', space });
  settleAuction(ctx);
}

function auction(ctx: Ctx): AuctionState {
  const a = ctx.s.auction;
  if (!a) throw new Error('No auction running');
  return a;
}

function bidderAfter(a: AuctionState, id: PlayerId): PlayerId {
  const idx = a.activeBidders.indexOf(id);
  return a.activeBidders[(idx + 1) % a.activeBidders.length] ?? id;
}

export function placeBid(ctx: Ctx, id: PlayerId, amount: number): void {
  const a = auction(ctx);
  a.highestBid = amount;
  a.highestBidder = id;
  emit(ctx, { type: 'AUCTION_BID', player: id, amount });
  a.currentBidder = bidderAfter(a, id);
  settleAuction(ctx);
}

/** Removes a bidder (by passing, or because they went bankrupt). */
export function removeBidder(ctx: Ctx, id: PlayerId, passed: boolean): void {
  const a = ctx.s.auction;
  if (!a || !a.activeBidders.includes(id)) return;
  dropBidder(ctx, a, id, passed ? 'passed' : 'silent');
  settleAuction(ctx);
}

function dropBidder(ctx: Ctx, a: AuctionState, id: PlayerId, how: 'passed' | 'cant-afford' | 'silent'): void {
  const idx = a.activeBidders.indexOf(id);
  a.activeBidders.splice(idx, 1);
  if (how === 'passed') emit(ctx, { type: 'AUCTION_PASSED', player: id });
  if (how === 'cant-afford') emit(ctx, { type: 'AUCTION_PASSED', player: id, cantAfford: true });
  if (a.highestBidder === id) {
    a.highestBid = 0;
    a.highestBidder = null;
  }
  if (a.currentBidder === id && a.activeBidders.length > 0) {
    a.currentBidder = a.activeBidders[idx % a.activeBidders.length] as PlayerId;
  }
}

/**
 * Ends the auction once nobody can beat the high bid. Bidders whose cash can't cover the minimum bid drop out
 * automatically: management is blocked during auctions, so they have no way to raise more.
 */
function settleAuction(ctx: Ctx): void {
  for (let a = ctx.s.auction; a; a = ctx.s.auction) {
    const remaining = a.activeBidders;
    if (remaining.length === 0 || (remaining.length === 1 && a.highestBidder === remaining[0])) {
      finish(ctx, a.highestBidder);
      return;
    }
    if (a.currentBidder === a.highestBidder || getPlayer(ctx, a.currentBidder).cash > a.highestBid) return;
    dropBidder(ctx, a, a.currentBidder, 'cant-afford');
  }
}

function finish(ctx: Ctx, winner: PlayerId | null): void {
  const a = auction(ctx);
  ctx.s.auction = null;
  const prop = ctx.s.properties[a.space];
  if (winner === null || !prop) {
    emit(ctx, { type: 'AUCTION_NO_SALE', space: a.space });
    return;
  }
  const space = getSpace(a.space);
  const name = isOwnable(space) ? space.name : 'property';
  pay(ctx, winner, BANK, a.highestBid, `Auction: ${name}`, {
    type: 'AUCTION_WON',
    player: winner,
    space: a.space,
    amount: a.highestBid,
  });
  prop.owner = getPlayer(ctx, winner).id;
  prop.mortgaged = false;
  prop.houses = 0;
}
