/**
 * Validation shared by getLegalActions and applyAction, so both always agree.
 * Every check returns an error message, or null when the action is legal. Only public state is read.
 */
import { COLOR_GROUPS, ownableAt, streetAt } from '../board.js';
import {
  buildingRefund,
  canOwnYet,
  currentPlayer,
  findPlayer,
  ownsFullGroup,
  unmortgageCost,
} from '../selectors.js';
import type { GameStateView, Player, PlayerId, SpaceIndex, TradeOfferSide } from '../types.js';

type Check = string | null;

export function isCurrent(s: GameStateView, id: PlayerId): boolean {
  return currentPlayer(s)?.id === id;
}

export function isDebtor(s: GameStateView, id: PlayerId): boolean {
  return s.debts.some((d) => d.debtor === id);
}

export function hasPendingDecisions(s: GameStateView, id: PlayerId): boolean {
  return s.mortgageDecisions.some((d) => d.player === id);
}

/** The actor must be a non-bankrupt player in a running game. */
export function actorError(s: GameStateView, id: PlayerId): Check {
  const p = findPlayer(s, id);
  if (!p) return 'Unknown player.';
  if (p.bankrupt) return 'You are bankrupt.';
  if (s.phase === 'game-over') return 'The game is over.';
  return null;
}

function turnError(s: GameStateView, id: PlayerId, phases: GameStateView['phase'][]): Check {
  const base = actorError(s, id);
  if (base) return base;
  if (!isCurrent(s, id)) return 'It is not your turn.';
  if (!phases.includes(s.phase)) return 'You cannot do that right now.';
  if (hasPendingDecisions(s, id)) return 'First decide what to do with the mortgaged property you received.';
  return null;
}

function player(s: GameStateView, id: PlayerId): Player {
  return findPlayer(s, id) as Player;
}

export function checkRoll(s: GameStateView, id: PlayerId): Check {
  const err = turnError(s, id, ['pre-roll', 'post-roll']);
  if (err) return err;
  if (s.phase === 'post-roll' && !s.extraRollPending) return 'You have already rolled this turn.';
  return null;
}

export function checkBuy(s: GameStateView, id: PlayerId): Check {
  const err = turnError(s, id, ['awaiting-buy']);
  if (err) return err;
  const p = player(s, id);
  const space = ownableAt(p.position);
  if (!space || s.properties[space.index]?.owner !== null) return 'There is nothing to buy here.';
  if (!canOwnYet(s, p)) return 'You must pass GO once before buying property.';
  if (p.cash < space.price) return `You need $${space.price} to buy ${space.name}.`;
  return null;
}

export function checkDecline(s: GameStateView, id: PlayerId): Check {
  return turnError(s, id, ['awaiting-buy']);
}

export function checkIncomeTaxChoice(s: GameStateView, id: PlayerId, option: unknown): Check {
  const err = turnError(s, id, ['awaiting-tax-choice']);
  if (err) return err;
  if (option !== 'flat' && option !== 'percent') return 'Choose "flat" or "percent".';
  return null;
}

export function checkPayJailFine(s: GameStateView, id: PlayerId): Check {
  const err = turnError(s, id, ['pre-roll']);
  if (err) return err;
  const p = player(s, id);
  if (!p.inJail) return 'You are not in jail.';
  if (p.cash < s.rules.jailFine) return `You need $${s.rules.jailFine} to pay the fine.`;
  return null;
}

export function checkUseJailCard(s: GameStateView, id: PlayerId): Check {
  const err = turnError(s, id, ['pre-roll']);
  if (err) return err;
  const p = player(s, id);
  if (!p.inJail) return 'You are not in jail.';
  if (p.jailCards.length === 0) return 'You have no Get Out of Jail Free card.';
  return null;
}

export function checkEndTurn(s: GameStateView, id: PlayerId): Check {
  const err = turnError(s, id, ['post-roll']);
  if (err) return err;
  if (s.extraRollPending) return 'You rolled doubles: roll again.';
  return null;
}

export function minBid(s: GameStateView): number {
  return (s.auction?.highestBid ?? 0) + 1;
}

export function checkAuctionTurn(s: GameStateView, id: PlayerId): Check {
  const base = actorError(s, id);
  if (base) return base;
  if (s.phase !== 'auction' || !s.auction) return 'There is no auction running.';
  if (s.auction.currentBidder !== id) return 'It is not your turn to bid.';
  return null;
}

export function checkBid(s: GameStateView, id: PlayerId, amount: unknown): Check {
  const err = checkAuctionTurn(s, id);
  if (err) return err;
  if (typeof amount !== 'number' || !Number.isInteger(amount)) return 'Bids must be whole dollars.';
  const min = minBid(s);
  if (amount < min) return `The minimum bid is $${min}.`;
  if (amount > player(s, id).cash) return 'You cannot bid more cash than you have.';
  return null;
}

type ManageKind = 'build' | 'sell' | 'mortgage' | 'unmortgage' | 'propose' | 'respond' | 'cancel';

/** Management is allowed any time except during auctions; manageOnlyOnOwnTurn restricts it to the current player. */
export function manageError(s: GameStateView, id: PlayerId, kind: ManageKind): Check {
  const base = actorError(s, id);
  if (base) return base;
  if (s.phase === 'auction') return 'Not allowed during an auction.';
  if ((kind === 'build' || kind === 'unmortgage') && isDebtor(s, id)) return 'Pay your debts first.';
  if (s.rules.manageOnlyOnOwnTurn && kind !== 'respond' && kind !== 'cancel' && !isCurrent(s, id)) {
    const raisingFunds = isDebtor(s, id) && (kind === 'sell' || kind === 'mortgage' || kind === 'propose');
    if (!raisingFunds) return 'You can only do that on your own turn.';
  }
  return null;
}

function groupHouses(s: GameStateView, group: keyof typeof COLOR_GROUPS): number[] {
  return COLOR_GROUPS[group].map((i) => s.properties[i]?.houses ?? 0);
}

export function checkBuild(s: GameStateView, id: PlayerId, spaceIndex: unknown): Check {
  const err = manageError(s, id, 'build');
  if (err) return err;
  const sp = streetAt(spaceIndex);
  if (!sp) return 'You can only build on streets.';
  const prop = s.properties[sp.index];
  if (!prop || prop.owner !== id) return `You do not own ${sp.name}.`;
  if (!ownsFullGroup(s, id, sp.group)) return 'You must own the whole colour group to build.';
  const group = COLOR_GROUPS[sp.group];
  if (prop.mortgaged) return `${sp.name} is mortgaged.`;
  if (s.rules.requireUnmortgagedGroupToBuild && group.some((i) => s.properties[i]?.mortgaged)) {
    return 'You cannot build while a lot in the group is mortgaged.';
  }
  if (prop.houses >= 5) return `${sp.name} already has a hotel.`;
  if (s.rules.evenBuild && prop.houses > Math.min(...groupHouses(s, sp.group))) {
    return 'Houses must be built evenly across the colour group.';
  }
  if (player(s, id).cash < sp.houseCost) return `You need $${sp.houseCost} to build.`;
  if (s.rules.limitedBuildings) {
    if (prop.houses < 4 && s.bank.houses < 1) return 'The bank has no houses left.';
    if (prop.houses === 4 && s.bank.hotels < 1) return 'The bank has no hotels left.';
  }
  return null;
}

export function checkSell(s: GameStateView, id: PlayerId, spaceIndex: unknown): Check {
  const err = manageError(s, id, 'sell');
  if (err) return err;
  const sp = streetAt(spaceIndex);
  if (!sp) return 'There are no buildings there.';
  const prop = s.properties[sp.index];
  if (!prop || prop.owner !== id) return `You do not own ${sp.name}.`;
  if (prop.houses === 0) return `${sp.name} has no buildings.`;
  if (s.rules.evenBuild && prop.houses < Math.max(...groupHouses(s, sp.group))) {
    return 'Houses must be sold evenly across the colour group.';
  }
  return null;
}

/** Result of selling one building step on a lot, including the housing-shortage hotel breakdown. */
export function sellOutcome(s: GameStateView, spaceIndex: SpaceIndex): { housesAfter: number; refund: number } {
  const sp = streetAt(spaceIndex);
  const houses = s.properties[spaceIndex]?.houses ?? 0;
  if (!sp) return { housesAfter: houses, refund: 0 };
  const unit = buildingRefund(s, sp.houseCost);
  if (houses === 5 && s.rules.limitedBuildings && s.bank.houses < 4) {
    // Housing shortage: the hotel can only be replaced by the houses the bank has; the rest are sold too.
    const housesAfter = s.bank.houses;
    return { housesAfter, refund: unit * (5 - housesAfter) };
  }
  return { housesAfter: houses - 1, refund: unit };
}

export function checkMortgage(s: GameStateView, id: PlayerId, spaceIndex: unknown): Check {
  const err = manageError(s, id, 'mortgage');
  if (err) return err;
  const sp = ownableAt(spaceIndex);
  if (!sp) return 'That space cannot be mortgaged.';
  const prop = s.properties[sp.index];
  if (!prop || prop.owner !== id) return `You do not own ${sp.name}.`;
  if (prop.mortgaged) return `${sp.name} is already mortgaged.`;
  if (sp.kind === 'street' && COLOR_GROUPS[sp.group].some((i) => (s.properties[i]?.houses ?? 0) > 0)) {
    return 'Sell all buildings in the colour group before mortgaging.';
  }
  return null;
}

export function checkUnmortgage(s: GameStateView, id: PlayerId, spaceIndex: unknown): Check {
  const err = manageError(s, id, 'unmortgage');
  if (err) return err;
  const sp = ownableAt(spaceIndex);
  if (!sp) return 'That space cannot be mortgaged.';
  const prop = s.properties[sp.index];
  if (!prop || prop.owner !== id) return `You do not own ${sp.name}.`;
  if (!prop.mortgaged) return `${sp.name} is not mortgaged.`;
  if (s.mortgageDecisions.some((d) => d.player === id && d.space === sp.index)) {
    return 'Resolve the pending decision for this property instead.';
  }
  const cost = unmortgageCost(s, sp.mortgage);
  if (player(s, id).cash < cost) return `You need $${cost} to lift the mortgage.`;
  return null;
}

export function checkResolveMortgaged(s: GameStateView, id: PlayerId, spaceIndex: unknown, unmortgage: unknown): Check {
  const base = actorError(s, id);
  if (base) return base;
  if (s.phase === 'auction') return 'Not allowed during an auction.';
  if (typeof unmortgage !== 'boolean') return 'Choose whether to lift the mortgage.';
  if (!s.mortgageDecisions.some((d) => d.player === id && d.space === spaceIndex)) {
    return 'There is no pending decision for that property.';
  }
  return null;
}

export function checkPayDebt(s: GameStateView, id: PlayerId): Check {
  const err = checkDeclareBankruptcy(s, id);
  if (err) return err;
  const debt = s.debts[0];
  if (debt && player(s, id).cash < debt.amount) return `You need $${debt.amount} in cash; sell or mortgage first.`;
  return null;
}

export function checkDeclareBankruptcy(s: GameStateView, id: PlayerId): Check {
  const base = actorError(s, id);
  if (base) return base;
  if (s.phase !== 'awaiting-debt' || s.debts[0]?.debtor !== id) return 'You have no debt to settle right now.';
  return null;
}

export function checkResign(s: GameStateView, id: PlayerId): Check {
  return actorError(s, id);
}

// ---------------------------------------------------------------------------
// Trades
// ---------------------------------------------------------------------------

/** Property can change hands by trade: owned by `id`, no buildings in its colour group, no pending decision. */
export function isTradeable(s: GameStateView, id: PlayerId, spaceIndex: SpaceIndex): boolean {
  const sp = ownableAt(spaceIndex);
  if (!sp || s.properties[sp.index]?.owner !== id) return false;
  if (sp.kind === 'street' && COLOR_GROUPS[sp.group].some((i) => (s.properties[i]?.houses ?? 0) > 0)) return false;
  return !s.mortgageDecisions.some((d) => d.space === sp.index);
}

function sideError(s: GameStateView, owner: Player, side: unknown, label: string): Check {
  if (!side || typeof side !== 'object') return `Invalid ${label}.`;
  const { cash, properties, jailCards } = side as Partial<TradeOfferSide>;
  if (typeof cash !== 'number' || !Number.isInteger(cash) || cash < 0) return 'Cash must be a whole, non-negative amount.';
  if (typeof jailCards !== 'number' || !Number.isInteger(jailCards) || jailCards < 0) return 'Invalid number of jail cards.';
  if (!Array.isArray(properties) || properties.length > 28) return 'Invalid property list.';
  if (new Set(properties).size !== properties.length) return 'Duplicate properties in trade.';
  if (cash > owner.cash) return `${owner.name} does not have $${cash}.`;
  if (jailCards > owner.jailCards.length) return `${owner.name} does not have ${jailCards} Get Out of Jail Free card(s).`;
  for (const i of properties) {
    const sp = ownableAt(i);
    if (!sp) return 'Invalid property in trade.';
    if (s.properties[sp.index]?.owner !== owner.id) return `${owner.name} does not own ${sp.name}.`;
    if (!isTradeable(s, owner.id, sp.index)) return `${sp.name} cannot be traded (buildings in its group, or a pending mortgage decision).`;
  }
  return null;
}

function sideIsEmpty(side: TradeOfferSide): boolean {
  return side.cash === 0 && side.jailCards === 0 && side.properties.length === 0;
}

/** Validates the trade content against the current state (used on propose, on accept and after every action). */
export function tradeContentError(s: GameStateView, from: PlayerId, to: unknown, give: unknown, receive: unknown): Check {
  if (!s.rules.tradingEnabled) return 'Trading is disabled.';
  const a = findPlayer(s, from);
  const b = typeof to === 'string' ? findPlayer(s, to) : undefined;
  if (!a || a.bankrupt) return 'Invalid trade proposer.';
  if (!b || b.bankrupt) return 'Choose an active player to trade with.';
  if (a.id === b.id) return 'You cannot trade with yourself.';
  const err = sideError(s, a, give, 'offer') ?? sideError(s, b, receive, 'request');
  if (err) return err;
  if (sideIsEmpty(give as TradeOfferSide) && sideIsEmpty(receive as TradeOfferSide)) return 'The trade is empty.';
  return null;
}

export function checkProposeTrade(s: GameStateView, id: PlayerId, to: unknown, give: unknown, receive: unknown): Check {
  if (!s.rules.tradingEnabled) return 'Trading is disabled.';
  return manageError(s, id, 'propose') ?? tradeContentError(s, id, to, give, receive);
}

function openTrade(s: GameStateView, tradeId: unknown) {
  return s.trades.find((t) => t.id === tradeId && t.status === 'open');
}

export function checkRespondTrade(s: GameStateView, id: PlayerId, tradeId: unknown): Check {
  const err = manageError(s, id, 'respond');
  if (err) return err;
  const t = openTrade(s, tradeId);
  if (!t || t.to !== id) return 'There is no open trade for you with that id.';
  return null;
}

export function checkAcceptTrade(s: GameStateView, id: PlayerId, tradeId: unknown): Check {
  const err = checkRespondTrade(s, id, tradeId);
  if (err) return err;
  const t = openTrade(s, tradeId);
  return t ? tradeContentError(s, t.from, t.to, t.give, t.receive) : 'Unknown trade.';
}

export function checkCancelTrade(s: GameStateView, id: PlayerId, tradeId: unknown): Check {
  const err = manageError(s, id, 'cancel');
  if (err) return err;
  const t = openTrade(s, tradeId);
  if (!t || t.from !== id) return 'You have no open trade with that id.';
  return null;
}
