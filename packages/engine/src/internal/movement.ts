import { BOARD, BOARD_SIZE, JAIL_POSITION, RAILROADS, UTILITIES, isOwnable } from '../board.js';
import { getCard } from '../cards.js';
import { calculateRent, canOwnYet, countBuildings } from '../selectors.js';
import type { Card, DeckId, DiceRoll, OwnableSpace, Player, PlayerId, SpaceIndex } from '../types.js';
import { startAuction } from './auction.js';
import { emit, getPlayer, type Ctx } from './context.js';
import { FEE, pay, receiveFromBank, toPlayer } from './payments.js';

type RentModifier = 'railroad-double' | 'utility-ten' | null;

export function throwDice(ctx: Ctx): DiceRoll {
  const a = ctx.rng.int(1, 6);
  const b = ctx.rng.int(1, 6);
  return { dice: [a, b], total: a + b, isDouble: a === b };
}

function paySalary(ctx: Ctx, p: Player, landedExactly: boolean): void {
  p.passedGoOnce = true;
  const { goSalary, doubleSalaryOnExactGo } = ctx.s.rules;
  const amount = landedExactly && doubleSalaryOnExactGo ? goSalary * 2 : goSalary;
  if (amount <= 0) return;
  p.cash += amount;
  emit(ctx, { type: 'SALARY', player: p.id, amount });
}

/** Walks forward by a dice total, collecting salary when passing or landing on GO, then resolves the space. */
export function moveBy(ctx: Ctx, id: PlayerId, steps: number): void {
  const p = getPlayer(ctx, id);
  const from = p.position;
  const to = (from + steps) % BOARD_SIZE;
  const passedGo = from + steps >= BOARD_SIZE;
  p.position = to;
  emit(ctx, { type: 'MOVED', player: id, from, to, passedGo, mode: 'walk' });
  if (passedGo) paySalary(ctx, p, to === 0);
  resolveSpace(ctx, id, null);
}

/** Card advance: moves forward to `target`, paying salary if GO is passed. */
function advanceTo(ctx: Ctx, id: PlayerId, target: SpaceIndex, collectGo: boolean, modifier: RentModifier): void {
  const p = getPlayer(ctx, id);
  const from = p.position;
  const passedGo = target < from;
  p.position = target;
  emit(ctx, { type: 'MOVED', player: id, from, to: target, passedGo, mode: 'teleport' });
  if (passedGo && collectGo) paySalary(ctx, p, target === 0);
  resolveSpace(ctx, id, modifier);
}

function moveBack(ctx: Ctx, id: PlayerId, spaces: number): void {
  const p = getPlayer(ctx, id);
  const from = p.position;
  const to = (from - spaces + BOARD_SIZE) % BOARD_SIZE;
  p.position = to;
  emit(ctx, { type: 'MOVED', player: id, from, to, passedGo: false, mode: 'back' });
  resolveSpace(ctx, id, null);
}

/** Going to jail never pays salary, cancels any extra roll and ends the turn's movement. */
export function sendToJail(ctx: Ctx, id: PlayerId, reason: 'space' | 'card' | 'doubles'): void {
  const p = getPlayer(ctx, id);
  if (p.position !== JAIL_POSITION) {
    emit(ctx, { type: 'MOVED', player: id, from: p.position, to: JAIL_POSITION, passedGo: false, mode: 'teleport' });
  }
  p.position = JAIL_POSITION;
  p.inJail = true;
  p.jailTurns = 0;
  emit(ctx, { type: 'SENT_TO_JAIL', player: id, reason });
  ctx.s.extraRollPending = false;
  ctx.s.resumePhase = 'post-roll';
}

export function resolveSpace(ctx: Ctx, id: PlayerId, modifier: RentModifier): void {
  const p = getPlayer(ctx, id);
  const space = BOARD[p.position];
  if (!space) return;
  if (isOwnable(space)) {
    landOnOwnable(ctx, p, space, modifier);
    return;
  }
  const { rules } = ctx.s;
  switch (space.kind) {
    case 'chance':
      drawCard(ctx, p, 'chance');
      return;
    case 'communityChest':
      drawCard(ctx, p, 'communityChest');
      return;
    case 'incomeTax':
      if (rules.incomeTaxMode === 'choice') ctx.s.resumePhase = 'awaiting-tax-choice';
      else payTax(ctx, id, space.index, rules.incomeTaxAmount, 'Income Tax');
      return;
    case 'luxuryTax':
      payTax(ctx, id, space.index, rules.luxuryTaxAmount, 'Luxury Tax');
      return;
    case 'freeParking':
      if (rules.freeParking === 'pot') {
        const amount = ctx.s.freeParkingPot;
        if (amount > 0) {
          p.cash += amount;
          emit(ctx, { type: 'FREE_PARKING_COLLECTED', player: id, amount });
        }
        ctx.s.freeParkingPot = rules.freeParkingSeed;
      }
      return;
    case 'goToJail':
      sendToJail(ctx, id, 'space');
      return;
    default:
      return;
  }
}

export function payTax(ctx: Ctx, id: PlayerId, space: SpaceIndex, amount: number, reason: string): void {
  pay(ctx, id, FEE, amount, reason, { type: 'TAX_PAID', player: id, space, amount });
}

function landOnOwnable(ctx: Ctx, p: Player, space: OwnableSpace, modifier: RentModifier): void {
  const s = ctx.s;
  const prop = s.properties[space.index];
  if (!prop) return;
  if (prop.owner === null) {
    if (canOwnYet(s, p)) s.resumePhase = 'awaiting-buy';
    else if (s.rules.auctionsEnabled) startAuction(ctx, space.index, 'declined');
    return;
  }
  if (prop.owner === p.id) return;

  let rent: number;
  if (modifier === 'utility-ten' && space.kind === 'utility') {
    if (calculateRent(s, space.index, 1) === 0) return;
    const roll = throwDice(ctx);
    emit(ctx, { type: 'DICE_ROLLED', player: p.id, dice: roll.dice, isDouble: roll.isDouble });
    rent = 10 * roll.total;
  } else {
    rent = calculateRent(s, space.index, s.lastRoll?.total ?? 0);
    if (modifier === 'railroad-double' && space.kind === 'railroad') rent *= 2;
  }
  if (rent <= 0) return;
  const owner = prop.owner;
  pay(ctx, p.id, toPlayer(owner), rent, `Rent for ${space.name}`, {
    type: 'RENT_PAID',
    from: p.id,
    to: owner,
    space: space.index,
    amount: rent,
  });
}

function nearest(from: SpaceIndex, targets: readonly SpaceIndex[]): SpaceIndex {
  return targets.find((t) => t > from) ?? (targets[0] as SpaceIndex);
}

function drawCard(ctx: Ctx, p: Player, deckId: DeckId): void {
  const deck = ctx.s.decks[deckId];
  const cardId = deck.order.shift();
  if (cardId === undefined) return;
  const card = getCard(cardId);
  if (card.effect.kind === 'getOutOfJailFree') {
    deck.held.push(cardId);
    p.jailCards.push(cardId);
  } else {
    deck.order.push(cardId);
  }
  emit(ctx, { type: 'CARD_DRAWN', player: p.id, deck: deckId, cardId, text: card.text });
  applyCard(ctx, p, card);
}

function applyCard(ctx: Ctx, p: Player, card: Card): void {
  const effect = card.effect;
  const others = ctx.s.players.filter((o) => !o.bankrupt && o.id !== p.id);
  switch (effect.kind) {
    case 'advanceTo':
      advanceTo(ctx, p.id, effect.space, effect.collectGo, null);
      return;
    case 'advanceToNearest': {
      const target = nearest(p.position, effect.target === 'railroad' ? RAILROADS : UTILITIES);
      advanceTo(ctx, p.id, target, true, effect.target === 'railroad' ? 'railroad-double' : 'utility-ten');
      return;
    }
    case 'moveBack':
      moveBack(ctx, p.id, effect.spaces);
      return;
    case 'collect':
      receiveFromBank(ctx, p.id, effect.amount, card.text);
      return;
    case 'pay':
      pay(ctx, p.id, FEE, effect.amount, card.text);
      return;
    case 'collectFromEach':
      for (const o of others) pay(ctx, o.id, toPlayer(p.id), effect.amount, card.text);
      return;
    case 'payEach':
      for (const o of others) pay(ctx, p.id, toPlayer(o.id), effect.amount, card.text);
      return;
    case 'repairs': {
      const { houses, hotels } = countBuildings(ctx.s, p.id);
      pay(ctx, p.id, FEE, houses * effect.perHouse + hotels * effect.perHotel, card.text);
      return;
    }
    case 'goToJail':
      sendToJail(ctx, p.id, 'card');
      return;
    case 'getOutOfJailFree':
      return;
  }
}

/** ROLL_DICE for the current player: jail attempts, doubles and three-doubles handling, then movement. */
export function rollForTurn(ctx: Ctx, id: PlayerId): void {
  const s = ctx.s;
  const p = getPlayer(ctx, id);
  const roll = throwDice(ctx);
  s.lastRoll = roll;
  emit(ctx, { type: 'DICE_ROLLED', player: id, dice: roll.dice, isDouble: roll.isDouble });
  s.resumePhase = 'post-roll';

  if (p.inJail) {
    s.extraRollPending = false;
    if (roll.isDouble) {
      p.inJail = false;
      p.jailTurns = 0;
      emit(ctx, { type: 'LEFT_JAIL', player: id, method: 'doubles' });
      moveBy(ctx, id, roll.total);
      return;
    }
    p.jailTurns++;
    if (p.jailTurns >= s.rules.maxJailTurns) {
      p.inJail = false;
      p.jailTurns = 0;
      pay(ctx, id, FEE, s.rules.jailFine, 'Jail fine');
      emit(ctx, { type: 'LEFT_JAIL', player: id, method: 'forced-fine' });
      moveBy(ctx, id, roll.total);
      return;
    }
    emit(ctx, { type: 'JAIL_ROLL_FAILED', player: id, attempt: p.jailTurns });
    return;
  }

  if (roll.isDouble) s.doublesCount++;
  if (roll.isDouble && s.rules.threeDoublesGoToJail && s.doublesCount >= 3) {
    sendToJail(ctx, id, 'doubles');
    return;
  }
  s.extraRollPending = roll.isDouble;
  moveBy(ctx, id, roll.total);
}

export function payJailFine(ctx: Ctx, id: PlayerId): void {
  const p = getPlayer(ctx, id);
  pay(ctx, id, FEE, ctx.s.rules.jailFine, 'Jail fine');
  p.inJail = false;
  p.jailTurns = 0;
  emit(ctx, { type: 'LEFT_JAIL', player: id, method: 'fine' });
}

export function useJailCard(ctx: Ctx, id: PlayerId): void {
  const p = getPlayer(ctx, id);
  const cardId = p.jailCards.shift();
  if (cardId !== undefined) returnJailCard(ctx, cardId);
  p.inJail = false;
  p.jailTurns = 0;
  emit(ctx, { type: 'LEFT_JAIL', player: id, method: 'card' });
}

/** Puts a held Get Out of Jail Free card back at the bottom of its deck. */
export function returnJailCard(ctx: Ctx, cardId: string): void {
  const deck = ctx.s.decks[getCard(cardId).deck];
  deck.held = deck.held.filter((c) => c !== cardId);
  deck.order.push(cardId);
}
