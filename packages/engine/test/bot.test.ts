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
