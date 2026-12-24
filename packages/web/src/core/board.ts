import {
  BOARD,
  COLOR_GROUPS,
  isOwnable,
  type ColorGroup,
  type GameStateView,
  type OwnableSpace,
  type PlayerId,
  type PropertyState,
  type Space,
  type SpaceIndex,
} from '@monopoly/engine';
import { BOARD_COLORS, GROUP_COLORS, GROUP_LABELS, GROUP_ORDER } from './colors';

export { BOARD, COLOR_GROUPS, isOwnable };

/** Rent for owning 1-4 railroads. */
export const RAILROAD_RENTS = [25, 50, 100, 200] as const;
/** Dice multiplier for owning 1 or 2 utilities. */
export const UTILITY_MULTIPLIERS = [4, 10] as const;

/** Compact labels for narrow boards (phones). Indexed by space. */
export const SPACE_SHORT_NAMES: readonly string[] = [
  'GO', 'Medit.', 'Chest', 'Baltic', 'Tax', 'Reading', 'Oriental', 'Chance', 'Vermont', 'Conn.',
  'Jail', 'St. Ch.', 'Electric', 'States', 'Virginia', 'Penn RR', 'St. J.', 'Chest', 'Tenn.', 'N.Y.',
  'Parking', 'Kent.', 'Chance', 'Indiana', 'Illinois', 'B&O', 'Atlantic', 'Ventnor', 'Water', 'Marvin',
  'To Jail', 'Pacific', 'N. Car.', 'Chest', 'Penn.', 'Short L.', 'Chance', 'Park Pl.', 'Lux Tax', 'Bdwalk',
];

export function getSpaceSafe(index: SpaceIndex): Space | undefined {
  return BOARD[index];
}

export function spaceName(index: SpaceIndex): string {
  return BOARD[index]?.name ?? `Space ${index}`;
}

export function spaceShortName(index: SpaceIndex): string {
  return SPACE_SHORT_NAMES[index] ?? spaceName(index);
}

/** Colour-band colour for a space (streets only), else null. */
export function spaceBandColor(space: Space): string | null {
  return space.kind === 'street' ? GROUP_COLORS[space.group] : null;
}

/** Accent colour for any space (band colour, or the card colour for Chance / Community Chest). */
export function spaceAccentColor(space: Space): string | null {
  if (space.kind === 'street') return GROUP_COLORS[space.group];
  if (space.kind === 'chance') return BOARD_COLORS.chance;
  if (space.kind === 'communityChest') return BOARD_COLORS.communityChest;
  return null;
}

export function ownableSpace(index: SpaceIndex): OwnableSpace | null {
  const s = BOARD[index];
  return s && isOwnable(s) ? s : null;
}

export function propertyState(view: GameStateView, index: SpaceIndex): PropertyState | null {
  return view.properties[index] ?? null;
}

export type PropertyGroupKey = ColorGroup | 'railroad' | 'utility';

export interface PropertyGroupView {
  key: PropertyGroupKey;
  label: string;
  color: string;
  /** All spaces of the group on the board (so themes can show "2 of 3"). */
  total: number;
  spaces: { index: SpaceIndex; space: OwnableSpace; state: PropertyState }[];
}

const RAILROADS = [5, 15, 25, 35];
const UTILITIES = [12, 28];

export function groupSpaces(key: PropertyGroupKey): SpaceIndex[] {
  if (key === 'railroad') return RAILROADS;
  if (key === 'utility') return UTILITIES;
  return COLOR_GROUPS[key];
}

export function groupKeyOf(space: OwnableSpace): PropertyGroupKey {
  return space.kind === 'street' ? space.group : space.kind;
}

export const PROPERTY_GROUP_ORDER: PropertyGroupKey[] = [...GROUP_ORDER, 'railroad', 'utility'];

export function groupLabel(key: PropertyGroupKey): string {
  if (key === 'railroad') return 'Railroads';
  if (key === 'utility') return 'Utilities';
  return GROUP_LABELS[key];
}

export function groupColor(key: PropertyGroupKey): string {
  if (key === 'railroad') return '#2b2b2b';
  if (key === 'utility') return '#8a8f98';
  return GROUP_COLORS[key];
}

/** A player's properties grouped by colour group (board order), omitting empty groups. */
export function propertiesByGroup(view: GameStateView, player: PlayerId): PropertyGroupView[] {
  const result: PropertyGroupView[] = [];
  for (const key of PROPERTY_GROUP_ORDER) {
    const all = groupSpaces(key);
    const spaces = all.flatMap((index) => {
      const state = view.properties[index];
      const space = ownableSpace(index);
      return state && space && state.owner === player ? [{ index, space, state }] : [];
    });
    if (spaces.length) result.push({ key, label: groupLabel(key), color: groupColor(key), total: all.length, spaces });
  }
  return result;
}

export function ownedSpaces(view: GameStateView, player: PlayerId): SpaceIndex[] {
  return Object.entries(view.properties)
    .filter(([, s]) => s.owner === player)
    .map(([i]) => Number(i))
    .sort((a, b) => a - b);
}

/** Cost to lift a mortgage: mortgage value + interest rounded up (same rounding as the engine). */
export function unmortgageCost(view: GameStateView, index: SpaceIndex): number {
  const s = ownableSpace(index);
  if (!s) return 0;
  return s.mortgage + Math.ceil(s.mortgage * view.rules.mortgageInterestRate - 1e-9);
}

/** Interest due now when receiving a mortgaged property (mortgageTransferFee rule). */
export function mortgageInterest(view: GameStateView, index: SpaceIndex): number {
  const s = ownableSpace(index);
  return s ? Math.ceil(s.mortgage * view.rules.mortgageInterestRate - 1e-9) : 0;
}

export function buildingSellValue(view: GameStateView, index: SpaceIndex): number {
  const s = BOARD[index];
  return s?.kind === 'street' ? Math.floor(s.houseCost * view.rules.buildingSellRatio + 1e-9) : 0;
}

/** Houses/hotels currently on the board, for "bank has N houses left". */
export function bankBuildings(view: GameStateView): { houses: number; hotels: number } {
  return view.bank;
}
