import type { Card, DeckId } from './types.js';

type CardDef = Omit<Card, 'deck'>;

const chanceDefs: CardDef[] = [
  { id: 'chance-boardwalk', text: 'Advance to Boardwalk.', effect: { kind: 'advanceTo', space: 39, collectGo: true } },
  { id: 'chance-go', text: 'Advance to Go (Collect $200).', effect: { kind: 'advanceTo', space: 0, collectGo: true } },
  { id: 'chance-illinois', text: 'Advance to Illinois Avenue. If you pass Go, collect $200.', effect: { kind: 'advanceTo', space: 24, collectGo: true } },
  { id: 'chance-st-charles', text: 'Advance to St. Charles Place. If you pass Go, collect $200.', effect: { kind: 'advanceTo', space: 11, collectGo: true } },
  { id: 'chance-railroad-1', text: 'Advance to the nearest Railroad. If unowned, you may buy it from the Bank. If owned, pay the owner twice the rental to which they are otherwise entitled.', effect: { kind: 'advanceToNearest', target: 'railroad' } },
  { id: 'chance-railroad-2', text: 'Advance to the nearest Railroad. If unowned, you may buy it from the Bank. If owned, pay the owner twice the rental to which they are otherwise entitled.', effect: { kind: 'advanceToNearest', target: 'railroad' } },
  { id: 'chance-utility', text: 'Advance token to the nearest Utility. If unowned, you may buy it from the Bank. If owned, throw dice and pay the owner a total ten times the amount thrown.', effect: { kind: 'advanceToNearest', target: 'utility' } },
  { id: 'chance-dividend', text: 'Bank pays you dividend of $50.', effect: { kind: 'collect', amount: 50 } },
  { id: 'chance-jail-free', text: 'Get Out of Jail Free. This card may be kept until needed, traded, or sold.', effect: { kind: 'getOutOfJailFree' } },
  { id: 'chance-back-3', text: 'Go Back 3 Spaces.', effect: { kind: 'moveBack', spaces: 3 } },
  { id: 'chance-jail', text: 'Go to Jail. Go directly to Jail, do not pass Go, do not collect $200.', effect: { kind: 'goToJail' } },
  { id: 'chance-repairs', text: 'Make general repairs on all your property. For each house pay $25. For each hotel pay $100.', effect: { kind: 'repairs', perHouse: 25, perHotel: 100 } },
  { id: 'chance-speeding', text: 'Speeding fine $15.', effect: { kind: 'pay', amount: 15 } },
  { id: 'chance-reading', text: 'Take a trip to Reading Railroad. If you pass Go, collect $200.', effect: { kind: 'advanceTo', space: 5, collectGo: true } },
  { id: 'chance-chairman', text: 'You have been elected Chairman of the Board. Pay each player $50.', effect: { kind: 'payEach', amount: 50 } },
  { id: 'chance-loan', text: 'Your building loan matures. Collect $150.', effect: { kind: 'collect', amount: 150 } },
];

const communityChestDefs: CardDef[] = [
  { id: 'cc-go', text: 'Advance to Go (Collect $200).', effect: { kind: 'advanceTo', space: 0, collectGo: true } },
  { id: 'cc-bank-error', text: 'Bank error in your favor. Collect $200.', effect: { kind: 'collect', amount: 200 } },
  { id: 'cc-doctor', text: "Doctor's fee. Pay $50.", effect: { kind: 'pay', amount: 50 } },
  { id: 'cc-stock', text: 'From sale of stock you get $50.', effect: { kind: 'collect', amount: 50 } },
  { id: 'cc-jail-free', text: 'Get Out of Jail Free. This card may be kept until needed, traded, or sold.', effect: { kind: 'getOutOfJailFree' } },
  { id: 'cc-jail', text: 'Go to Jail. Go directly to jail, do not pass Go, do not collect $200.', effect: { kind: 'goToJail' } },
  { id: 'cc-holiday', text: 'Holiday fund matures. Receive $100.', effect: { kind: 'collect', amount: 100 } },
  { id: 'cc-tax-refund', text: 'Income tax refund. Collect $20.', effect: { kind: 'collect', amount: 20 } },
  { id: 'cc-birthday', text: 'It is your birthday. Collect $10 from every player.', effect: { kind: 'collectFromEach', amount: 10 } },
  { id: 'cc-life-insurance', text: 'Life insurance matures. Collect $100.', effect: { kind: 'collect', amount: 100 } },
  { id: 'cc-hospital', text: 'Pay hospital fees of $100.', effect: { kind: 'pay', amount: 100 } },
  { id: 'cc-school', text: 'Pay school fees of $50.', effect: { kind: 'pay', amount: 50 } },
  { id: 'cc-consultancy', text: 'Receive $25 consultancy fee.', effect: { kind: 'collect', amount: 25 } },
  { id: 'cc-street-repairs', text: 'You are assessed for street repair. $40 per house. $115 per hotel.', effect: { kind: 'repairs', perHouse: 40, perHotel: 115 } },
  { id: 'cc-beauty', text: 'You have won second prize in a beauty contest. Collect $10.', effect: { kind: 'collect', amount: 10 } },
  { id: 'cc-inherit', text: 'You inherit $100.', effect: { kind: 'collect', amount: 100 } },
];

const chance: Card[] = chanceDefs.map((c) => ({ ...c, deck: 'chance' }));
const communityChest: Card[] = communityChestDefs.map((c) => ({ ...c, deck: 'communityChest' }));

export const CARDS: Record<DeckId, readonly Card[]> = { chance, communityChest };

const BY_ID = new Map<string, Card>([...chance, ...communityChest].map((c) => [c.id, c]));

export function getCard(id: string): Card {
  const card = BY_ID.get(id);
  if (!card) throw new RangeError(`Unknown card id: ${id}`);
  return card;
}

export function findCard(id: string): Card | undefined {
  return BY_ID.get(id);
}
