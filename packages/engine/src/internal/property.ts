import { ownableAt, streetAt } from '../board.js';
import { mortgageInterest, unmortgageCost } from '../selectors.js';
import type { PlayerId, SpaceIndex } from '../types.js';
import { sellOutcome } from './checks.js';
import { emit, getPlayer, type Ctx } from './context.js';
import { BANK, pay } from './payments.js';

export function buildHouse(ctx: Ctx, id: PlayerId, space: SpaceIndex): void {
  const sp = streetAt(space);
  const prop = ctx.s.properties[space];
  if (!sp || !prop) return;
  getPlayer(ctx, id).cash -= sp.houseCost;
  prop.houses++;
  if (ctx.s.rules.limitedBuildings) {
    if (prop.houses === 5) {
      ctx.s.bank.hotels--;
      ctx.s.bank.houses += 4;
    } else {
      ctx.s.bank.houses--;
    }
  }
  emit(ctx, { type: 'HOUSE_BUILT', player: id, space, houses: prop.houses });
}

/** Sells one building step. A hotel normally becomes 4 houses; see sellOutcome for the housing shortage case. */
export function sellHouse(ctx: Ctx, id: PlayerId, space: SpaceIndex): void {
  const prop = ctx.s.properties[space];
  if (!prop) return;
  const { housesAfter, refund } = sellOutcome(ctx.s, space);
  if (ctx.s.rules.limitedBuildings) {
    if (prop.houses === 5) {
      ctx.s.bank.hotels++;
      ctx.s.bank.houses -= housesAfter;
    } else {
      ctx.s.bank.houses += prop.houses - housesAfter;
    }
  }
  prop.houses = housesAfter;
  getPlayer(ctx, id).cash += refund;
  emit(ctx, { type: 'HOUSE_SOLD', player: id, space, houses: housesAfter });
}

export function mortgage(ctx: Ctx, id: PlayerId, space: SpaceIndex): void {
  const sp = ownableAt(space);
  const prop = ctx.s.properties[space];
  if (!sp || !prop) return;
  prop.mortgaged = true;
  getPlayer(ctx, id).cash += sp.mortgage;
  emit(ctx, { type: 'MORTGAGED', player: id, space, amount: sp.mortgage });
}

export function unmortgage(ctx: Ctx, id: PlayerId, space: SpaceIndex): void {
  const sp = ownableAt(space);
  const prop = ctx.s.properties[space];
  if (!sp || !prop) return;
  const cost = unmortgageCost(ctx.s, sp.mortgage);
  getPlayer(ctx, id).cash -= cost;
  prop.mortgaged = false;
  emit(ctx, { type: 'UNMORTGAGED', player: id, space, amount: cost });
}

/** Changes ownership; a mortgaged property received by a player creates a MortgagedTransferDecision. */
export function transferProperty(ctx: Ctx, space: SpaceIndex, to: PlayerId): void {
  const prop = ctx.s.properties[space];
  if (!prop) return;
  prop.owner = to;
  ctx.s.mortgageDecisions = ctx.s.mortgageDecisions.filter((d) => d.space !== space);
  if (prop.mortgaged) ctx.s.mortgageDecisions.push({ player: to, space });
}

/**
 * RESOLVE_MORTGAGED_PROPERTY. Unmortgaging costs mortgage + interest; keeping it costs the interest only
 * (when rules.mortgageTransferFee). Either amount becomes a debt if the player is short of cash.
 */
export function resolveMortgaged(ctx: Ctx, id: PlayerId, space: SpaceIndex, lift: boolean): void {
  const sp = ownableAt(space);
  const prop = ctx.s.properties[space];
  ctx.s.mortgageDecisions = ctx.s.mortgageDecisions.filter((d) => !(d.player === id && d.space === space));
  if (!sp || !prop) return;
  if (lift) {
    const cost = unmortgageCost(ctx.s, sp.mortgage);
    prop.mortgaged = false;
    const paid = pay(ctx, id, BANK, cost, `Lift mortgage on ${sp.name}`, {
      type: 'UNMORTGAGED',
      player: id,
      space,
      amount: cost,
    });
    if (!paid) emit(ctx, { type: 'UNMORTGAGED', player: id, space, amount: 0 });
  } else if (ctx.s.rules.mortgageTransferFee) {
    pay(ctx, id, BANK, mortgageInterest(ctx.s, sp.mortgage), `Mortgage interest on ${sp.name}`);
  }
}
