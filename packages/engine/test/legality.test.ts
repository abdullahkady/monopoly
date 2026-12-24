import { describe, expect, it } from 'vitest';
import {
  applyAction,
  chooseBotAction,
  getLegalActions,
  getPlayersToAct,
  type GameAction,
  type GameState,
  type HouseRules,
  type LegalActions,
  type PlayerId,
} from '../src/index.js';
import { OWNABLE_INDICES } from '../src/board.js';
import { isTradeable } from '../src/internal/checks.js';
import { Rng } from '../src/rng.js';
import { newGame } from './helpers.js';
import { checkInvariants } from './invariants.js';

type Candidate = { action: GameAction; legal: boolean };

function pick<T>(rng: Rng, items: T[]): T | undefined {
  return items.length ? items[rng.int(0, items.length - 1)] : undefined;
}

function subset<T>(rng: Rng, items: T[], max: number): T[] {
  return items.filter(() => rng.next() < 0.3).slice(0, max);
}

function candidates(s: GameState, id: PlayerId, la: LegalActions, rng: Rng): Candidate[] {
  const me = s.players.find((p) => p.id === id);
  const cash = me?.cash ?? 0;
  const out: Candidate[] = [
    { action: { type: 'ROLL_DICE' }, legal: la.canRoll },
    { action: { type: 'BUY_PROPERTY' }, legal: la.canBuy },
    { action: { type: 'DECLINE_PROPERTY' }, legal: la.canDecline },
    { action: { type: 'CHOOSE_INCOME_TAX', option: 'flat' }, legal: la.canChooseIncomeTax !== null },
    { action: { type: 'CHOOSE_INCOME_TAX', option: 'percent' }, legal: la.canChooseIncomeTax !== null },
    { action: { type: 'PAY_JAIL_FINE' }, legal: la.canPayJailFine },
    { action: { type: 'USE_JAIL_CARD' }, legal: la.canUseJailCard },
    { action: { type: 'END_TURN' }, legal: la.canEndTurn },
    { action: { type: 'AUCTION_PASS' }, legal: la.canAuctionPass },
    { action: { type: 'PAY_DEBT' }, legal: la.canPayDebt },
    { action: { type: 'DECLARE_BANKRUPTCY' }, legal: la.canDeclareBankruptcy },
    { action: { type: 'RESIGN' }, legal: la.canResign },
    { action: { type: 'AUCTION_BID', amount: cash + 1 }, legal: false },
  ];
  if (la.auctionMinBid !== null) {
    out.push({ action: { type: 'AUCTION_BID', amount: la.auctionMinBid }, legal: true });
    out.push({ action: { type: 'AUCTION_BID', amount: cash }, legal: true });
    out.push({ action: { type: 'AUCTION_BID', amount: la.auctionMinBid - 1 }, legal: false });
    out.push({ action: { type: 'AUCTION_BID', amount: la.auctionMinBid + 0.5 }, legal: false });
  } else {
    out.push({ action: { type: 'AUCTION_BID', amount: 1 }, legal: false });
  }
  for (const space of [...OWNABLE_INDICES, 0, 2, 40, -1, 1.5]) {
    out.push({ action: { type: 'BUILD_HOUSE', space }, legal: la.buildable.includes(space) });
    out.push({ action: { type: 'SELL_HOUSE', space }, legal: la.sellable.includes(space) });
    out.push({ action: { type: 'MORTGAGE', space }, legal: la.mortgageable.includes(space) });
    out.push({ action: { type: 'UNMORTGAGE', space }, legal: la.unmortgageable.includes(space) });
    for (const unmortgage of [true, false]) {
      out.push({
        action: { type: 'RESOLVE_MORTGAGED_PROPERTY', space, unmortgage },
        legal: la.mortgageDecisions.includes(space),
      });
    }
  }
  for (const t of [...s.trades.map((x) => x.id), 'nope']) {
    out.push({ action: { type: 'ACCEPT_TRADE', tradeId: t }, legal: la.tradesToRespond.includes(t) });
    out.push({ action: { type: 'REJECT_TRADE', tradeId: t }, legal: la.tradesToRespond.includes(t) });
    out.push({ action: { type: 'CANCEL_TRADE', tradeId: t }, legal: la.tradesToCancel.includes(t) });
  }

  const partner = pick(rng, s.players.filter((p) => p.id !== id && !p.bankrupt));
  if (partner) {
    const theirs = OWNABLE_INDICES.filter((i) => isTradeable(s, partner.id, i));
    const give = { cash: rng.int(0, cash), properties: subset(rng, la.tradeableProperties, 3), jailCards: 0 };
    const receive = { cash: rng.int(0, Math.min(partner.cash, 300)), properties: subset(rng, theirs, 3), jailCards: 0 };
    if (me && me.jailCards.length > 0 && rng.next() < 0.5) give.jailCards = 1;
    const empty = give.cash + give.jailCards + give.properties.length + receive.cash + receive.properties.length === 0;
    out.push({ action: { type: 'PROPOSE_TRADE', to: partner.id, give, receive }, legal: la.canProposeTrade && !empty });
    const foreign = OWNABLE_INDICES.find((i) => s.properties[i]?.owner !== id);
    if (foreign !== undefined) {
      out.push({
        action: { type: 'PROPOSE_TRADE', to: partner.id, give: { cash: 0, properties: [foreign], jailCards: 0 }, receive },
        legal: false,
      });
    }
    out.push({
      action: { type: 'PROPOSE_TRADE', to: partner.id, give: { ...give, cash: cash + 1 }, receive },
      legal: false,
    });
  }
  out.push({
    action: { type: 'PROPOSE_TRADE', to: id, give: { cash: 1, properties: [], jailCards: 0 }, receive: { cash: 0, properties: [], jailCards: 0 } },
    legal: false,
  });
  return out;
}

const VARIANTS: Partial<HouseRules>[] = [
  {},
  { manageOnlyOnOwnTurn: true, incomeTaxMode: 'choice' },
  { noBuyingFirstLap: true, freeParking: 'pot', startingCash: 600 },
  { bankruptcyToBank: 'return-unowned', totalHouses: 8, totalHotels: 2, evenBuild: false },
  { tradingEnabled: false, auctionsEnabled: false },
  { startingCash: 300, mortgageTransferFee: true, maxJailTurns: 2 },
];

describe('getLegalActions is the single source of truth for applyAction', () => {
  it('agrees with applyAction on every candidate action across random games', () => {
    const rng = new Rng(12345);
    let checked = 0;
    let trades = 0;
    for (let g = 0; g < 36; g++) {
      let s = newGame(2 + (g % 4), VARIANTS[g % VARIANTS.length], 500 + g);
      for (let step = 0; step < 260 && s.phase !== 'game-over'; step++) {
        const legalMoves: { id: PlayerId; action: GameAction }[] = [];
        for (const p of s.players) {
          const la = getLegalActions(s, p.id);
          for (const c of candidates(s, p.id, la, rng)) {
            const r = applyAction(s, p.id, c.action);
            if (r.ok !== c.legal) {
              throw new Error(
                `game ${g} step ${step} phase ${s.phase}: ${p.id} ${JSON.stringify(c.action)} legal=${c.legal} but applyAction ok=${r.ok}` +
                  (r.ok ? '' : ` (${r.error})`),
              );
            }
            checked++;
            if (c.legal && c.action.type !== 'RESIGN' && c.action.type !== 'DECLARE_BANKRUPTCY') {
              legalMoves.push({ id: p.id, action: c.action });
            }
          }
        }
        expect(applyAction(s, 'system', { type: 'ROLL_DICE' } as never).ok).toBe(false);

        // Advance: mostly bot moves for whoever the game waits on, sometimes any random legal move.
        let next: { id: PlayerId; action: GameAction } | undefined;
        const roll = rng.next();
        if (roll < 0.003) {
          const resigner = pick(rng, s.players.filter((p) => !p.bankrupt));
          if (resigner) next = { id: resigner.id, action: { type: 'RESIGN' } };
        } else if (roll < 0.35) {
          next = pick(rng, legalMoves);
        }
        if (!next) {
          const toAct = getPlayersToAct(s);
          const id = pick(rng, toAct);
          const action = id ? chooseBotAction(s, id) : null;
          if (id && action) next = { id, action };
        }
        if (!next) throw new Error(`game ${g}: nobody can move in phase ${s.phase}`);
        const r = applyAction(s, next.id, next.action);
        if (!r.ok) throw new Error(`chosen move rejected: ${JSON.stringify(next.action)}: ${r.error}`);
        if (next.action.type === 'ACCEPT_TRADE') trades++;
        checkInvariants(s, r.state, r.events);
        s = r.state;
      }
    }
    console.log(`[legality] checked ${checked} (state, player, action) combinations; ${trades} trades accepted`);
    expect(trades).toBeGreaterThan(0);
  }, 300_000);
});
