import { describe, expect, it } from 'vitest';
import { getLegalActions, type GameState, type Player } from '@monopoly/engine';
import type { Seat } from '@monopoly/protocol';
import { buildFixtureState, type DevScenario } from '../dev/fixtures';
import { actionBarHeadline, decisionShape, describeTurn, type ActionBarHeadlineInput } from '../turnActions';

function decide(scenario: DevScenario, tweak?: (s: GameState) => void) {
  const s = buildFixtureState(scenario);
  tweak?.(s);
  const player = s.players[s.currentPlayerIndex]!;
  const legal = getLegalActions(s, player.id);
  return { legal, decision: describeTurn(s, legal, player), player };
}

describe('describeTurn', () => {
  it('offers rolling at the start of a turn', () => {
    expect(decide('turn').decision).toMatchObject({ kind: 'turn', canRoll: true, rollLabel: 'Roll dice', canEndTurn: false, jailNote: null });
  });

  it('says "Roll again" after doubles', () => {
    const { decision } = decide('turn', (s) => {
      s.extraRollPending = true;
    });
    expect(decision).toMatchObject({ kind: 'turn', rollLabel: 'Roll again' });
  });

  it('explains the jail options', () => {
    const { decision } = decide('jail');
    expect(decision).toMatchObject({
      kind: 'turn',
      jailNote: "You're in Jail (attempt 2 of 3).",
      rollLabel: 'Roll for doubles',
      canPayJailFine: true,
      jailFine: 50,
    });
  });

  it('prices the property on offer and the cash left after buying', () => {
    const { decision } = decide('buy');
    expect(decision).toMatchObject({
      kind: 'buy',
      price: 240,
      canBuy: true,
      buyHint: 'Cash after: $1,000',
      declineLabel: 'Auction',
      declineHint: 'Everyone can bid',
    });
    expect(decision.kind === 'buy' && decision.offer?.space.name).toBe('Illinois Avenue');
  });

  it('offers "Don\'t buy" when auctions are off, and flags a buy that is out of reach', () => {
    const { decision } = decide('buy', (s) => {
      s.rules = { ...s.rules, auctionsEnabled: false };
      s.players[0]!.cash = 100;
    });
    expect(decision).toMatchObject({ kind: 'buy', canBuy: false, buyHint: 'Not enough cash', declineLabel: "Don't buy", declineHint: undefined });
  });

  it('highlights the cheaper income tax option', () => {
    const { decision, legal } = decide('tax');
    const { flat, percent } = legal.canChooseIncomeTax!;
    expect(decision).toMatchObject({ kind: 'income-tax', flat, percent, percentHint: '10% of net worth' });
    expect(decision.kind === 'income-tax' && decision.cheaper).toBe(flat <= percent ? 'flat' : 'percent');
  });

  it('guides a debtor who cannot raise enough', () => {
    const { decision } = decide('debt');
    expect(decision).toMatchObject({ kind: 'debt', amount: 2000, to: 'Carol', canPay: false, canRaiseCash: true, canDeclareBankruptcy: true });
    expect(decision.kind === 'debt' && decision.advice).toMatch(/^Even selling everything only raises \$[\d,]+\.$/);
  });

  it('tells a debtor how much more to raise, or that they can pay', () => {
    const short = decide('debt', (s) => {
      s.debts[0]!.amount = 100;
    }).decision;
    expect(short).toMatchObject({ kind: 'debt', advice: 'Raise $60 more by selling buildings, mortgaging or trading.' });
    const covered = decide('debt', (s) => {
      s.debts[0]!.amount = 30;
      s.debts[0]!.creditor = null;
    }).decision;
    expect(covered).toMatchObject({ kind: 'debt', to: 'the bank', advice: 'You have enough cash now.', canPay: true, canRaiseCash: false });
  });

  it('leaves bidding to the auction sheet', () => {
    expect(decide('auction').decision).toEqual({ kind: 'auction' });
  });
});

describe('decisionShape', () => {
  it('changes when different decision buttons appear', () => {
    expect(decisionShape(null)).toBe('');
    const roll = decisionShape(decide('turn').legal);
    expect(roll).toBe('10000000');
    expect(decisionShape(decide('buy').legal)).not.toBe(roll);
    expect(decisionShape(decide('debt').legal)).toBe('00001000');
  });
});

describe('actionBarHeadline', () => {
  const p = (id: string, name: string) => ({ id, name }) as Player;
  const seat = (over: Partial<Seat>): Seat =>
    ({ playerId: 'p2', name: 'Bob', token: 'car', color: '#000', controller: { kind: 'human', clientId: 'x' }, connected: true, ...over }) as Seat;
  const alice = p('p1', 'Alice');
  const bob = p('p2', 'Bob');
  const base: ActionBarHeadlineInput = {
    finished: false,
    paused: false,
    isMyTurn: false,
    isHotSeat: false,
    phase: 'pre-roll',
    winner: null,
    actor: alice,
    current: bob,
    waitingSeat: seat({}),
    waiting: bob,
  };
  const headline = (over: Partial<ActionBarHeadlineInput>) => actionBarHeadline({ ...base, ...over });

  it('names whose turn it is', () => {
    expect(headline({ isMyTurn: true })).toMatchObject({ title: 'Your turn', who: alice, busy: false });
    expect(headline({ isMyTurn: true, isHotSeat: true })).toMatchObject({ title: "Alice's turn" });
    expect(headline({ isMyTurn: true, phase: 'auction' })).toMatchObject({ title: 'Your bid' });
    expect(headline({ isMyTurn: true, phase: 'auction', isHotSeat: true })).toMatchObject({ title: 'Alice to bid' });
  });

  it('shows who the game waits on', () => {
    expect(headline({})).toEqual({ title: 'Waiting for Bob…', subtitle: null, who: bob, busy: true });
    expect(headline({ waitingSeat: seat({ controller: { kind: 'bot' } }) })).toMatchObject({ title: 'Bob is thinking…' });
    expect(headline({ current: p('p3', 'Cara') })).toMatchObject({ subtitle: "Cara's turn" });
    expect(headline({ waitingSeat: seat({ connected: false }) })).toMatchObject({ subtitle: 'Disconnected' });
    expect(headline({ waitingSeat: seat({ controller: { kind: 'vacant' } }) })).toMatchObject({
      subtitle: 'Seat is open — anyone can take it',
    });
  });

  it('covers pause, game over and watching', () => {
    expect(headline({ paused: true })).toMatchObject({ title: 'Game paused', who: alice, busy: false });
    expect(headline({ finished: true, winner: bob })).toMatchObject({ title: 'Bob wins!', who: bob, busy: false });
    expect(headline({ finished: true })).toMatchObject({ title: 'Game over', who: null });
    expect(headline({ waiting: null, waitingSeat: null, actor: null })).toEqual({ title: 'Watching', subtitle: null, who: null, busy: false });
  });
});
