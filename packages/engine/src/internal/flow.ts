import { netWorth } from '../selectors.js';
import type { GameState, PlayerId } from '../types.js';
import { startAuction } from './auction.js';
import { emit, type Ctx } from './context.js';

/**
 * Derives `phase` after every action: game over > debts > running auction > queued bankruptcy auctions >
 * the current player's turn step (resumePhase).
 */
export function settle(ctx: Ctx): void {
  const s = ctx.s;
  if (s.phase === 'game-over') return;
  for (;;) {
    if (s.debts.length > 0) {
      s.phase = 'awaiting-debt';
      return;
    }
    if (s.auction) {
      s.phase = 'auction';
      return;
    }
    const next = s.auctionQueue?.shift();
    if (next === undefined) break;
    startAuction(ctx, next, 'bankruptcy');
  }
  s.phase = s.resumePhase ?? 'post-roll';
}

export function advanceTurn(ctx: Ctx): void {
  const s = ctx.s;
  const n = s.players.length;
  for (let k = 1; k <= n; k++) {
    const idx = (s.currentPlayerIndex + k) % n;
    if (!s.players[idx]?.bankrupt) {
      s.currentPlayerIndex = idx;
      break;
    }
  }
  s.doublesCount = 0;
  s.extraRollPending = false;
  s.resumePhase = 'pre-roll';
  s.turnNumber++;
  const next = s.players[s.currentPlayerIndex];
  if (next) emit(ctx, { type: 'TURN_STARTED', player: next.id });
}

export function endGame(ctx: Ctx, winner: PlayerId | null, reason: NonNullable<GameState['endReason']>): void {
  const s = ctx.s;
  s.phase = 'game-over';
  s.winner = winner;
  s.endReason = reason;
  s.auction = null;
  s.auctionQueue = [];
  s.debts = [];
  s.mortgageDecisions = [];
  s.extraRollPending = false;
  for (const t of s.trades) {
    if (t.status !== 'open') continue;
    t.status = 'cancelled';
    t.closedTurn = s.turnNumber;
    emit(ctx, { type: 'TRADE_CANCELLED', tradeId: t.id });
  }
  emit(ctx, { type: 'GAME_OVER', winner, reason });
}

/** Ends the game when at most one solvent player remains. Returns true if it ended. */
export function checkLastPlayerStanding(ctx: Ctx, reason: 'bankruptcy' | 'resignation'): boolean {
  const alive = ctx.s.players.filter((p) => !p.bankrupt);
  if (alive.length > 1) return false;
  endGame(ctx, alive[0]?.id ?? null, reason);
  return true;
}

/** Highest net worth wins; ties go to the earliest player in turn order. */
export function endByTimeLimit(ctx: Ctx): void {
  let best: PlayerId | null = null;
  let bestWorth = -Infinity;
  for (const p of ctx.s.players) {
    if (p.bankrupt) continue;
    const worth = netWorth(ctx.s, p.id);
    if (worth > bestWorth) {
      best = p.id;
      bestWorth = worth;
    }
  }
  endGame(ctx, best, 'time-limit');
}
