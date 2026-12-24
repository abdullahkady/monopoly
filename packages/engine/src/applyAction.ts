import { ownableAt } from './board.js';
import { placeBid, removeBidder, startAuction } from './internal/auction.js';
import { goBankrupt } from './internal/bankruptcy.js';
import {
  checkAcceptTrade,
  checkAuctionTurn,
  checkBid,
  checkBuild,
  checkBuy,
  checkCancelTrade,
  checkDecline,
  checkDeclareBankruptcy,
  checkEndTurn,
  checkIncomeTaxChoice,
  checkMortgage,
  checkPayDebt,
  checkPayJailFine,
  checkProposeTrade,
  checkResign,
  checkRespondTrade,
  checkResolveMortgaged,
  checkRoll,
  checkSell,
  checkUnmortgage,
  checkUseJailCard,
} from './internal/checks.js';
import { cloneState, createCtx, emit, finishCtx, getPlayer, type Ctx } from './internal/context.js';
import { advanceTurn, endByTimeLimit, settle } from './internal/flow.js';
import { payJailFine, payTax, rollForTurn, useJailCard } from './internal/movement.js';
import { BANK, pay, payActiveDebt } from './internal/payments.js';
import { buildHouse, mortgage, resolveMortgaged, sellHouse, unmortgage } from './internal/property.js';
import { acceptTrade, closeTrade, proposeTrade, revalidateTrades } from './internal/trade.js';
import { netWorth } from './selectors.js';
import type { Actor, ApplyResult, GameAction, GameState, PlayerId, SystemAction } from './types.js';

const fail = (error: string): ApplyResult => ({ ok: false, error });

type RawAction = { type?: unknown } & Record<string, unknown>;

function validate(s: GameState, id: PlayerId, a: RawAction): string | null {
  switch (a.type) {
    case 'ROLL_DICE':
      return checkRoll(s, id);
    case 'BUY_PROPERTY':
      return checkBuy(s, id);
    case 'DECLINE_PROPERTY':
      return checkDecline(s, id);
    case 'CHOOSE_INCOME_TAX':
      return checkIncomeTaxChoice(s, id, a.option);
    case 'PAY_JAIL_FINE':
      return checkPayJailFine(s, id);
    case 'USE_JAIL_CARD':
      return checkUseJailCard(s, id);
    case 'AUCTION_BID':
      return checkBid(s, id, a.amount);
    case 'AUCTION_PASS':
      return checkAuctionTurn(s, id);
    case 'BUILD_HOUSE':
      return checkBuild(s, id, a.space);
    case 'SELL_HOUSE':
      return checkSell(s, id, a.space);
    case 'MORTGAGE':
      return checkMortgage(s, id, a.space);
    case 'UNMORTGAGE':
      return checkUnmortgage(s, id, a.space);
    case 'PROPOSE_TRADE':
      return checkProposeTrade(s, id, a.to, a.give, a.receive);
    case 'ACCEPT_TRADE':
      return checkAcceptTrade(s, id, a.tradeId);
    case 'REJECT_TRADE':
      return checkRespondTrade(s, id, a.tradeId);
    case 'CANCEL_TRADE':
      return checkCancelTrade(s, id, a.tradeId);
    case 'RESOLVE_MORTGAGED_PROPERTY':
      return checkResolveMortgaged(s, id, a.space, a.unmortgage);
    case 'PAY_DEBT':
      return checkPayDebt(s, id);
    case 'DECLARE_BANKRUPTCY':
      return checkDeclareBankruptcy(s, id);
    case 'END_TURN':
      return checkEndTurn(s, id);
    case 'RESIGN':
      return checkResign(s, id);
    case 'END_GAME_TIME_LIMIT':
      return 'Only the server can end the game on time.';
    default:
      return 'Unknown action.';
  }
}

function perform(ctx: Ctx, id: PlayerId, a: GameAction): void {
  const s = ctx.s;
  switch (a.type) {
    case 'ROLL_DICE':
      rollForTurn(ctx, id);
      return;
    case 'BUY_PROPERTY': {
      const p = getPlayer(ctx, id);
      const sp = ownableAt(p.position);
      const prop = sp ? s.properties[sp.index] : undefined;
      if (!sp || !prop) return;
      pay(ctx, id, BANK, sp.price, `Bought ${sp.name}`, { type: 'PROPERTY_BOUGHT', player: id, space: sp.index, price: sp.price });
      prop.owner = id;
      s.resumePhase = 'post-roll';
      return;
    }
    case 'DECLINE_PROPERTY': {
      const space = getPlayer(ctx, id).position;
      emit(ctx, { type: 'PROPERTY_DECLINED', player: id, space });
      s.resumePhase = 'post-roll';
      if (s.rules.auctionsEnabled) startAuction(ctx, space, 'declined');
      return;
    }
    case 'CHOOSE_INCOME_TAX': {
      const amount =
        a.option === 'percent'
          ? Math.floor((netWorth(s, id) * s.rules.incomeTaxPercent) / 100)
          : s.rules.incomeTaxAmount;
      s.resumePhase = 'post-roll';
      payTax(ctx, id, getPlayer(ctx, id).position, amount, 'Income Tax');
      return;
    }
    case 'PAY_JAIL_FINE':
      payJailFine(ctx, id);
      return;
    case 'USE_JAIL_CARD':
      useJailCard(ctx, id);
      return;
    case 'AUCTION_BID':
      placeBid(ctx, id, a.amount);
      return;
    case 'AUCTION_PASS':
      removeBidder(ctx, id, true);
      return;
    case 'BUILD_HOUSE':
      buildHouse(ctx, id, a.space);
      return;
    case 'SELL_HOUSE':
      sellHouse(ctx, id, a.space);
      return;
    case 'MORTGAGE':
      mortgage(ctx, id, a.space);
      return;
    case 'UNMORTGAGE':
      unmortgage(ctx, id, a.space);
      return;
    case 'PROPOSE_TRADE':
      proposeTrade(ctx, id, a.to, a.give, a.receive);
      return;
    case 'ACCEPT_TRADE':
      acceptTrade(ctx, a.tradeId);
      return;
    case 'REJECT_TRADE':
      closeTrade(ctx, a.tradeId, 'rejected');
      return;
    case 'CANCEL_TRADE':
      closeTrade(ctx, a.tradeId, 'cancelled');
      return;
    case 'RESOLVE_MORTGAGED_PROPERTY':
      resolveMortgaged(ctx, id, a.space, a.unmortgage);
      return;
    case 'PAY_DEBT':
      payActiveDebt(ctx);
      return;
    case 'DECLARE_BANKRUPTCY':
      goBankrupt(ctx, id, s.debts[0]?.creditor ?? null, 'bankruptcy');
      return;
    case 'END_TURN':
      advanceTurn(ctx);
      return;
    case 'RESIGN':
      goBankrupt(ctx, id, null, 'resignation');
      return;
  }
}

function run(state: GameState, fn: (ctx: Ctx) => void): ApplyResult {
  const ctx = createCtx(cloneState(state));
  fn(ctx);
  revalidateTrades(ctx);
  settle(ctx);
  return { ok: true, state: finishCtx(ctx, true), events: ctx.events };
}

/**
 * Validates and applies one action. Never throws and never mutates `state`; illegal input returns
 * { ok: false, error } with a human-readable message.
 */
export function applyAction(state: GameState, actor: Actor, action: GameAction | SystemAction): ApplyResult {
  try {
    if (!action || typeof action !== 'object') return fail('Invalid action.');
    const raw = action as RawAction;
    if (actor === 'system') {
      if (raw.type !== 'END_GAME_TIME_LIMIT') return fail('The system can only end the game on time.');
      if (state.phase === 'game-over') return fail('The game is over.');
      return run(state, endByTimeLimit);
    }
    if (typeof actor !== 'string') return fail('Unknown player.');
    const err = validate(state, actor, raw);
    if (err) return fail(err);
    return run(state, (ctx) => perform(ctx, actor, action as GameAction));
  } catch (e) {
    return fail(`Internal engine error: ${e instanceof Error ? e.message : 'unknown'}`);
  }
}
