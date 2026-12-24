import { expect } from 'vitest';
import { CARDS, type GameEvent, type GameState } from '../src/index.js';
import { streetAt } from '../src/board.js';
import { totalHousesHotels } from './helpers.js';

const FEE_REASONS = new Set<string>([
  'Jail fine',
  ...[...CARDS.chance, ...CARDS.communityChest]
    .filter((c) => c.effect.kind === 'pay' || c.effect.kind === 'repairs')
    .map((c) => c.text),
]);

/** Net money entering the players' hands (+ the Free Parking pot) from the bank, derived from events. */
function bankFlow(before: GameState, events: GameEvent[]): number {
  const pot = before.rules.freeParking === 'pot';
  let flow = 0;
  for (const e of events) {
    switch (e.type) {
      case 'SALARY':
        flow += e.amount;
        break;
      case 'PROPERTY_BOUGHT':
        flow -= e.price;
        break;
      case 'TAX_PAID':
        if (!pot) flow -= e.amount;
        break;
      case 'MONEY_TRANSFER':
        if (e.from === null) flow += e.amount;
        if (e.to === null && !(pot && FEE_REASONS.has(e.reason))) flow -= e.amount;
        break;
      case 'AUCTION_WON':
        flow -= e.amount;
        break;
      case 'HOUSE_BUILT':
        flow -= streetAt(e.space)?.houseCost ?? NaN;
        break;
      case 'HOUSE_SOLD': {
        const sp = streetAt(e.space);
        const units = (before.properties[e.space]?.houses ?? 0) - e.houses;
        flow += units * Math.floor((sp?.houseCost ?? NaN) * before.rules.buildingSellRatio + 1e-9);
        break;
      }
      case 'MORTGAGED':
        flow += e.amount;
        break;
      case 'UNMORTGAGED':
        flow -= e.amount;
        break;
      case 'DEBT_PAID':
        if (e.creditor === null && !(pot && before.debts[0]?.toFreeParking)) flow -= e.amount;
        break;
      case 'FREE_PARKING_COLLECTED':
        flow += before.rules.freeParkingSeed;
        break;
      default:
        break;
    }
  }
  return flow;
}

function money(s: GameState): number {
  return s.players.reduce((sum, p) => sum + p.cash, 0) + s.freeParkingPot;
}

export function checkInvariants(before: GameState, after: GameState, events: GameEvent[]): void {
  for (const p of after.players) expect(p.cash, `cash of ${p.id}`).toBeGreaterThanOrEqual(0);
  expect(after.freeParkingPot).toBeGreaterThanOrEqual(0);
  expect(money(after) - money(before), `money conservation (${events.map((e) => e.type).join(',')})`).toBe(
    bankFlow(before, events),
  );
  if (after.rules.limitedBuildings) {
    expect(totalHousesHotels(after)).toEqual({ houses: after.rules.totalHouses, hotels: after.rules.totalHotels });
    expect(after.bank.houses).toBeGreaterThanOrEqual(0);
    expect(after.bank.hotels).toBeGreaterThanOrEqual(0);
  }
  expect(after.debts.length > 0).toBe(after.phase === 'awaiting-debt');
  expect(after.auction !== null).toBe(after.phase === 'auction');
  expect(after.log.length).toBeLessThanOrEqual(300);
  for (const [key, prop] of Object.entries(after.properties)) {
    if (prop.owner === null) expect(prop.houses, `unowned ${key} has no buildings`).toBe(0);
    if (prop.mortgaged) expect(prop.houses).toBe(0);
  }
  const ownersOk = after.players.filter((p) => p.bankrupt).every((p) =>
    Object.values(after.properties).every((prop) => prop.owner !== p.id),
  );
  expect(ownersOk, 'bankrupt players own nothing').toBe(true);
}

