import {
  BOARD,
  calculateRent,
  netWorth,
  ownsFullGroup,
  type DebtState,
  type GameStateView,
  type OwnableSpace,
  type Player,
  type PlayerId,
  type SpaceIndex,
} from '@monopoly/engine';
import { buildingSellValue, ownableSpace, ownedSpaces } from './board';

export { calculateRent, netWorth, ownsFullGroup };

export interface Standing {
  player: Player;
  netWorth: number;
  rank: number;
}

/** Winner first, then players still in by net worth, then bankrupt players. */
export function standings(view: GameStateView): Standing[] {
  const rows = view.players.map((player) => ({ player, netWorth: player.bankrupt ? 0 : netWorth(view, player.id) }));
  rows.sort((a, b) => {
    if (a.player.id === view.winner) return -1;
    if (b.player.id === view.winner) return 1;
    if (a.player.bankrupt !== b.player.bankrupt) return a.player.bankrupt ? 1 : -1;
    return b.netWorth - a.netWorth;
  });
  return rows.map((r, i) => ({ ...r, rank: i + 1 }));
}

/** Cash a player could raise right now by selling every building and mortgaging every lot. */
export function raisableCash(view: GameStateView, player: PlayerId): number {
  let total = 0;
  for (const index of ownedSpaces(view, player)) {
    const state = view.properties[index]!;
    const space = ownableSpace(index);
    if (!space) continue;
    total += state.houses * buildingSellValue(view, index);
    if (!state.mortgaged) total += space.mortgage;
  }
  return total;
}

export interface DebtGuidance {
  debt: DebtState;
  creditor: Player | null;
  cash: number;
  /** How much more cash is needed before PAY_DEBT is possible (0 = can pay now). */
  shortfall: number;
  /** Upper bound of what selling/mortgaging everything would raise. */
  raisable: number;
  /** Even liquidating everything won't cover it. */
  hopeless: boolean;
}

/** "You owe $X to Y — raise $Z" for the player's active debt, or null. */
export function debtGuidance(view: GameStateView, player: PlayerId): DebtGuidance | null {
  const debt = view.debts[0];
  if (!debt || debt.debtor !== player) return null;
  const me = view.players.find((p) => p.id === player);
  if (!me) return null;
  const shortfall = Math.max(0, debt.amount - me.cash);
  const raisable = raisableCash(view, player);
  return {
    debt,
    creditor: view.players.find((p) => p.id === debt.creditor) ?? null,
    cash: me.cash,
    shortfall,
    raisable,
    hopeless: shortfall > raisable,
  };
}

/** The property the current player may buy (phase awaiting-buy), or null. */
export function propertyOnOffer(view: GameStateView): { index: SpaceIndex; space: OwnableSpace } | null {
  if (view.phase !== 'awaiting-buy') return null;
  const p = view.players[view.currentPlayerIndex];
  const space = p ? ownableSpace(p.position) : null;
  return p && space ? { index: p.position, space } : null;
}

/**
 * Rent someone landing on `index` would pay now, or null when unowned/mortgaged.
 * Utilities depend on the dice, so for them this returns the multiplier instead (see `utilityMultiplier`).
 */
export function currentRent(view: GameStateView, index: SpaceIndex): number | null {
  const state = view.properties[index];
  if (!state?.owner || state.mortgaged) return null;
  if (BOARD[index]?.kind === 'utility') return null;
  return calculateRent(view, index, 7);
}

export function utilityMultiplier(view: GameStateView, index: SpaceIndex): number | null {
  const state = view.properties[index];
  if (!state?.owner || state.mortgaged || BOARD[index]?.kind !== 'utility') return null;
  return calculateRent(view, index, 1);
}

export function playerById(view: GameStateView, id: PlayerId | null | undefined): Player | null {
  return view.players.find((p) => p.id === id) ?? null;
}

/** Players still in the game. */
export function activePlayers(view: GameStateView): Player[] {
  return view.players.filter((p) => !p.bankrupt);
}
