import { useMemo } from 'react';
import { getLegalActions, type AuctionState, type OwnableSpace, type Player } from '@monopoly/engine';
import type { Ack, RoomCode, Seat } from '@monopoly/protocol';
import { ownableSpace } from '../board';
import { useActions } from './useActions';
import { useGame } from './useGame';

export interface AuctionView {
  auction: AuctionState;
  space: OwnableSpace | null;
  highestBid: number;
  highestBidder: Player | null;
  currentBidder: Player | null;
  /** Players still bidding, in bidding order. */
  bidders: Player[];
  /** My seat whose turn it is to bid, or null (watching / someone else's turn). */
  mySeat: Seat | null;
  me: Player | null;
  /** mySeat must bid or drop out now. */
  canPass: boolean;
  /** Minimum legal bid for mySeat, else null (also null when mySeat can't afford it). */
  minBid: number | null;
  /** Highest bid mySeat can afford. */
  maxBid: number;
  /** Quick raises (+$1/+$10/+$50/+$100 over the high bid) that are currently legal. */
  quickBids: { label: string; amount: number }[];
  bid(amount: number): Promise<Ack<undefined>>;
  pass(): Promise<Ack<undefined>>;
}

const RAISES = [1, 10, 50, 100];

/** The running auction, or null when there is none. */
export function useAuction(code: RoomCode): AuctionView | null {
  const g = useGame(code);
  const actions = useActions(code);
  return useMemo(() => {
    const auction = g.game?.auction;
    if (!g.game || !auction) return null;
    const mySeat = g.mySeats.find((s) => s.playerId === auction.currentBidder) ?? null;
    const me = g.player(mySeat?.playerId);
    const legal = me && !g.paused ? getLegalActions(g.game, me.id) : null;
    const minBid = legal?.auctionMinBid ?? null;
    const maxBid = me?.cash ?? 0;
    const quickBids =
      minBid === null
        ? []
        : RAISES.map((r) => ({ label: `+$${r}`, amount: Math.max(minBid, auction.highestBid + r) })).filter(
            (q, i, all) => q.amount <= maxBid && all.findIndex((o) => o.amount === q.amount) === i,
          );
    const noSeat = async (): Promise<Ack<undefined>> => ({ ok: false, error: "It isn't your turn to bid." });
    return {
      auction,
      space: ownableSpace(auction.space),
      highestBid: auction.highestBid,
      highestBidder: g.player(auction.highestBidder),
      currentBidder: g.player(auction.currentBidder),
      bidders: auction.activeBidders.flatMap((id) => g.player(id) ?? []),
      mySeat,
      me,
      canPass: !!legal?.canAuctionPass,
      minBid,
      maxBid,
      quickBids,
      bid: (amount) => (mySeat ? actions.bid(mySeat.playerId, amount) : noSeat()),
      pass: () => (mySeat ? actions.passAuction(mySeat.playerId) : noSeat()),
    };
  }, [g, actions]);
}
