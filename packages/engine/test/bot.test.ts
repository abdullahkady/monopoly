import { describe, expect, it } from 'vitest';
import { chooseBotAction, toPublicState, type GameState } from '../src/index.js';
import { act, edit, give, newGame, player, rig } from './helpers.js';

const landOn = (dice: [number, number], fn: (s: GameState) => void = () => {}) =>
  act(edit(newGame(2), (s) => {
    fn(s);
    rig(s, dice);
  }), 'p1', { type: 'ROLL_DICE' }).state;

describe('bot', () => {
  it('rolls, then ends its turn', () => {
    const g = newGame();
    expect(chooseBotAction(g, 'p1')).toEqual({ type: 'ROLL_DICE' });
    expect(chooseBotAction(landOn([6, 4]), 'p1')).toEqual({ type: 'END_TURN' });
  });

  it('returns null when the game is not waiting on it', () => {
    expect(chooseBotAction(newGame(), 'p2')).toBeNull();
  });

  it('buys when it keeps a reserve, declines otherwise, and always buys to complete a group', () => {
    expect(chooseBotAction(landOn([4, 5]), 'p1')).toEqual({ type: 'BUY_PROPERTY' });
    expect(chooseBotAction(landOn([4, 5], (s) => (player(s, 'p1').cash = 200)), 'p1')).toEqual({ type: 'DECLINE_PROPERTY' });
    const completes = landOn([4, 5], (s) => {
      player(s, 'p1').cash = 130;
      give(s, 'p1', 6, 8);
    });
    expect(chooseBotAction(completes, 'p1')).toEqual({ type: 'BUY_PROPERTY' });
  });

  it('raises money then pays debts, or declares bankruptcy when it cannot', () => {
    const debt = (cash: number, owned: number[]) =>
      act(edit(newGame(2), (s) => {
        give(s, 'p2', 39);
        give(s, 'p1', ...owned);
        player(s, 'p1').cash = cash;
        player(s, 'p1').position = 34;
        rig(s, [2, 3]);
      }), 'p1', { type: 'ROLL_DICE' }).state;
    let g = debt(10, [1, 5]);
    expect(chooseBotAction(g, 'p1')).toEqual({ type: 'MORTGAGE', space: 1 });
    g = act(g, 'p1', { type: 'MORTGAGE', space: 1 }).state;
    expect(chooseBotAction(g, 'p1')).toEqual({ type: 'MORTGAGE', space: 5 });
    g = act(g, 'p1', { type: 'MORTGAGE', space: 5 }).state;
    expect(chooseBotAction(g, 'p1')).toEqual({ type: 'PAY_DEBT' });
    expect(chooseBotAction(debt(10, []), 'p1')).toEqual({ type: 'DECLARE_BANKRUPTCY' });
  });

  it('accepts clearly favourable trades and rejects the rest', () => {
    const base = edit(newGame(2), (s) => {
      give(s, 'p1', 39);
      give(s, 'p2', 1);
    });
    const offer = (cash: number) => {
      const r = act(base, 'p1', {
        type: 'PROPOSE_TRADE',
        to: 'p2',
        give: { cash, properties: [], jailCards: 0 },
        receive: { cash: 0, properties: [1], jailCards: 0 },
      });
      return { state: r.state, id: r.state.trades[0]?.id as string };
    };
    const good = offer(200);
    expect(chooseBotAction(good.state, 'p2')).toEqual({ type: 'ACCEPT_TRADE', tradeId: good.id });
    const bad = offer(40);
    expect(chooseBotAction(bad.state, 'p2')).toEqual({ type: 'REJECT_TRADE', tradeId: bad.id });
  });

  it('builds on a monopoly with a cash reserve, on its own turn', () => {
    const g = edit(newGame(2), (s) => give(s, 'p1', 37, 39));
    expect(chooseBotAction(g, 'p1')).toEqual({ type: 'BUILD_HOUSE', space: 39 });
    const poor = edit(g, (s) => (player(s, 'p1').cash = 350));
    expect(chooseBotAction(poor, 'p1')).toEqual({ type: 'ROLL_DICE' });
  });

  it('works on the public state', () => {
    expect(chooseBotAction(toPublicState(newGame()), 'p1')).toEqual({ type: 'ROLL_DICE' });
  });
});

describe('bot trading', () => {
  /** p1 owns Park Place, p2 owns Boardwalk. */
  const darkBlue = (fn: (s: GameState) => void = () => {}) =>
    edit(newGame(2), (s) => {
      give(s, 'p1', 37);
      give(s, 'p2', 39);
      fn(s);
    });

  const propose = (s: GameState, cash: number, giveProps: number[], receiveProps: number[]) => {
    const r = act(s, 'p1', {
      type: 'PROPOSE_TRADE',
      to: 'p2',
      give: { cash, properties: giveProps, jailCards: 0 },
      receive: { cash: 0, properties: receiveProps, jailCards: 0 },
    });
    return { state: r.state, id: r.state.trades.at(-1)?.id as string };
  };

  it('proposes to buy the lot that completes its colour group, at a premium the owner accepts', () => {
    const g = darkBlue();
    const action = chooseBotAction(g, 'p1');
    expect(action).toMatchObject({ type: 'PROPOSE_TRADE', to: 'p2', receive: { properties: [39], cash: 0 } });
    if (action?.type !== 'PROPOSE_TRADE') throw new Error('expected a proposal');
    expect(action.give.cash).toBeGreaterThanOrEqual(1.3 * 400);
    expect(action.give.cash).toBeLessThanOrEqual(1500 - 150);
    const proposed = act(g, 'p1', action).state;
    expect(proposed.trades[0]).toMatchObject({ proposedTurn: 1, status: 'open' });
    const tradeId = proposed.trades[0]?.id as string;
    expect(chooseBotAction(proposed, 'p2')).toEqual({ type: 'ACCEPT_TRADE', tradeId });
    expect(chooseBotAction(toPublicState(g), 'p1')).toEqual(action);
  });

  it('offers a lot it does not need that helps the other player', () => {
    const g = darkBlue((s) => {
      give(s, 'p1', 3);
      give(s, 'p2', 1);
      player(s, 'p1').cash = 700;
    });
    const action = chooseBotAction(g, 'p1');
    expect(action).toMatchObject({ type: 'PROPOSE_TRADE', give: { properties: [3] }, receive: { properties: [39] } });
  });

  it('does not propose without spare cash, off its turn, or more than once per turn', () => {
    expect(chooseBotAction(darkBlue((s) => (player(s, 'p1').cash = 300)), 'p1')).toEqual({ type: 'ROLL_DICE' });
    const p2sTurn = darkBlue((s) => (s.currentPlayerIndex = 1));
    expect(chooseBotAction(p2sTurn, 'p1')).toBeNull();
    const g = darkBlue();
    const proposal = chooseBotAction(g, 'p1');
    if (proposal?.type !== 'PROPOSE_TRADE') throw new Error('expected a proposal');
    const afterProposal = act(g, 'p1', proposal).state;
    expect(chooseBotAction(afterProposal, 'p1')?.type).not.toBe('PROPOSE_TRADE');
    const rejected = act(afterProposal, 'p2', { type: 'REJECT_TRADE', tradeId: afterProposal.trades[0]?.id as string }).state;
    expect(rejected.trades[0]).toMatchObject({ status: 'rejected', closedTurn: 1 });
    expect(chooseBotAction(rejected, 'p1')?.type).not.toBe('PROPOSE_TRADE');
  });

  it('waits before retrying a rejected offer, raises it, and gives up after three attempts', () => {
    let g = darkBlue();
    let lastCash = 0;
    for (let attempt = 0; attempt < 3; attempt++) {
      const proposal = chooseBotAction(g, 'p1');
      if (proposal?.type !== 'PROPOSE_TRADE') throw new Error(`expected proposal on attempt ${attempt}`);
      expect(proposal.give.cash).toBeGreaterThan(lastCash);
      lastCash = proposal.give.cash;
      g = act(g, 'p1', proposal).state;
      g = act(g, 'p2', { type: 'REJECT_TRADE', tradeId: g.trades.at(-1)?.id as string }).state;
      g = edit(g, (s) => (s.turnNumber += 7));
      expect(chooseBotAction(g, 'p1')?.type).not.toBe('PROPOSE_TRADE');
      g = edit(g, (s) => (s.turnNumber += 1));
    }
    expect(chooseBotAction(g, 'p1')?.type).not.toBe('PROPOSE_TRADE');
  });

  it('withdraws its own unanswered proposal on a later turn', () => {
    const g = darkBlue();
    const proposal = chooseBotAction(g, 'p1');
    if (proposal?.type !== 'PROPOSE_TRADE') throw new Error('expected a proposal');
    const later = edit(act(g, 'p1', proposal).state, (s) => (s.turnNumber += 2));
    expect(chooseBotAction(later, 'p1')).toEqual({ type: 'CANCEL_TRADE', tradeId: later.trades[0]?.id });
  });

  it('accepts a swap where both sides complete a set', () => {
    const g = edit(newGame(2), (s) => {
      give(s, 'p1', 11, 13, 16);
      give(s, 'p2', 14, 18, 19);
    });
    const { state, id } = propose(g, 0, [16], [14]);
    expect(chooseBotAction(state, 'p2')).toEqual({ type: 'ACCEPT_TRADE', tradeId: id });
  });

  it('rejects handing over a completed set without comparable gain, accepts with a big premium', () => {
    const low = propose(darkBlue(), 450, [], [39]);
    expect(chooseBotAction(low.state, 'p2')).toEqual({ type: 'REJECT_TRADE', tradeId: low.id });
    const high = propose(darkBlue(), 700, [], [39]);
    expect(chooseBotAction(high.state, 'p2')).toEqual({ type: 'ACCEPT_TRADE', tradeId: high.id });
  });

  it('will not break up its own completed set for a small premium', () => {
    const g = edit(newGame(2), (s) => give(s, 'p2', 37, 39));
    const { state, id } = propose(g, 500, [], [39]);
    expect(chooseBotAction(state, 'p2')).toEqual({ type: 'REJECT_TRADE', tradeId: id });
  });
});
