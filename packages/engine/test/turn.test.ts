import { describe, expect, it } from 'vitest';
import { applyAction, createGame, DEFAULT_RULES, getLegalActions, getPlayersToAct, toPublicState } from '../src/index.js';

const TOKEN_LIST = ['car', 'dog', 'hat', 'boot', 'ship', 'iron', 'thimble', 'wheelbarrow', 'cat', 'duck'];
import { act, edit, expectReject, give, newGame, player, rig, types } from './helpers.js';

describe('createGame', () => {
  it('sets up players, decks and the first turn', () => {
    const g = newGame(3);
    expect(g.players.map((p) => p.cash)).toEqual([1500, 1500, 1500]);
    expect(g.phase).toBe('pre-roll');
    expect(g.turnNumber).toBe(1);
    expect(g.version).toBe(0);
    expect(g.decks.chance.order).toHaveLength(16);
    expect(g.decks.communityChest.order).toHaveLength(16);
    expect(types(g.log)).toEqual(['GAME_STARTED', 'TURN_STARTED']);
    expect(g.bank).toEqual({ houses: 32, hotels: 12 });
    expect(Object.keys(g.properties)).toHaveLength(28);
  });

  it('is deterministic per seed and shuffles differently across seeds', () => {
    expect(newGame(2, {}, 7)).toEqual(newGame(2, {}, 7));
    const orders = new Set([1, 2, 3, 4, 5].map((seed) => newGame(2, {}, seed).decks.chance.order.join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('throws a clear error on invalid players', () => {
    const p = (id: string, token: 'car' | 'dog' | 'hat' = 'car') => ({ id, name: id, token, color: '#000' });
    const make = (players: ReturnType<typeof p>[]) => () =>
      createGame({ id: 'g', players, rules: DEFAULT_RULES, seed: 1, now: 0 });
    expect(make([p('a')])).toThrow(/2 to 8 players \(got 1\)/);
    const nine = Array.from({ length: 9 }, (_, i) => ({ ...p(`p${i}`), token: TOKEN_LIST[i] as 'car' }));
    expect(make(nine)).toThrow(/2 to 8 players \(got 9\)/);
    expect(make([p('a', 'car'), p('a', 'dog')])).toThrow(/duplicate player id "a"/);
    expect(make([p('a', 'car'), p('b', 'car')])).toThrow(/token "car"/);
    expect(make([p('', 'car'), p('b', 'dog')])).toThrow(/non-empty id/);
    expect(make([p('system', 'car'), p('b', 'dog')])).toThrow(/reserved/);
    expect(make([p('a', 'car'), p('b', 'dog')])).not.toThrow();
  });

  it('honours startingCash', () => {
    expect(newGame(2, { startingCash: 2000 }).players[0]?.cash).toBe(2000);
  });
});

describe('rolling and moving', () => {
  it('moves by the dice and ends in post-roll', () => {
    const g = edit(newGame(), (s) => rig(s, [6, 4]));
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1').position).toBe(10);
    expect(r.state.phase).toBe('post-roll');
    expect(r.state.lastRoll).toEqual({ dice: [6, 4], total: 10, isDouble: false });
    expect(types(r.events)).toEqual(['DICE_ROLLED', 'MOVED']);
    expect(r.state.version).toBe(1);
    const la = getLegalActions(r.state, 'p1');
    expect(la.canEndTurn).toBe(true);
    expect(la.canRoll).toBe(false);
  });

  it('never mutates the input state', () => {
    const g = edit(newGame(), (s) => rig(s, [6, 4]));
    const before = JSON.stringify(g);
    act(g, 'p1', { type: 'ROLL_DICE' });
    expect(JSON.stringify(g)).toBe(before);
  });

  it('rejects actions out of turn with a message, and garbage input without throwing', () => {
    const g = newGame();
    expect(expectReject(g, 'p2', { type: 'ROLL_DICE' })).toMatch(/not your turn/);
    expect(expectReject(g, 'p1', { type: 'END_TURN' })).toBeTruthy();
    expect(applyAction(g, 'ghost', { type: 'ROLL_DICE' })).toEqual({ ok: false, error: 'Unknown player.' });
    expect(applyAction(g, 'p1', null as never).ok).toBe(false);
    expect(applyAction(g, 'p1', { type: 'WHATEVER' } as never).ok).toBe(false);
    expect(applyAction(g, 'p1', { type: 'BUILD_HOUSE', space: 'x' } as never).ok).toBe(false);
    expect(applyAction(g, 'p1', { type: 'PROPOSE_TRADE', to: 'p2', give: null, receive: 5 } as never).ok).toBe(false);
  });

  it('END_TURN passes play to the next player and increments the turn', () => {
    let g = edit(newGame(3), (s) => rig(s, [6, 4]));
    g = act(g, 'p1', { type: 'ROLL_DICE' }).state;
    const r = act(g, 'p1', { type: 'END_TURN' });
    expect(r.state.currentPlayerIndex).toBe(1);
    expect(r.state.turnNumber).toBe(2);
    expect(r.state.phase).toBe('pre-roll');
    expect(r.events).toMatchObject([{ type: 'TURN_STARTED', player: 'p2', turn: 2 }]);
    expect(getPlayersToAct(r.state)).toEqual(['p2']);
  });

  it('skips bankrupt players in turn order', () => {
    let g = edit(newGame(3), (s) => {
      player(s, 'p2').bankrupt = true;
      rig(s, [6, 4]);
    });
    g = act(g, 'p1', { type: 'ROLL_DICE' }).state;
    expect(act(g, 'p1', { type: 'END_TURN' }).state.currentPlayerIndex).toBe(2);
  });

  it('pays salary when passing GO', () => {
    const g = edit(newGame(), (s) => {
      player(s, 'p1').position = 38;
      give(s, 'p1', 3);
      rig(s, [2, 3]);
    });
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1').position).toBe(3);
    expect(player(r.state, 'p1').cash).toBe(1700);
    expect(player(r.state, 'p1').passedGoOnce).toBe(true);
    expect(r.events.find((e) => e.type === 'MOVED')).toMatchObject({ passedGo: true, mode: 'walk' });
    expect(r.events.find((e) => e.type === 'SALARY')).toMatchObject({ amount: 200 });
  });

  it('pays salary (or double salary with the house rule) when landing exactly on GO', () => {
    const setup = (rules = {}) =>
      edit(newGame(2, rules), (s) => {
        player(s, 'p1').position = 35;
        rig(s, [2, 3]);
      });
    expect(player(act(setup(), 'p1', { type: 'ROLL_DICE' }).state, 'p1').cash).toBe(1700);
    expect(player(act(setup({ doubleSalaryOnExactGo: true }), 'p1', { type: 'ROLL_DICE' }).state, 'p1').cash).toBe(1900);
  });

  it('honours goSalary', () => {
    const g = edit(newGame(2, { goSalary: 400 }), (s) => {
      player(s, 'p1').position = 35;
      rig(s, [2, 3]);
    });
    expect(player(act(g, 'p1', { type: 'ROLL_DICE' }).state, 'p1').cash).toBe(1900);
  });
});

describe('doubles', () => {
  const owned = (rules = {}) =>
    edit(newGame(2, rules), (s) => {
      give(s, 'p1', 16, 24, 13);
      rig(s, [5, 5]);
    });

  it('grants an extra roll', () => {
    const r = act(owned(), 'p1', { type: 'ROLL_DICE' });
    expect(r.state.phase).toBe('post-roll');
    expect(r.state.extraRollPending).toBe(true);
    const la = getLegalActions(r.state, 'p1');
    expect(la.canRoll).toBe(true);
    expect(la.canEndTurn).toBe(false);
    expect(expectReject(r.state, 'p1', { type: 'END_TURN' })).toMatch(/roll again/);
    const r2 = act(edit(r.state, (s) => rig(s, [1, 2])), 'p1', { type: 'ROLL_DICE' });
    expect(player(r2.state, 'p1').position).toBe(13);
    expect(r2.state.extraRollPending).toBe(false);
    expect(getLegalActions(r2.state, 'p1').canEndTurn).toBe(true);
  });

  it('sends the player to jail on the third double without moving', () => {
    let g = act(owned(), 'p1', { type: 'ROLL_DICE' }).state;
    g = act(edit(g, (s) => rig(s, [3, 3])), 'p1', { type: 'ROLL_DICE' }).state;
    expect(player(g, 'p1').position).toBe(16);
    const r = act(edit(g, (s) => rig(s, [4, 4])), 'p1', { type: 'ROLL_DICE' });
    const p1 = player(r.state, 'p1');
    expect(p1.position).toBe(10);
    expect(p1.inJail).toBe(true);
    expect(r.state.extraRollPending).toBe(false);
    expect(r.state.phase).toBe('post-roll');
    expect(r.events.find((e) => e.type === 'MOVED')).toMatchObject({ from: 16, to: 10, mode: 'teleport' });
    expect(r.events.find((e) => e.type === 'SENT_TO_JAIL')).toMatchObject({ reason: 'doubles' });
    expect(p1.cash).toBe(1500);
  });

  it('keeps rolling on a third double when threeDoublesGoToJail is off', () => {
    let g = act(owned({ threeDoublesGoToJail: false }), 'p1', { type: 'ROLL_DICE' }).state;
    g = act(edit(g, (s) => rig(s, [3, 3])), 'p1', { type: 'ROLL_DICE' }).state;
    const r = act(edit(g, (s) => rig(s, [4, 4])), 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p1').position).toBe(24);
    expect(r.state.extraRollPending).toBe(true);
  });

  it('landing on Go To Jail cancels the extra roll and pays no salary', () => {
    const g = edit(newGame(), (s) => {
      player(s, 'p1').position = 26;
      rig(s, [2, 2]);
    });
    const r = act(g, 'p1', { type: 'ROLL_DICE' });
    const p1 = player(r.state, 'p1');
    expect(p1.position).toBe(10);
    expect(p1.inJail).toBe(true);
    expect(p1.cash).toBe(1500);
    expect(r.state.extraRollPending).toBe(false);
    expect(getLegalActions(r.state, 'p1').canEndTurn).toBe(true);
    expect(r.events.find((e) => e.type === 'SENT_TO_JAIL')).toMatchObject({ reason: 'space' });
  });
});

describe('event log', () => {
  it('assigns increasing ids and caps the log at 300 events', () => {
    let g = newGame();
    for (let i = 0; i < 400; i++) {
      g = edit(g, (s) => {
        player(s, 'p1').position = 0;
        s.currentPlayerIndex = 0;
        s.phase = 'pre-roll';
        s.resumePhase = 'pre-roll';
        rig(s, [6, 4]);
      });
      g = act(g, 'p1', { type: 'ROLL_DICE' }).state;
    }
    expect(g.log).toHaveLength(300);
    const ids = g.log.map((e) => e.id);
    expect(ids).toEqual([...ids].sort((a, b) => a - b));
    expect(g.nextEventId).toBe((g.log.at(-1)?.id ?? 0) + 1);
  });
});

describe('toPublicState', () => {
  it('hides rng state and deck order', () => {
    const pub = toPublicState(newGame());
    expect('rngState' in pub).toBe(false);
    expect(pub.decks.chance).toEqual({ remaining: 16, held: [] });
    expect(getLegalActions(pub, 'p1').canRoll).toBe(true);
    expect(getPlayersToAct(pub)).toEqual(['p1']);
  });
});
