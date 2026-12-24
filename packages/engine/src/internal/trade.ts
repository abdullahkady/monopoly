import type { PlayerId, TradeOffer, TradeOfferSide } from '../types.js';
import { tradeContentError } from './checks.js';
import { emit, getPlayer, type Ctx } from './context.js';
import { transferProperty } from './property.js';

/** Closed trades stay in state as public history (the bot uses it to avoid repeating rejected offers). */
const CLOSED_TRADES_KEPT = 40;

function sanitizeSide(side: TradeOfferSide): TradeOfferSide {
  return { cash: side.cash, jailCards: side.jailCards, properties: [...side.properties] };
}

export function proposeTrade(ctx: Ctx, from: PlayerId, to: PlayerId, give: TradeOfferSide, receive: TradeOfferSide): void {
  const trade: TradeOffer = {
    id: `T${ctx.s.nextEventId}`,
    from,
    to,
    give: sanitizeSide(give),
    receive: sanitizeSide(receive),
    status: 'open',
    proposedTurn: ctx.s.turnNumber,
  };
  ctx.s.trades.push(trade);
  emit(ctx, { type: 'TRADE_PROPOSED', tradeId: trade.id, from, to });
}

function moveSide(ctx: Ctx, side: TradeOfferSide, fromId: PlayerId, toId: PlayerId): void {
  const from = getPlayer(ctx, fromId);
  const to = getPlayer(ctx, toId);
  from.cash -= side.cash;
  to.cash += side.cash;
  to.jailCards.push(...from.jailCards.splice(0, side.jailCards));
  for (const space of side.properties) transferProperty(ctx, space, toId);
}

export function acceptTrade(ctx: Ctx, tradeId: string): void {
  const t = ctx.s.trades.find((x) => x.id === tradeId);
  if (!t) return;
  moveSide(ctx, t.give, t.from, t.to);
  moveSide(ctx, t.receive, t.to, t.from);
  t.status = 'accepted';
  t.closedTurn = ctx.s.turnNumber;
  emit(ctx, { type: 'TRADE_ACCEPTED', tradeId });
}

export function closeTrade(ctx: Ctx, tradeId: string, status: 'rejected' | 'cancelled'): void {
  const t = ctx.s.trades.find((x) => x.id === tradeId);
  if (!t || t.status !== 'open') return;
  t.status = status;
  t.closedTurn = ctx.s.turnNumber;
  emit(ctx, status === 'rejected' ? { type: 'TRADE_REJECTED', tradeId } : { type: 'TRADE_CANCELLED', tradeId });
}

export function cancelTradesInvolving(ctx: Ctx, id: PlayerId): void {
  for (const t of ctx.s.trades) {
    if (t.status === 'open' && (t.from === id || t.to === id)) closeTrade(ctx, t.id, 'cancelled');
  }
}

/** Open trades must stay executable: any that became invalid (assets changed hands, cash spent...) are cancelled. */
export function revalidateTrades(ctx: Ctx): void {
  for (const t of ctx.s.trades) {
    if (t.status !== 'open') continue;
    if (tradeContentError(ctx.s, t.from, t.to, t.give, t.receive)) closeTrade(ctx, t.id, 'cancelled');
  }
  const closed = ctx.s.trades.filter((t) => t.status !== 'open');
  if (closed.length > CLOSED_TRADES_KEPT) {
    const drop = new Set(closed.slice(0, closed.length - CLOSED_TRADES_KEPT));
    ctx.s.trades = ctx.s.trades.filter((t) => !drop.has(t));
  }
}
