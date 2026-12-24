import { describe, expect, it } from 'vitest';
import { applyAction, getLegalActions, getPlayersToAct, type GameState } from '../src/index.js';
import { act, edit, expectReject, give, newGame, player, rig, topCard, totalHousesHotels } from './helpers.js';

/** p1 lands on Boardwalk owned by p2 with a hotel ($2000 rent). */
function bigRent(players = 2, rules = {}, fn: (s: GameState) => void = () => {}) {
  const g = edit(newGame(players, rules), (s) => {
    give(s, 'p2', 37, 39);
    s.properties[37]!.houses = 5;
    s.properties[39]!.houses = 5;
    s.bank.hotels -= 2;
    player(s, 'p1').position = 34;
    rig(s, [2, 3]);
    fn(s);
  });
  return act(g, 'p1', { type: 'ROLL_DICE' }).state;
}

describe('debts', () => {
  it('a payment larger than cash becomes a debt the debtor must settle', () => {
    const g = bigRent(2, {}, (s) => {
      give(s, 'p1', 1, 3, 5, 15, 25);
      player(s, 'p1').cash = 1700;
    });
    expect(g.phase).toBe('awaiting-debt');
    expect(g.debts).toEqual([{ debtor: 'p1', creditor: 'p2', amount: 2000, reason: 'Rent for Boardwalk' }]);
    expect(getPlayersToAct(g)).toEqual(['p1']);
    expect(getLegalActions(g, 'p1')).toMatchObject({ canPayDebt: false, canDeclareBankruptcy: true, canEndTurn: false });
    expect(expectReject(g, 'p1', { type: 'PAY_DEBT' })).toMatch(/\$2000/);
    expect(getLegalActions(g, 'p1').buildable).toEqual([]);
    let s = g;
    for (const space of [1, 3, 5, 15, 25]) s = act(s, 'p1', { type: 'MORTGAGE', space }).state;
    expect(player(s, 'p1').cash).toBe(1700 + 30 + 30 + 300);
    expect(getLegalActions(s, 'p1').canPayDebt).toBe(true);
    const r = act(s, 'p1', { type: 'PAY_DEBT' });
    expect(r.events).toMatchObject([{ type: 'DEBT_PAID', debtor: 'p1', creditor: 'p2', amount: 2000 }]);
    expect(player(r.state, 'p2').cash).toBe(3500);
    expect(r.state.phase).toBe('post-roll');
    expect(getLegalActions(r.state, 'p1').canEndTurn).toBe(true);
  });

  it('several players may each owe the current player (birthday card)', () => {
    const g = edit(newGame(3), (s) => {
      player(s, 'p1').position = 14;
      player(s, 'p2').cash = 5;
      player(s, 'p3').cash = 0;
      give(s, 'p3', 39);
      topCard(s, 'communityChest', 'cc-birthday');
      rig(s, [1, 2]);
    });
    let r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(r.state.debts.map((d) => [d.debtor, d.creditor, d.amount])).toEqual([['p2', 'p1', 10], ['p3', 'p1', 10]]);
    expect(getPlayersToAct(r.state)).toEqual(['p2']);
    r = act(r.state, 'p2', { type: 'DECLARE_BANKRUPTCY' });
    expect(player(r.state, 'p1').cash).toBe(1505);
    expect(getPlayersToAct(r.state)).toEqual(['p3']);
    r = act(r.state, 'p3', { type: 'MORTGAGE', space: 39 });
    r = act(r.state, 'p3', { type: 'PAY_DEBT' });
    expect(r.state.phase).toBe('post-roll');
    expect(r.state.currentPlayerIndex).toBe(0);
    expect(player(r.state, 'p1').cash).toBe(1515);
  });

  it('a player may owe several players (chairman card), settled in order', () => {
    const g = edit(newGame(3), (s) => {
      player(s, 'p1').position = 4;
      player(s, 'p1').cash = 70;
      give(s, 'p1', 39);
      topCard(s, 'chance', 'chance-chairman');
      rig(s, [1, 2]);
    });
    let r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(player(r.state, 'p2').cash).toBe(1550);
    expect(r.state.debts).toMatchObject([{ debtor: 'p1', creditor: 'p3', amount: 50 }]);
    r = act(r.state, 'p1', { type: 'MORTGAGE', space: 39 });
    r = act(r.state, 'p1', { type: 'PAY_DEBT' });
    expect(player(r.state, 'p3').cash).toBe(1550);
    expect(r.state.phase).toBe('post-roll');
  });

  it('resumes a pending extra roll after the debt is paid', () => {
    const g = edit(newGame(), (s) => {
      give(s, 'p2', 9);
      give(s, 'p1', 39);
      player(s, 'p1').cash = 1;
      player(s, 'p1').position = 5;
      rig(s, [2, 2]);
    });
    let r = act(g, 'p1', { type: 'ROLL_DICE' });
    expect(r.state.phase).toBe('awaiting-debt');
    r = act(r.state, 'p1', { type: 'MORTGAGE', space: 39 });
    r = act(r.state, 'p1', { type: 'PAY_DEBT' });
    expect(getLegalActions(r.state, 'p1').canRoll).toBe(true);
  });
});

describe('bankruptcy to a player', () => {
  it('sells buildings to the bank and hands everything to the creditor', () => {
    const g = bigRent(3, {}, (s) => {
      give(s, 'p1', 6, 8, 9, 5);
      s.properties[6]!.houses = 2;
      s.properties[8]!.houses = 2;
      s.properties[9]!.houses = 1;
      s.bank.houses -= 5;
      s.properties[5]!.mortgaged = true;
      player(s, 'p1').cash = 100;
      player(s, 'p1').jailCards = ['cc-jail-free'];
      s.decks.communityChest.order = s.decks.communityChest.order.filter((c) => c !== 'cc-jail-free');
      s.decks.communityChest.held = ['cc-jail-free'];
    });
    const r = act(g, 'p1', { type: 'DECLARE_BANKRUPTCY' });
    const p1 = player(r.state, 'p1');
    expect(p1).toMatchObject({ bankrupt: true, cash: 0, jailCards: [] });
    expect(player(r.state, 'p2').cash).toBe(1500 + 100 + 5 * 25);
    expect(player(r.state, 'p2').jailCards).toEqual(['cc-jail-free']);
    for (const i of [5, 6, 8, 9]) expect(r.state.properties[i]?.owner).toBe('p2');
    expect([6, 8, 9].map((i) => r.state.properties[i]?.houses)).toEqual([0, 0, 0]);
    expect(totalHousesHotels(r.state)).toEqual({ houses: 32, hotels: 12 });
    expect(r.state.mortgageDecisions).toEqual([{ player: 'p2', space: 5 }]);
    expect(r.state.debts).toEqual([]);
    expect(r.events.find((e) => e.type === 'BANKRUPT')).toMatchObject({ player: 'p1', creditor: 'p2' });
    expect(r.state.currentPlayerIndex).toBe(1);
    expect(r.events.at(-1)).toMatchObject({ type: 'TURN_STARTED', player: 'p2' });
    expect(getPlayersToAct(r.state)).toEqual(['p2']);
  });

  it('ends the game when one player remains', () => {
    const r = act(bigRent(2), 'p1', { type: 'DECLARE_BANKRUPTCY' });
    expect(r.state).toMatchObject({ phase: 'game-over', winner: 'p2', endReason: 'bankruptcy' });
    expect(r.events.at(-1)).toMatchObject({ type: 'GAME_OVER', winner: 'p2', reason: 'bankruptcy' });
    expect(getPlayersToAct(r.state)).toEqual([]);
    expect(expectReject(r.state, 'p2', { type: 'ROLL_DICE' })).toMatch(/over/);
    expect(applyAction(r.state, 'system', { type: 'END_GAME_TIME_LIMIT' }).ok).toBe(false);
  });
});

describe('bankruptcy to the bank', () => {
  const taxDebt = (rules = {}) =>
    edit(newGame(3, rules), (s) => {
      give(s, 'p1', 1, 3, 12);
      s.properties[1]!.houses = 1;
      s.properties[3]!.houses = 1;
      s.bank.houses -= 2;
      s.properties[12]!.mortgaged = true;
      player(s, 'p1').cash = 10;
      player(s, 'p1').position = 35;
      player(s, 'p1').jailCards = ['chance-jail-free'];
      s.decks.chance.order = s.decks.chance.order.filter((c) => c !== 'chance-jail-free');
      s.decks.chance.held = ['chance-jail-free'];
      rig(s, [1, 2]);
    });

  it('auctions the properties one by one, unmortgaged, and returns buildings and cards', () => {
    let g = act(taxDebt(), 'p1', { type: 'ROLL_DICE' }).state;
    expect(g.debts[0]).toMatchObject({ creditor: null, amount: 100, reason: 'Luxury Tax' });
    const r = act(g, 'p1', { type: 'DECLARE_BANKRUPTCY' });
    g = r.state;
    expect(g.bank).toEqual({ houses: 32, hotels: 12 });
    expect(g.decks.chance.order.at(-1)).toBe('chance-jail-free');
    expect(g.decks.chance.held).toEqual([]);
    expect(g.currentPlayerIndex).toBe(1);
    expect(g.phase).toBe('auction');
    expect(g.auction).toMatchObject({ space: 1, reason: 'bankruptcy', activeBidders: ['p2', 'p3'] });
    expect(g.auctionQueue).toEqual([3, 12]);
    g = act(g, 'p2', { type: 'AUCTION_BID', amount: 20 }).state;
    g = act(g, 'p3', { type: 'AUCTION_PASS' }).state;
    expect(g.properties[1]).toMatchObject({ owner: 'p2', houses: 0, mortgaged: false });
    expect(g.auction?.space).toBe(3);
    g = act(g, 'p2', { type: 'AUCTION_PASS' }).state;
    g = act(g, 'p3', { type: 'AUCTION_PASS' }).state;
    expect(g.properties[3]?.owner).toBeNull();
    expect(g.auction?.space).toBe(12);
    g = act(g, 'p2', { type: 'AUCTION_PASS' }).state;
    g = act(g, 'p3', { type: 'AUCTION_BID', amount: 100 }).state;
    expect(g.properties[12]).toMatchObject({ owner: 'p3', mortgaged: false });
    expect(g.phase).toBe('pre-roll');
    expect(getPlayersToAct(g)).toEqual(['p2']);
  });

  it('returns the properties unowned with return-unowned', () => {
    let g = act(taxDebt({ bankruptcyToBank: 'return-unowned' }), 'p1', { type: 'ROLL_DICE' }).state;
    g = act(g, 'p1', { type: 'DECLARE_BANKRUPTCY' }).state;
    for (const i of [1, 3, 12]) expect(g.properties[i]).toEqual({ owner: null, mortgaged: false, houses: 0 });
    expect(g.phase).toBe('pre-roll');
  });

  it('RESIGN is a bankruptcy to the bank, allowed at any time', () => {
    const g = edit(newGame(3), (s) => give(s, 'p2', 39));
    const r = act(g, 'p2', { type: 'RESIGN' });
    expect(player(r.state, 'p2').bankrupt).toBe(true);
    expect(r.state.auction).toMatchObject({ space: 39, reason: 'bankruptcy', activeBidders: ['p1', 'p3'] });
    expect(r.events.find((e) => e.type === 'MONEY_TRANSFER')).toMatchObject({ from: 'p2', to: null, amount: 1500 });
    expect(r.state.currentPlayerIndex).toBe(0);
  });

  it('the last resignation ends the game with reason "resignation"', () => {
    const r = act(newGame(2), 'p1', { type: 'RESIGN' });
    expect(r.state).toMatchObject({ phase: 'game-over', winner: 'p2', endReason: 'resignation' });
  });

  it('a bidder who resigns mid-auction is removed from it', () => {
    let g = act(edit(newGame(3), (s) => give(s, 'p2', 39)), 'p2', { type: 'RESIGN' }).state;
    g = act(g, 'p1', { type: 'AUCTION_BID', amount: 50 }).state;
    const r = act(g, 'p3', { type: 'RESIGN' });
    expect(r.state.properties[39]?.owner).toBe('p1');
    expect(r.state.phase).toBe('game-over');
  });
});

describe('time limit', () => {
  it('only the system can end the game; highest net worth wins', () => {
    const g = edit(newGame(3), (s) => {
      give(s, 'p3', 39);
      player(s, 'p3').cash = 1200;
    });
    expect(expectReject(g, 'p1', { type: 'END_GAME_TIME_LIMIT' } as never)).toMatch(/server/);
    const r = act(g, 'system', { type: 'END_GAME_TIME_LIMIT' });
    expect(r.state).toMatchObject({ phase: 'game-over', winner: 'p3', endReason: 'time-limit' });
    expect(r.events).toMatchObject([{ type: 'GAME_OVER', winner: 'p3', reason: 'time-limit' }]);
  });
});
