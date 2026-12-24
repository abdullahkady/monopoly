import { OWNABLE_INDICES, streetAt } from '../board.js';
import { buildingRefund } from '../selectors.js';
import type { PlayerId } from '../types.js';
import { removeBidder } from './auction.js';
import { emit, getPlayer, type Ctx } from './context.js';
import { advanceTurn, checkLastPlayerStanding } from './flow.js';
import { returnJailCard } from './movement.js';
import { transferProperty } from './property.js';
import { cancelTradesInvolving } from './trade.js';

/**
 * Bankruptcy (DECLARE_BANKRUPTCY, or RESIGN which always goes to the bank).
 * To a player: buildings are sold to the bank at the resale ratio, then all cash, properties (mortgaged ones
 * create decisions for the creditor) and jail cards pass to the creditor.
 * To the bank: buildings return to the bank, cash is lost, jail cards go back under their decks, and properties
 * are queued for auction unmortgaged (or simply returned, per rules.bankruptcyToBank).
 */
export function goBankrupt(ctx: Ctx, id: PlayerId, creditorId: PlayerId | null, reason: 'bankruptcy' | 'resignation'): void {
  const s = ctx.s;
  const p = getPlayer(ctx, id);
  const creditor = creditorId !== null ? s.players.find((x) => x.id === creditorId && !x.bankrupt) : undefined;
  const wasCurrent = s.players[s.currentPlayerIndex]?.id === id;

  cancelTradesInvolving(ctx, id);
  removeBidder(ctx, id, false);
  s.debts = s.debts.filter((d) => d.debtor !== id && d.creditor !== id);
  s.mortgageDecisions = s.mortgageDecisions.filter((d) => d.player !== id);

  const owned = OWNABLE_INDICES.filter((i) => s.properties[i]?.owner === id);
  for (const i of owned) {
    const prop = s.properties[i];
    const sp = streetAt(i);
    if (!prop || !sp || prop.houses === 0) continue;
    if (s.rules.limitedBuildings) {
      if (prop.houses === 5) s.bank.hotels++;
      else s.bank.houses += prop.houses;
    }
    if (creditor) {
      p.cash += prop.houses * buildingRefund(s, sp.houseCost);
      prop.houses = 0;
      emit(ctx, { type: 'HOUSE_SOLD', player: id, space: i, houses: 0 });
    } else {
      prop.houses = 0;
    }
  }

  if (p.cash > 0) {
    if (creditor) creditor.cash += p.cash;
    emit(ctx, { type: 'MONEY_TRANSFER', from: id, to: creditor?.id ?? null, amount: p.cash, reason: 'Bankruptcy' });
  }
  p.cash = 0;

  if (creditor) {
    for (const i of owned) transferProperty(ctx, i, creditor.id);
    creditor.jailCards.push(...p.jailCards);
  } else {
    for (const cardId of p.jailCards) returnJailCard(ctx, cardId);
    for (const i of owned) {
      const prop = s.properties[i];
      if (!prop) continue;
      prop.owner = null;
      prop.mortgaged = false;
    }
    if (s.rules.bankruptcyToBank === 'auction') s.auctionQueue = [...(s.auctionQueue ?? []), ...owned];
  }
  p.jailCards = [];
  p.bankrupt = true;
  p.inJail = false;
  p.jailTurns = 0;
  emit(ctx, { type: 'BANKRUPT', player: id, creditor: creditor?.id ?? null });

  if (checkLastPlayerStanding(ctx, reason)) return;
  if (wasCurrent) advanceTurn(ctx);
}
