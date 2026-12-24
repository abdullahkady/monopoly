import {
  CARDS,
  createGame,
  DEFAULT_RULES,
  type GameEvent,
  type GameState,
  type HouseRules,
  type PlayerSetup,
} from '@monopoly/engine';
import type { ClientId, RoomSnapshot, Seat } from '@monopoly/protocol';

export const DEV_ROOM_CODE = 'DEVMK';
export const OTHER_CLIENT: ClientId = 'dev-other-client';

export type DevScenario =
  | 'turn'
  | 'buy'
  | 'auction'
  | 'debt'
  | 'trade'
  | 'jail'
  | 'tax'
  | 'mortgage'
  | 'paused'
  | 'gameover'
  | 'spectator'
  | 'solo'
  | 'lobby';

export const DEV_SCENARIOS: { id: DevScenario; label: string }[] = [
  { id: 'turn', label: 'Your turn (hot-seat)' },
  { id: 'buy', label: 'Buy or auction' },
  { id: 'auction', label: 'Auction' },
  { id: 'debt', label: 'Owes money' },
  { id: 'trade', label: 'Incoming trade' },
  { id: 'jail', label: 'In jail' },
  { id: 'tax', label: 'Income tax choice' },
  { id: 'mortgage', label: 'Mortgaged transfer' },
  { id: 'paused', label: 'Paused (disconnect)' },
  { id: 'gameover', label: 'Game over' },
  { id: 'spectator', label: 'Spectating' },
  { id: 'solo', label: 'One human vs bots' },
  { id: 'lobby', label: 'Lobby' },
];

const SETUP: PlayerSetup[] = [
  { id: 'p1', name: 'Alice', token: 'car', color: '#e53935' },
  { id: 'p2', name: 'Bob', token: 'dog', color: '#1e88e5' },
  { id: 'p3', name: 'Rich Uncle Bot', token: 'hat', color: '#43a047' },
  { id: 'p4', name: 'Carol', token: 'cat', color: '#8e24aa' },
];

function seatsFor(me: ClientId, scenario: DevScenario): Seat[] {
  const controller = (id: string): Seat['controller'] => {
    if (id === 'p3') return { kind: 'bot' };
    if (id === 'p4' || scenario === 'spectator' || (scenario === 'solo' && id === 'p2')) {
      return { kind: 'human', clientId: OTHER_CLIENT };
    }
    return { kind: 'human', clientId: me };
  };
  return SETUP.map((p) => ({
    playerId: p.id,
    name: p.name,
    token: p.token,
    color: p.color,
    controller: controller(p.id),
    connected: !(scenario === 'paused' && p.id === 'p4'),
    originalClientId: p.id === 'p3' ? null : p.id === 'p4' ? OTHER_CLIENT : me,
  }));
}

type OwnedSpec = [space: number, owner: string, houses?: number, mortgaged?: boolean];

const OWNERSHIP: OwnedSpec[] = [
  [1, 'p1', 2],
  [3, 'p1', 2],
  [5, 'p1'],
  [12, 'p1'],
  [6, 'p2', 3],
  [8, 'p2', 3],
  [9, 'p2', 4],
  [15, 'p2', 0, true],
  [16, 'p3', 1],
  [18, 'p3', 2],
  [19, 'p3', 1],
  [25, 'p3'],
  [28, 'p3'],
  [21, 'p4'],
  [23, 'p4'],
  [26, 'p4', 0, true],
  [31, 'p4'],
  [37, 'p4', 4],
  [39, 'p4', 5],
  [35, 'p4'],
];

/** Builds a mid-game GameState with the real engine, then shapes it for a scenario. */
export function buildFixtureState(scenario: DevScenario, rules: HouseRules = DEFAULT_RULES): GameState {
  const s = createGame({ id: 'dev-game', players: SETUP, rules, seed: 424242, now: Date.now() - 42 * 60_000 });

  for (const [space, owner, houses = 0, mortgaged = false] of OWNERSHIP) {
    s.properties[space] = { owner, houses, mortgaged };
  }
  const housesUsed = OWNERSHIP.reduce((n, [, , h = 0]) => n + (h < 5 ? h : 0), 0);
  const hotelsUsed = OWNERSHIP.filter(([, , h]) => h === 5).length;
  s.bank = { houses: rules.totalHouses - housesUsed, hotels: rules.totalHotels - hotelsUsed };

  const pos: Record<string, number> = { p1: 24, p2: 10, p3: 27, p4: 34 };
  const cash: Record<string, number> = { p1: 1240, p2: 385, p3: 920, p4: 1760 };
  const jailCard = CARDS.chance.find((c) => c.effect.kind === 'getOutOfJailFree');
  for (const p of s.players) {
    p.position = pos[p.id] ?? 0;
    p.cash = cash[p.id] ?? 1500;
    p.passedGoOnce = true;
  }
  const alice = s.players[0]!;
  const bob = s.players[1]!;
  bob.inJail = true;
  bob.jailTurns = 1;
  if (jailCard) {
    alice.jailCards = [jailCard.id];
    s.decks.chance.order = s.decks.chance.order.filter((id) => id !== jailCard.id);
    s.decks.chance.held = [jailCard.id];
  }

  s.turnNumber = 37;
  s.currentPlayerIndex = 0;
  s.phase = 'pre-roll';
  s.lastRoll = { dice: [4, 3], total: 7, isDouble: false };
  s.freeParkingPot = rules.freeParking === 'pot' ? 350 : 0;
  appendHistory(s);

  switch (scenario) {
    case 'buy':
      alice.position = 24;
      s.phase = 'awaiting-buy';
      break;
    case 'auction':
      s.phase = 'auction';
      s.auction = {
        space: 24,
        highestBid: 120,
        highestBidder: 'p4',
        activeBidders: ['p1', 'p2', 'p3', 'p4'],
        currentBidder: 'p1',
        reason: 'declined',
      };
      break;
    case 'debt':
      alice.cash = 40;
      alice.position = 39;
      s.phase = 'awaiting-debt';
      s.debts = [{ debtor: 'p1', creditor: 'p4', amount: 2000, reason: 'Rent for Boardwalk' }];
      s.lastRoll = { dice: [6, 5], total: 11, isDouble: false };
      break;
    case 'trade':
      s.trades = [
        {
          id: 'dev-trade-1',
          from: 'p4',
          to: 'p1',
          give: { cash: 150, properties: [21], jailCards: 0 },
          receive: { cash: 0, properties: [5, 12], jailCards: 0 },
          status: 'open',
        },
      ];
      break;
    case 'jail':
      s.currentPlayerIndex = 1;
      break;
    case 'tax':
      s.rules = { ...s.rules, incomeTaxMode: 'choice' };
      alice.position = 4;
      s.phase = 'awaiting-tax-choice';
      break;
    case 'mortgage':
      s.properties[26] = { owner: 'p1', houses: 0, mortgaged: true };
      s.mortgageDecisions = [{ player: 'p1', space: 26 }];
      s.phase = 'post-roll';
      break;
    case 'gameover':
      s.phase = 'game-over';
      s.winner = 'p4';
      s.endReason = 'bankruptcy';
      for (const p of [bob, s.players[2]!]) {
        p.bankrupt = true;
        p.cash = 0;
      }
      for (const key of Object.keys(s.properties)) {
        const prop = s.properties[Number(key)]!;
        if (prop.owner === 'p2' || prop.owner === 'p3') s.properties[Number(key)] = { owner: 'p4', houses: 0, mortgaged: prop.mortgaged };
      }
      s.log.push({ id: s.nextEventId++, turn: s.turnNumber, type: 'GAME_OVER', winner: 'p4', reason: 'bankruptcy' });
      break;
  }
  return s;
}

/** A plausible recent history so the log and centre card aren't empty. */
function appendHistory(s: GameState): void {
  const t = s.turnNumber;
  type NewEvent = GameEvent extends infer T ? (T extends GameEvent ? Omit<T, 'id'> : never) : never;
  const events: NewEvent[] = [
    { turn: t - 3, type: 'TURN_STARTED', player: 'p3' },
    { turn: t - 3, type: 'DICE_ROLLED', player: 'p3', dice: [5, 2], isDouble: false },
    { turn: t - 3, type: 'MOVED', player: 'p3', from: 20, to: 27, passedGo: false, mode: 'walk' },
    { turn: t - 2, type: 'TURN_STARTED', player: 'p4' },
    { turn: t - 2, type: 'DICE_ROLLED', player: 'p4', dice: [3, 3], isDouble: true },
    { turn: t - 2, type: 'MOVED', player: 'p4', from: 30 - 6, to: 30, passedGo: false, mode: 'walk' },
    { turn: t - 2, type: 'CARD_DRAWN', player: 'p4', deck: 'communityChest', cardId: 'dev', text: 'Bank error in your favor. Collect $200.' },
    { turn: t - 2, type: 'MONEY_TRANSFER', from: null, to: 'p4', amount: 200, reason: 'Community Chest' },
    { turn: t - 2, type: 'MOVED', player: 'p4', from: 30, to: 34, passedGo: false, mode: 'walk' },
    { turn: t - 1, type: 'TURN_STARTED', player: 'p1' },
    { turn: t - 1, type: 'DICE_ROLLED', player: 'p1', dice: [4, 3], isDouble: false },
    { turn: t - 1, type: 'MOVED', player: 'p1', from: 17, to: 24, passedGo: false, mode: 'walk' },
    { turn: t - 1, type: 'PROPERTY_DECLINED', player: 'p1', space: 24 },
    { turn: t - 1, type: 'AUCTION_NO_SALE', space: 24 },
    { turn: t, type: 'TURN_STARTED', player: 'p1' },
  ];
  for (const e of events) s.log.push({ ...e, id: s.nextEventId++ } as GameEvent);
}

export function buildFixtureSnapshot(
  me: ClientId,
  scenario: DevScenario,
  game: RoomSnapshot['game'],
): RoomSnapshot {
  const now = Date.now();
  const lobby = scenario === 'lobby';
  const seats = seatsFor(me, scenario);
  return {
    code: DEV_ROOM_CODE,
    name: 'Dev table',
    isPublic: false,
    status: lobby ? 'lobby' : scenario === 'gameover' ? 'finished' : 'playing',
    hostClientId: me,
    rules: game?.rules ?? DEFAULT_RULES,
    seats: lobby ? seats.slice(0, 3) : seats,
    members: [
      { clientId: me, displayName: 'You (dev)', connected: true },
      { clientId: OTHER_CLIENT, displayName: 'Carol', connected: scenario !== 'paused' },
    ],
    paused:
      scenario === 'paused'
        ? { by: null, reason: 'disconnect', disconnectedPlayers: ['p4'], since: now - 45_000 }
        : null,
    game: lobby ? null : game,
    recentEvents: [],
    serverNow: now,
    decisionDeadline: null,
    timeLimitRemainingMs: null,
    createdAt: now - 3_600_000,
    updatedAt: now,
  };
}
