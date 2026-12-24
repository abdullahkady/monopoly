import { OWNABLE_INDICES, ownableAt } from './board.js';
import {
  checkAuctionTurn,
  checkBid,
  checkBuild,
  checkBuy,
  checkCancelTrade,
  checkAcceptTrade,
  checkDecline,
  checkDeclareBankruptcy,
  checkEndTurn,
  checkIncomeTaxChoice,
  checkMortgage,
  checkPayDebt,
  checkPayJailFine,
  checkResign,
  checkRoll,
  checkSell,
  checkUnmortgage,
  checkUseJailCard,
  isCurrent,
  isTradeable,
  manageError,
  minBid,
} from './internal/checks.js';
import { activePlayers, findPlayer, netWorth } from './selectors.js';
import type { GameStateView, LegalActions, PlayerId, SpaceIndex } from './types.js';

function spacesWhere(pred: (i: SpaceIndex) => boolean): SpaceIndex[] {
  return OWNABLE_INDICES.filter(pred);
}

export function getLegalActions(state: GameStateView, player: PlayerId): LegalActions {
  const s = state;
  const p = findPlayer(s, player);
  const ok = (err: string | null) => err === null;

  const canBuy = ok(checkBuy(s, player));
  const canDecline = ok(checkDecline(s, player));
  const offered = p && (canBuy || canDecline) ? ownableAt(p.position) : null;

  let auctionMinBid: number | null = null;
  if (ok(checkAuctionTurn(s, player))) {
    const min = minBid(s);
    if (ok(checkBid(s, player, min))) auctionMinBid = min;
  }

  const canChooseIncomeTax = ok(checkIncomeTaxChoice(s, player, 'flat'))
    ? {
        flat: s.rules.incomeTaxAmount,
        percent: Math.floor((netWorth(s, player) * s.rules.incomeTaxPercent) / 100),
      }
    : null;

  const canTrade = s.rules.tradingEnabled && ok(manageError(s, player, 'propose'));
  const hasPartner = activePlayers(s).some((o) => o.id !== player);
  const openTrades = s.trades.filter((t) => t.status === 'open');

  return {
    player,
    isCurrentPlayer: isCurrent(s, player),
    canRoll: ok(checkRoll(s, player)),
    canBuy,
    canDecline,
    buyPrice: offered ? offered.price : null,
    canChooseIncomeTax,
    canPayJailFine: ok(checkPayJailFine(s, player)),
    canUseJailCard: ok(checkUseJailCard(s, player)),
    canEndTurn: ok(checkEndTurn(s, player)),
    auctionMinBid,
    canAuctionPass: ok(checkAuctionTurn(s, player)),
    buildable: spacesWhere((i) => ok(checkBuild(s, player, i))),
    sellable: spacesWhere((i) => ok(checkSell(s, player, i))),
    mortgageable: spacesWhere((i) => ok(checkMortgage(s, player, i))),
    unmortgageable: spacesWhere((i) => ok(checkUnmortgage(s, player, i))),
    canProposeTrade: canTrade && hasPartner,
    tradeableProperties: canTrade ? spacesWhere((i) => isTradeable(s, player, i)) : [],
    tradesToRespond: openTrades.filter((t) => ok(checkAcceptTrade(s, player, t.id))).map((t) => t.id),
    tradesToCancel: openTrades.filter((t) => ok(checkCancelTrade(s, player, t.id))).map((t) => t.id),
    mortgageDecisions:
      p && !p.bankrupt && s.phase !== 'auction' && s.phase !== 'game-over'
        ? s.mortgageDecisions.filter((d) => d.player === player).map((d) => d.space)
        : [],
    canPayDebt: ok(checkPayDebt(s, player)),
    canDeclareBankruptcy: ok(checkDeclareBankruptcy(s, player)),
    canResign: ok(checkResign(s, player)),
  };
}

/**
 * Players the game is waiting on: the current bidder during an auction; otherwise the active debtor (or the
 * current player) plus anyone with pending mortgaged-property decisions. Trade recipients are not included.
 */
export function getPlayersToAct(state: GameStateView): PlayerId[] {
  const s = state;
  if (s.phase === 'game-over') return [];
  if (s.phase === 'auction') return s.auction ? [s.auction.currentBidder] : [];
  const out: PlayerId[] = [];
  const main = s.phase === 'awaiting-debt' ? s.debts[0]?.debtor : s.players[s.currentPlayerIndex]?.id;
  if (main !== undefined) out.push(main);
  for (const d of s.mortgageDecisions) {
    if (!out.includes(d.player)) out.push(d.player);
  }
  return out.filter((id) => !findPlayer(s, id)?.bankrupt);
}
