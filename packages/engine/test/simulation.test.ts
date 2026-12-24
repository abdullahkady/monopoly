import { describe, expect, it } from 'vitest';
import { applyAction, chooseBotAction, getPlayersToAct, toPublicState, type HouseRules } from '../src/index.js';
import { newGame } from './helpers.js';
import { checkInvariants } from './invariants.js';

const GAMES = 240;
const ACTION_CAP = 2000;

const VARIANTS: Partial<HouseRules>[] = [
  {},
  { freeParking: 'pot', freeParkingSeed: 500 },
  { incomeTaxMode: 'choice' },
  { noBuyingFirstLap: true },
  { limitedBuildings: false },
  { bankruptcyToBank: 'return-unowned' },
  { manageOnlyOnOwnTurn: true },
  { auctionsEnabled: false },
  { evenBuild: false, doubleSalaryOnExactGo: true },
  { collectRentInJail: false, threeDoublesGoToJail: false },
  { mortgageTransferFee: false, startingCash: 800, freeParking: 'pot' },
  { maxJailTurns: 1, jailFine: 100, buildingSellRatio: 0.3 },
];

describe('bot-vs-bot simulation', () => {
  it(`plays ${GAMES} games without errors and keeps invariants`, () => {
    let finished = 0;
    let totalActions = 0;
    let totalTurns = 0;
    const finishedTurns: number[] = [];
    const seen = new Map<string, number>();

    for (let g = 0; g < GAMES; g++) {
      const players = 2 + (g % 5);
      const rules = VARIANTS[g % VARIANTS.length] ?? {};
      let s = newGame(players, rules, 1000 + g * 7919);
      const usePublic = g % 2 === 1;
      let actions = 0;
      while (s.phase !== 'game-over' && actions < ACTION_CAP) {
        const toAct = getPlayersToAct(s);
        expect(toAct.length, 'someone must be able to act').toBeGreaterThan(0);
        const pid = toAct[actions % toAct.length] as string;
        const action = chooseBotAction(usePublic ? toPublicState(s) : s, pid);
        expect(action, `bot ${pid} returned null in phase ${s.phase}`).not.toBeNull();
        if (!action) break;
        const snapshot = actions % 97 === 0 ? JSON.stringify(s) : null;
        const r = applyAction(s, pid, action);
        if (!r.ok) throw new Error(`game ${g}: bot action ${JSON.stringify(action)} rejected: ${r.error} (phase ${s.phase})`);
        if (snapshot) expect(JSON.stringify(s), 'input state not mutated').toBe(snapshot);
        checkInvariants(s, r.state, r.events);
        for (const e of r.events) {
          const key = e.type === 'LEFT_JAIL' ? `LEFT_JAIL:${e.method}` : e.type === 'SENT_TO_JAIL' ? `SENT_TO_JAIL:${e.reason}` : e.type;
          seen.set(key, (seen.get(key) ?? 0) + 1);
        }
        s = r.state;
        actions++;
      }
      totalActions += actions;
      totalTurns += s.turnNumber;
      if (s.phase === 'game-over') {
        finished++;
        finishedTurns.push(s.turnNumber);
        expect(s.winner).not.toBeNull();
      }
    }
    const avgFinishedTurns = finishedTurns.reduce((a, b) => a + b, 0) / Math.max(1, finishedTurns.length);
    console.log(
      `[sim] games=${GAMES} finished=${finished} (${((100 * finished) / GAMES).toFixed(1)}%) ` +
        `avgActions=${(totalActions / GAMES).toFixed(0)} avgTurns=${(totalTurns / GAMES).toFixed(0)} ` +
        `avgTurnsFinished=${avgFinishedTurns.toFixed(0)}`,
    );
    console.log(`[sim] events: ${[...seen.entries()].sort().map(([k, v]) => `${k}=${v}`).join(' ')}`);
    expect(finished).toBeGreaterThan(0);
    for (const key of [
      'DEBT_INCURRED', 'DEBT_PAID', 'BANKRUPT', 'AUCTION_WON', 'AUCTION_NO_SALE', 'HOUSE_BUILT', 'HOUSE_SOLD',
      'MORTGAGED', 'UNMORTGAGED', 'FREE_PARKING_COLLECTED', 'LEFT_JAIL:doubles', 'LEFT_JAIL:fine', 'LEFT_JAIL:card',
      'LEFT_JAIL:forced-fine', 'SENT_TO_JAIL:doubles', 'SENT_TO_JAIL:card', 'SENT_TO_JAIL:space', 'GAME_OVER',
    ]) {
      expect(seen.get(key) ?? 0, `simulation exercised ${key}`).toBeGreaterThan(0);
    }
  }, 300_000);
});
