import { COLOR_GROUPS, OWNABLE_INDICES, ownableAt, streetAt } from '../board.js';
import { getLegalActions, getPlayersToAct } from '../legal.js';
import { buildingRefund, findPlayer, mortgageInterest, ownsFullGroup, unmortgageCost } from '../selectors.js';
import type { GameAction, GameStateView, LegalActions, Player, PlayerId, SpaceIndex, TradeOffer } from '../types.js';

/** Cash the bot tries to keep after buying or bidding. */
const RESERVE = 150;
/** Cash the bot keeps after building. */
const BUILD_RESERVE = 200;
/** Cash left after lifting a mortgage for the bot to bother doing it. */
const RICH = 600;
/** With this few unowned properties left the bot prefers staying in jail (safe from rent). */
const LATE_GAME_UNOWNED = 6;

type Owners = Map<SpaceIndex, PlayerId | null>;

function ownersOf(state: GameStateView): Owners {
  return new Map(OWNABLE_INDICES.map((i) => [i, state.properties[i]?.owner ?? null]));
}

/** True if `player` would own the whole colour group of `space` given the owner map. */
function completesGroup(owners: Owners, player: PlayerId, space: SpaceIndex): boolean {
  const sp = streetAt(space);
  if (!sp) return false;
  return COLOR_GROUPS[sp.group].every((i) => i === space || owners.get(i) === player);
}

function fullGroups(owners: Owners, player: PlayerId): Set<string> {
  const out = new Set<string>();
  for (const [group, lots] of Object.entries(COLOR_GROUPS)) {
    if (lots.every((i) => owners.get(i) === player)) out.add(group);
  }
  return out;
}

function inMonopoly(state: GameStateView, player: PlayerId, space: SpaceIndex): boolean {
  const sp = streetAt(space);
  return !!sp && ownsFullGroup(state, player, sp.group);
}

/** Everything the player could still raise by selling all buildings and mortgaging everything. */
function maxRaisable(state: GameStateView, me: Player): number {
  let total = me.cash;
  for (const i of OWNABLE_INDICES) {
    const prop = state.properties[i];
    const sp = ownableAt(i);
    if (!prop || !sp || prop.owner !== me.id) continue;
    if (!prop.mortgaged) total += sp.mortgage;
    if (sp.kind === 'street') total += prop.houses * buildingRefund(state, sp.houseCost);
  }
  return total;
}

function evaluateTrade(state: GameStateView, me: Player, t: TradeOffer): boolean {
  const owners = ownersOf(state);
  const valueOf = (i: SpaceIndex): number => {
    const sp = ownableAt(i);
    const prop = state.properties[i];
    if (!sp || !prop) return 0;
    return prop.mortgaged ? sp.price - sp.mortgage - mortgageInterest(state, sp.mortgage) * 2 : sp.price;
  };
  const gain = t.give.cash + t.give.jailCards * 50 + t.give.properties.reduce((sum, i) => sum + valueOf(i), 0);
  const loss = t.receive.cash + t.receive.jailCards * 50 + t.receive.properties.reduce((sum, i) => sum + valueOf(i), 0);

  const before = { mine: fullGroups(owners, me.id), theirs: fullGroups(owners, t.from) };
  const after = new Map(owners);
  for (const i of t.give.properties) after.set(i, me.id);
  for (const i of t.receive.properties) after.set(i, t.from);
  const theirsAfter = fullGroups(after, t.from);
  const mineAfter = fullGroups(after, me.id);
  if ([...theirsAfter].some((g) => !before.theirs.has(g))) return false;
  if ([...before.mine].some((g) => !mineAfter.has(g))) return false;
  const bonus = [...mineAfter].filter((g) => !before.mine.has(g)).length * 300;
  return gain + bonus >= loss * 1.25 + 25;
}

function auctionAction(state: GameStateView, me: Player, la: LegalActions): GameAction {
  const a = state.auction;
  const sp = a ? ownableAt(a.space) : null;
  if (!a || !sp || la.auctionMinBid === null) return { type: 'AUCTION_PASS' };
  const completes = completesGroup(ownersOf(state), me.id, sp.index);
  const value = completes ? Math.floor(sp.price * 1.5) : sp.price;
  const limit = Math.min(value, me.cash - (completes ? 50 : RESERVE));
  if (la.auctionMinBid > limit) return { type: 'AUCTION_PASS' };
  const target = a.highestBid === 0 ? Math.floor(sp.price / 2) : a.highestBid + 10;
  const amount = Math.max(la.auctionMinBid, Math.min(limit, target));
  return { type: 'AUCTION_BID', amount };
}

function debtAction(state: GameStateView, me: Player, la: LegalActions): GameAction {
  if (la.canPayDebt) return { type: 'PAY_DEBT' };
  const debt = state.debts[0];
  if (!debt || maxRaisable(state, me) < debt.amount) return { type: 'DECLARE_BANKRUPTCY' };
  const byPrice = (x: SpaceIndex, y: SpaceIndex) => (ownableAt(x)?.price ?? 0) - (ownableAt(y)?.price ?? 0);
  // Cheapest impact first: lone properties, then buildings, then monopoly lots.
  const lone = la.mortgageable.filter((i) => !inMonopoly(state, me.id, i)).sort(byPrice);
  if (lone[0] !== undefined) return { type: 'MORTGAGE', space: lone[0] };
  const sell = [...la.sellable].sort(
    (x, y) => (streetAt(x)?.houseCost ?? 0) - (streetAt(y)?.houseCost ?? 0) || x - y,
  )[0];
  if (sell !== undefined) return { type: 'SELL_HOUSE', space: sell };
  const any = [...la.mortgageable].sort(byPrice)[0];
  if (any !== undefined) return { type: 'MORTGAGE', space: any };
  return { type: 'DECLARE_BANKRUPTCY' };
}

/** Optional improvements on the bot's own turn: lift mortgages when rich, build with a cash cushion. */
function managementAction(state: GameStateView, me: Player, la: LegalActions): GameAction | null {
  if (!la.isCurrentPlayer) return null;
  const lift = la.unmortgageable
    .map((i) => ({ i, cost: unmortgageCost(state, ownableAt(i)?.mortgage ?? 0) }))
    .filter(({ cost }) => me.cash - cost >= RICH)
    .sort((x, y) => Number(inMonopoly(state, me.id, y.i)) - Number(inMonopoly(state, me.id, x.i)) || x.cost - y.cost)[0];
  if (lift) return { type: 'UNMORTGAGE', space: lift.i };
  const build = la.buildable
    .filter((i) => me.cash - (streetAt(i)?.houseCost ?? Infinity) >= BUILD_RESERVE)
    .sort((x, y) => (state.properties[x]?.houses ?? 0) - (state.properties[y]?.houses ?? 0) || y - x)[0];
  if (build !== undefined) return { type: 'BUILD_HOUSE', space: build };
  return null;
}

function fallback(la: LegalActions): GameAction | null {
  if (la.mortgageDecisions[0] !== undefined) {
    return { type: 'RESOLVE_MORTGAGED_PROPERTY', space: la.mortgageDecisions[0], unmortgage: false };
  }
  if (la.canAuctionPass) return { type: 'AUCTION_PASS' };
  if (la.canPayDebt) return { type: 'PAY_DEBT' };
  if (la.canDeclareBankruptcy) return { type: 'DECLARE_BANKRUPTCY' };
  if (la.canDecline) return { type: 'DECLINE_PROPERTY' };
  if (la.canChooseIncomeTax) return { type: 'CHOOSE_INCOME_TAX', option: 'flat' };
  if (la.canRoll) return { type: 'ROLL_DICE' };
  if (la.canEndTurn) return { type: 'END_TURN' };
  return null;
}

/**
 * Deterministic, simple bot. Returns a legal action whenever the game waits on `player`; otherwise only
 * answers open trades addressed to it (or returns null). Reads public state only.
 */
export function chooseBotAction(state: GameStateView, player: PlayerId): GameAction | null {
  const me = findPlayer(state, player);
  if (!me || me.bankrupt || state.phase === 'game-over') return null;
  const la = getLegalActions(state, player);

  const tradeId = la.tradesToRespond[0];
  const trade = tradeId !== undefined ? state.trades.find((t) => t.id === tradeId) : undefined;
  if (trade) {
    return evaluateTrade(state, me, trade)
      ? { type: 'ACCEPT_TRADE', tradeId: trade.id }
      : { type: 'REJECT_TRADE', tradeId: trade.id };
  }
  if (!getPlayersToAct(state).includes(player)) return null;

  const decision = la.mortgageDecisions[0];
  if (decision !== undefined) {
    const cost = unmortgageCost(state, ownableAt(decision)?.mortgage ?? 0);
    return { type: 'RESOLVE_MORTGAGED_PROPERTY', space: decision, unmortgage: me.cash - cost >= RICH };
  }

  switch (state.phase) {
    case 'auction':
      if (la.canAuctionPass) return auctionAction(state, me, la);
      break;
    case 'awaiting-debt':
      if (la.canDeclareBankruptcy) return debtAction(state, me, la);
      break;
    case 'awaiting-buy': {
      const sp = ownableAt(me.position);
      if (la.canBuy && sp) {
        const completes = completesGroup(ownersOf(state), me.id, sp.index);
        if (completes || me.cash - sp.price >= RESERVE) return { type: 'BUY_PROPERTY' };
      }
      break;
    }
    case 'awaiting-tax-choice': {
      const c = la.canChooseIncomeTax;
      if (c) return { type: 'CHOOSE_INCOME_TAX', option: c.percent < c.flat ? 'percent' : 'flat' };
      break;
    }
    case 'pre-roll':
    case 'post-roll': {
      const manage = managementAction(state, me, la);
      if (manage) return manage;
      if (state.phase === 'pre-roll' && me.inJail) {
        const unowned = OWNABLE_INDICES.filter((i) => state.properties[i]?.owner === null).length;
        if (unowned > LATE_GAME_UNOWNED) {
          if (la.canUseJailCard) return { type: 'USE_JAIL_CARD' };
          if (la.canPayJailFine && me.cash - state.rules.jailFine >= RESERVE) return { type: 'PAY_JAIL_FINE' };
        }
      }
      break;
    }
  }
  return fallback(la);
}
