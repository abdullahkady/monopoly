import { describe, expect, it } from 'vitest';
import { getLegalActions, getPlayersToAct, type HouseRules } from '../src/index.js';
import { act, edit, expectReject, newGame, player, rig, types } from './helpers.js';

/** p1 lands on Connecticut Avenue ($120). */
function landOnUnowned(players = 3, rules: Partial<HouseRules> = {}, dice: [number, number] = [4, 5]) {
  const g = edit(newGame(players, rules), (s) => {
    for (const p of s.players) p.passedGoOnce = true;
    rig(s, dice);
  });
  return act(g, 'p1', { type: 'ROLL_DICE' }).state;
}

describe('buying', () => {
  it('offers the property and buys it', () => {
    const g = landOnUnowned();
    expect(g.phase).toBe('awaiting-buy');
    expect(getLegalActions(g, 'p1')).toMatchObject({ canBuy: true, canDecline: true, buyPrice: 120, canEndTurn: false });
    const r = act(g, 'p1', { type: 'BUY_PROPERTY' });
    expect(r.state.properties[9]?.owner).toBe('p1');
    expect(player(r.state, 'p1').cash).toBe(1380);
    expect(r.state.phase).toBe('post-roll');
    expect(r.events).toMatchObject([{ type: 'PROPERTY_BOUGHT', player: 'p1', space: 9, price: 120 }]);
  });

  it('cannot buy without the cash but may raise it first', () => {
    const g = edit(landOnUnowned(), (s) => {
      player(s, 'p1').cash = 100;
      s.properties[39]!.owner = 'p1';
    });
    expect(getLegalActions(g, 'p1')).toMatchObject({ canBuy: false, canDecline: true });
    expect(expectReject(g, 'p1', { type: 'BUY_PROPERTY' })).toMatch(/\$120/);
    const raised = act(g, 'p1', { type: 'MORTGAGE', space: 39 }).state;
    expect(act(raised, 'p1', { type: 'BUY_PROPERTY' }).state.properties[9]?.owner).toBe('p1');
  });

  it('declining without auctions leaves the property with the bank', () => {
    const r = act(landOnUnowned(3, { auctionsEnabled: false }), 'p1', { type: 'DECLINE_PROPERTY' });
    expect(r.state.phase).toBe('post-roll');
    expect(r.state.auction).toBeNull();
    expect(types(r.events)).toEqual(['PROPERTY_DECLINED']);
  });

  it('after buying on doubles the player rolls again', () => {
    const g = landOnUnowned(2, {}, [3, 3]);
    const r = act(g, 'p1', { type: 'BUY_PROPERTY' });
    expect(getLegalActions(r.state, 'p1')).toMatchObject({ canRoll: true, canEndTurn: false });
  });
});

describe('auctions', () => {
  it('starts with the decliner and goes round in turn order', () => {
    const r = act(landOnUnowned(), 'p1', { type: 'DECLINE_PROPERTY' });
    expect(r.state.phase).toBe('auction');
    expect(r.state.auction).toMatchObject({ space: 9, activeBidders: ['p1', 'p2', 'p3'], currentBidder: 'p1', highestBid: 0, reason: 'declined' });
    expect(getPlayersToAct(r.state)).toEqual(['p1']);
    expect(getLegalActions(r.state, 'p1')).toMatchObject({ auctionMinBid: 1, canAuctionPass: true });
    expect(getLegalActions(r.state, 'p2')).toMatchObject({ auctionMinBid: null, canAuctionPass: false });
  });

  it('validates bids', () => {
    let g = act(landOnUnowned(), 'p1', { type: 'DECLINE_PROPERTY' }).state;
    expect(expectReject(g, 'p2', { type: 'AUCTION_BID', amount: 10 })).toMatch(/not your turn/);
    expect(expectReject(g, 'p1', { type: 'AUCTION_BID', amount: 0 })).toMatch(/minimum bid is \$1/);
    expect(expectReject(g, 'p1', { type: 'AUCTION_BID', amount: 1501 })).toMatch(/more cash/);
    expect(expectReject(g, 'p1', { type: 'AUCTION_BID', amount: 10.5 })).toMatch(/whole/);
    g = act(g, 'p1', { type: 'AUCTION_BID', amount: 50 }).state;
    expect(g.auction?.currentBidder).toBe('p2');
    expect(getLegalActions(g, 'p2').auctionMinBid).toBe(51);
    expect(expectReject(g, 'p2', { type: 'AUCTION_BID', amount: 50 })).toMatch(/minimum bid is \$51/);
  });

  it('is won by the last bidder standing, then the turn resumes', () => {
    let g = act(landOnUnowned(), 'p1', { type: 'DECLINE_PROPERTY' }).state;
    g = act(g, 'p1', { type: 'AUCTION_BID', amount: 50 }).state;
    g = act(g, 'p2', { type: 'AUCTION_BID', amount: 80 }).state;
    g = act(g, 'p3', { type: 'AUCTION_PASS' }).state;
    expect(g.auction?.currentBidder).toBe('p1');
    g = act(g, 'p1', { type: 'AUCTION_BID', amount: 90 }).state;
    const r = act(g, 'p2', { type: 'AUCTION_PASS' });
    expect(r.state.auction).toBeNull();
    expect(r.state.properties[9]?.owner).toBe('p1');
    expect(player(r.state, 'p1').cash).toBe(1410);
    expect(r.events.map((e) => e.type)).toEqual(['AUCTION_PASSED', 'AUCTION_WON']);
    expect(r.state.phase).toBe('post-roll');
    expect(getLegalActions(r.state, 'p1').canEndTurn).toBe(true);
  });

  it('ends with no sale when everybody passes', () => {
    let g = act(landOnUnowned(2), 'p1', { type: 'DECLINE_PROPERTY' }).state;
    g = act(g, 'p1', { type: 'AUCTION_PASS' }).state;
    expect(g.auction?.currentBidder).toBe('p2');
    const r = act(g, 'p2', { type: 'AUCTION_PASS' });
    expect(r.events.at(-1)).toMatchObject({ type: 'AUCTION_NO_SALE', space: 9 });
    expect(r.state.properties[9]?.owner).toBeNull();
    expect(r.state.phase).toBe('post-roll');
  });

  it('lets the last remaining bidder bid even if they have not bid yet', () => {
    let g = act(landOnUnowned(), 'p1', { type: 'DECLINE_PROPERTY' }).state;
    g = act(g, 'p1', { type: 'AUCTION_PASS' }).state;
    g = act(g, 'p2', { type: 'AUCTION_PASS' }).state;
    expect(g.auction).toMatchObject({ activeBidders: ['p3'], currentBidder: 'p3' });
    const r = act(g, 'p3', { type: 'AUCTION_BID', amount: 10 });
    expect(r.state.properties[9]?.owner).toBe('p3');
    expect(player(r.state, 'p3').cash).toBe(1490);
  });

  it('excludes bankrupt players and blocks management during the auction', () => {
    const g = act(
      edit(landOnUnowned(), (s) => {
        player(s, 'p2').bankrupt = true;
        s.properties[39]!.owner = 'p3';
      }),
      'p1',
      { type: 'DECLINE_PROPERTY' },
    ).state;
    expect(g.auction?.activeBidders).toEqual(['p1', 'p3']);
    expect(expectReject(g, 'p3', { type: 'MORTGAGE', space: 39 })).toMatch(/auction/);
    expect(getLegalActions(g, 'p3')).toMatchObject({ mortgageable: [], canProposeTrade: false });
  });

  it('resumes the pending extra roll after an auction', () => {
    let g = act(landOnUnowned(2, {}, [3, 3]), 'p1', { type: 'DECLINE_PROPERTY' }).state;
    g = act(g, 'p1', { type: 'AUCTION_PASS' }).state;
    g = act(g, 'p2', { type: 'AUCTION_PASS' }).state;
    expect(g.phase).toBe('post-roll');
    expect(getLegalActions(g, 'p1').canRoll).toBe(true);
  });
});

describe('noBuyingFirstLap', () => {
  const firstLap = (passed: string[]) =>
    edit(newGame(3, { noBuyingFirstLap: true }), (s) => {
      for (const id of passed) player(s, id).passedGoOnce = true;
      rig(s, [4, 5]);
    });

  it('auctions straight away among players who have passed GO', () => {
    const r = act(firstLap(['p3']), 'p1', { type: 'ROLL_DICE' });
    expect(r.state.phase).toBe('auction');
    expect(r.state.auction?.activeBidders).toEqual(['p3']);
    expect(getLegalActions(r.state, 'p1').canBuy).toBe(false);
  });

  it('skips the sale when nobody is eligible', () => {
    const r = act(firstLap([]), 'p1', { type: 'ROLL_DICE' });
    expect(r.state.phase).toBe('post-roll');
    expect(r.state.auction).toBeNull();
  });

  it('lets an eligible lander buy', () => {
    expect(act(firstLap(['p1']), 'p1', { type: 'ROLL_DICE' }).state.phase).toBe('awaiting-buy');
  });
});
