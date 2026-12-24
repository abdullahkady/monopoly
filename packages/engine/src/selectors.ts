import { BOARD, COLOR_GROUPS, RAILROADS, UTILITIES, isOwnable } from './board.js';
import type { ColorGroup, GameStateView, Player, PlayerId, SpaceIndex } from './types.js';

export function findPlayer(state: GameStateView, id: PlayerId): Player | undefined {
  return state.players.find((p) => p.id === id);
}

export function ownerOf(state: GameStateView, space: SpaceIndex): PlayerId | null {
  return state.properties[space]?.owner ?? null;
}

export function ownsFullGroup(state: GameStateView, player: PlayerId, group: ColorGroup): boolean {
  return COLOR_GROUPS[group].every((i) => ownerOf(state, i) === player);
}

function countOwned(state: GameStateView, player: PlayerId, spaces: readonly SpaceIndex[]): number {
  return spaces.filter((i) => ownerOf(state, i) === player).length;
}

/**
 * Rent owed by a player landing on `space` right now (no card multipliers). 0 when unowned, mortgaged, or the
 * owner is in jail and rules.collectRentInJail is off. Mortgaged lots still count towards full groups and
 * railroad/utility counts.
 */
export function calculateRent(state: GameStateView, space: SpaceIndex, diceTotal: number): number {
  const sp = BOARD[space];
  const prop = state.properties[space];
  if (!sp || !isOwnable(sp) || !prop || prop.owner === null || prop.mortgaged) return 0;
  const owner = findPlayer(state, prop.owner);
  if (!owner || owner.bankrupt) return 0;
  if (owner.inJail && !state.rules.collectRentInJail) return 0;

  switch (sp.kind) {
    case 'street': {
      if (prop.houses > 0) return sp.rent[Math.min(prop.houses, 5)] ?? 0;
      const doubled = state.rules.doubleRentOnUnimprovedMonopoly && ownsFullGroup(state, owner.id, sp.group);
      return sp.rent[0] * (doubled ? 2 : 1);
    }
    case 'railroad': {
      const n = countOwned(state, owner.id, RAILROADS);
      return 25 * 2 ** (n - 1);
    }
    case 'utility': {
      const n = countOwned(state, owner.id, UTILITIES);
      return (n >= 2 ? 10 : 4) * diceTotal;
    }
  }
}

/** Value of the buildings on a lot at build cost (a hotel counts as 5 houses). */
export function buildingValue(houses: number, houseCost: number): number {
  return houses * houseCost;
}

export function netWorth(state: GameStateView, player: PlayerId): number {
  const p = findPlayer(state, player);
  if (!p) return 0;
  let total = p.cash;
  for (const sp of BOARD) {
    if (!isOwnable(sp)) continue;
    const prop = state.properties[sp.index];
    if (!prop || prop.owner !== player) continue;
    total += prop.mortgaged ? sp.mortgage : sp.price;
    if (sp.kind === 'street') total += buildingValue(prop.houses, sp.houseCost);
  }
  return total;
}

/**
 * "Total worth" for the classic 10% Income Tax option: cash + PRINTED price of every property, mortgaged or
 * not + buildings at cost. Differs from netWorth, which values mortgaged property at its mortgage value.
 */
export function incomeTaxWorth(state: GameStateView, player: PlayerId): number {
  const p = findPlayer(state, player);
  if (!p) return 0;
  let total = p.cash;
  for (const sp of BOARD) {
    if (!isOwnable(sp)) continue;
    const prop = state.properties[sp.index];
    if (!prop || prop.owner !== player) continue;
    total += sp.price;
    if (sp.kind === 'street') total += buildingValue(prop.houses, sp.houseCost);
  }
  return total;
}

export function incomeTaxPercentAmount(state: GameStateView, player: PlayerId): number {
  return Math.floor((incomeTaxWorth(state, player) * state.rules.incomeTaxPercent) / 100);
}

/** Interest due on a mortgage, rounded up to the next whole dollar. */
export function mortgageInterest(state: GameStateView, mortgage: number): number {
  return Math.ceil(mortgage * state.rules.mortgageInterestRate - 1e-9);
}

export function unmortgageCost(state: GameStateView, mortgage: number): number {
  return mortgage + mortgageInterest(state, mortgage);
}

/** Refund for selling one building step (a house, or a hotel back down to 4 houses). */
export function buildingRefund(state: GameStateView, houseCost: number): number {
  return Math.floor(houseCost * state.rules.buildingSellRatio + 1e-9);
}

export function activePlayers(state: GameStateView): Player[] {
  return state.players.filter((p) => !p.bankrupt);
}

export function currentPlayer(state: GameStateView): Player | undefined {
  return state.players[state.currentPlayerIndex];
}

export function canOwnYet(state: GameStateView, p: Player): boolean {
  return !state.rules.noBuyingFirstLap || p.passedGoOnce;
}

export function countBuildings(state: GameStateView, player: PlayerId): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const [key, prop] of Object.entries(state.properties)) {
    if (prop.owner !== player || prop.houses === 0) continue;
    if (BOARD[Number(key)]?.kind !== 'street') continue;
    if (prop.houses === 5) hotels++;
    else houses += prop.houses;
  }
  return { houses, hotels };
}
