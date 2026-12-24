import { describe, expect, it } from 'vitest';
import {
  applyAction,
  chooseBotAction,
  getPlayersToAct,
  toPublicState,
  type GameAction,
  type GameState,
  type HouseRules,
  type PlayerId,
} from '../src/index.js';
import { newGame } from './helpers.js';
import { checkInvariants } from './invariants.js';

/** SIM_FULL=1 runs the long version. */
const FULL = process.env.SIM_FULL === '1';
const GAMES = FULL ? 600 : 150;
const ACTION_CAP = 4000;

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

interface GameResult {
  players: number;
  finished: boolean;
  actions: number;
  turns: number;
}

/** The next bot move, the way the server schedules them: trade answers first, then whoever the game waits on. */
function nextMove(s: GameState, step: number, usePublic: boolean): { pid: PlayerId; action: GameAction } {
  const view = usePublic ? toPublicState(s) : s;
  for (const t of s.trades) {
    if (t.status !== 'open') continue;
    const answer = chooseBotAction(view, t.to);
    if (answer) return { pid: t.to, action: answer };
  }
  const toAct = getPlayersToAct(s);
  expect(toAct.length, 'someone must be able to act').toBeGreaterThan(0);
  const pid = toAct[step % toAct.length] as string;
  const action = chooseBotAction(view, pid);
  if (!action) throw new Error(`bot ${pid} returned null in phase ${s.phase}`);
  return { pid, action };
}

function playGame(g: number, seen: Map<string, number>): GameResult {
  const players = 2 + (g % 5);
  let s = newGame(players, VARIANTS[g % VARIANTS.length] ?? {}, 1000 + g * 7919);
  const usePublic = g % 2 === 1;
  let actions = 0;
  while (s.phase !== 'game-over' && actions < ACTION_CAP) {
    const { pid, action } = nextMove(s, actions, usePublic);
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
  if (s.phase === 'game-over') expect(s.winner).not.toBeNull();
  return { players, finished: s.phase === 'game-over', actions, turns: s.turnNumber };
}

describe('bot-vs-bot simulation', () => {
  it(`plays ${GAMES} games (2-6 players, ${VARIANTS.length} rule variants) without errors and keeps invariants`, () => {
    const seen = new Map<string, number>();
    const results = Array.from({ length: GAMES }, (_, g) => playGame(g, seen));

    const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
    const finished = results.filter((r) => r.finished);
    console.log(
      `[sim] games=${GAMES} cap=${ACTION_CAP} finished=${finished.length} (${((100 * finished.length) / GAMES).toFixed(1)}%) ` +
        `avgActions=${avg(results.map((r) => r.actions)).toFixed(0)} avgTurnsFinished=${avg(finished.map((r) => r.turns)).toFixed(0)}`,
    );
    const rateFor = (n: number) => {
      const games = results.filter((r) => r.players === n);
      const done = games.filter((r) => r.finished);
      console.log(
        `[sim] ${n} players: finished ${done.length}/${games.length} ` +
          `(${((100 * done.length) / games.length).toFixed(0)}%), avg turns ${avg(done.map((r) => r.turns)).toFixed(0)}, ` +
          `avg actions ${avg(done.map((r) => r.actions)).toFixed(0)}`,
      );
      return done.length / games.length;
    };
    const rates = [2, 3, 4, 5, 6].map(rateFor);
    console.log(`[sim] events: ${[...seen.entries()].sort().map(([k, v]) => `${k}=${v}`).join(' ')}`);

    expect(rates[2], '4-player games finishing within the cap').toBeGreaterThanOrEqual(0.9);
    for (const key of [
      'DEBT_INCURRED', 'DEBT_PAID', 'BANKRUPT', 'AUCTION_WON', 'AUCTION_NO_SALE', 'HOUSE_BUILT', 'HOUSE_SOLD',
      'MORTGAGED', 'UNMORTGAGED', 'FREE_PARKING_COLLECTED', 'LEFT_JAIL:doubles', 'LEFT_JAIL:fine', 'LEFT_JAIL:card',
      'LEFT_JAIL:forced-fine', 'SENT_TO_JAIL:doubles', 'SENT_TO_JAIL:card', 'SENT_TO_JAIL:space', 'GAME_OVER',
      'TRADE_PROPOSED', 'TRADE_ACCEPTED',
    ]) {
      expect(seen.get(key) ?? 0, `simulation exercised ${key}`).toBeGreaterThan(0);
    }
  }, 600_000);
});
