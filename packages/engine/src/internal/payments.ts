import type { PlayerId } from '../types.js';
import { emit, getPlayer, type Ctx, type EventInput } from './context.js';

/**
 * Who receives a payment. 'fee' is a payment to the bank that goes into the Free Parking pot when
 * rules.freeParking = 'pot' (taxes, card fees and repairs, jail fines).
 */
export type Payee = { kind: 'player'; id: PlayerId } | { kind: 'bank' } | { kind: 'fee' };

export const BANK: Payee = { kind: 'bank' };
export const FEE: Payee = { kind: 'fee' };
export const toPlayer = (id: PlayerId): Payee => ({ kind: 'player', id });

function goesToPot(ctx: Ctx, to: Payee): boolean {
  return to.kind === 'fee' && ctx.s.rules.freeParking === 'pot';
}

function credit(ctx: Ctx, to: Payee, amount: number): void {
  if (to.kind === 'player') getPlayer(ctx, to.id).cash += amount;
  else if (goesToPot(ctx, to)) ctx.s.freeParkingPot += amount;
}

/**
 * Charges `amount` to `from`. If they have the cash it is transferred and `event` (default MONEY_TRANSFER)
 * is emitted; otherwise the whole amount becomes a debt they must settle with PAY_DEBT or bankruptcy.
 * Returns true when paid immediately.
 */
export function pay(ctx: Ctx, from: PlayerId, to: Payee, amount: number, reason: string, event?: EventInput): boolean {
  if (amount <= 0) return true;
  const payer = getPlayer(ctx, from);
  const creditor = to.kind === 'player' ? to.id : null;
  if (payer.cash >= amount) {
    payer.cash -= amount;
    credit(ctx, to, amount);
    emit(ctx, event ?? { type: 'MONEY_TRANSFER', from, to: creditor, amount, reason });
    return true;
  }
  ctx.s.debts.push({ debtor: from, creditor, amount, reason, ...(goesToPot(ctx, to) ? { toFreeParking: true } : {}) });
  emit(ctx, { type: 'DEBT_INCURRED', debtor: from, creditor, amount, reason });
  return false;
}

export function receiveFromBank(ctx: Ctx, to: PlayerId, amount: number, reason: string): void {
  if (amount <= 0) return;
  getPlayer(ctx, to).cash += amount;
  emit(ctx, { type: 'MONEY_TRANSFER', from: null, to, amount, reason });
}

/** Pays debts[0] in full (the caller has checked the debtor's cash). */
export function payActiveDebt(ctx: Ctx): void {
  const debt = ctx.s.debts.shift();
  if (!debt) return;
  getPlayer(ctx, debt.debtor).cash -= debt.amount;
  if (debt.creditor !== null) {
    getPlayer(ctx, debt.creditor).cash += debt.amount;
  } else if (debt.toFreeParking && ctx.s.rules.freeParking === 'pot') {
    ctx.s.freeParkingPot += debt.amount;
  }
  emit(ctx, { type: 'DEBT_PAID', debtor: debt.debtor, creditor: debt.creditor, amount: debt.amount });
}
