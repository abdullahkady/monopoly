import type {
  ColorGroup,
  OwnableSpace,
  RailroadSpace,
  Space,
  SpaceIndex,
  StreetSpace,
  UtilitySpace,
} from './types.js';

type Rent = StreetSpace['rent'];

function street(index: number, name: string, group: ColorGroup, price: number, rent: Rent, houseCost: number): StreetSpace {
  return { index, name, kind: 'street', group, price, rent, houseCost, mortgage: price / 2 };
}

function railroad(index: number, name: string): RailroadSpace {
  return { index, name, kind: 'railroad', price: 200, mortgage: 100 };
}

function utility(index: number, name: string): UtilitySpace {
  return { index, name, kind: 'utility', price: 150, mortgage: 75 };
}

/** Classic US board (Atlantic City names), index === position. */
export const BOARD: readonly Space[] = [
  { index: 0, name: 'GO', kind: 'go' },
  street(1, 'Mediterranean Avenue', 'brown', 60, [2, 10, 30, 90, 160, 250], 50),
  { index: 2, name: 'Community Chest', kind: 'communityChest' },
  street(3, 'Baltic Avenue', 'brown', 60, [4, 20, 60, 180, 320, 450], 50),
  { index: 4, name: 'Income Tax', kind: 'incomeTax' },
  railroad(5, 'Reading Railroad'),
  street(6, 'Oriental Avenue', 'lightBlue', 100, [6, 30, 90, 270, 400, 550], 50),
  { index: 7, name: 'Chance', kind: 'chance' },
  street(8, 'Vermont Avenue', 'lightBlue', 100, [6, 30, 90, 270, 400, 550], 50),
  street(9, 'Connecticut Avenue', 'lightBlue', 120, [8, 40, 100, 300, 450, 600], 50),
  { index: 10, name: 'Jail / Just Visiting', kind: 'jail' },
  street(11, 'St. Charles Place', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  utility(12, 'Electric Company'),
  street(13, 'States Avenue', 'pink', 140, [10, 50, 150, 450, 625, 750], 100),
  street(14, 'Virginia Avenue', 'pink', 160, [12, 60, 180, 500, 700, 900], 100),
  railroad(15, 'Pennsylvania Railroad'),
  street(16, 'St. James Place', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  { index: 17, name: 'Community Chest', kind: 'communityChest' },
  street(18, 'Tennessee Avenue', 'orange', 180, [14, 70, 200, 550, 750, 950], 100),
  street(19, 'New York Avenue', 'orange', 200, [16, 80, 220, 600, 800, 1000], 100),
  { index: 20, name: 'Free Parking', kind: 'freeParking' },
  street(21, 'Kentucky Avenue', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  { index: 22, name: 'Chance', kind: 'chance' },
  street(23, 'Indiana Avenue', 'red', 220, [18, 90, 250, 700, 875, 1050], 150),
  street(24, 'Illinois Avenue', 'red', 240, [20, 100, 300, 750, 925, 1100], 150),
  railroad(25, 'B. & O. Railroad'),
  street(26, 'Atlantic Avenue', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  street(27, 'Ventnor Avenue', 'yellow', 260, [22, 110, 330, 800, 975, 1150], 150),
  utility(28, 'Water Works'),
  street(29, 'Marvin Gardens', 'yellow', 280, [24, 120, 360, 850, 1025, 1200], 150),
  { index: 30, name: 'Go To Jail', kind: 'goToJail' },
  street(31, 'Pacific Avenue', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  street(32, 'North Carolina Avenue', 'green', 300, [26, 130, 390, 900, 1100, 1275], 200),
  { index: 33, name: 'Community Chest', kind: 'communityChest' },
  street(34, 'Pennsylvania Avenue', 'green', 320, [28, 150, 450, 1000, 1200, 1400], 200),
  railroad(35, 'Short Line'),
  { index: 36, name: 'Chance', kind: 'chance' },
  street(37, 'Park Place', 'darkBlue', 350, [35, 175, 500, 1100, 1300, 1500], 200),
  { index: 38, name: 'Luxury Tax', kind: 'luxuryTax' },
  street(39, 'Boardwalk', 'darkBlue', 400, [50, 200, 600, 1400, 1700, 2000], 200),
];

export const COLOR_GROUPS: Record<ColorGroup, SpaceIndex[]> = {
  brown: [1, 3],
  lightBlue: [6, 8, 9],
  pink: [11, 13, 14],
  orange: [16, 18, 19],
  red: [21, 23, 24],
  yellow: [26, 27, 29],
  green: [31, 32, 34],
  darkBlue: [37, 39],
};

export const RAILROADS: readonly SpaceIndex[] = [5, 15, 25, 35];
export const UTILITIES: readonly SpaceIndex[] = [12, 28];
export const JAIL_POSITION = 10;
export const BOARD_SIZE = 40;

export function isOwnable(space: Space): space is OwnableSpace {
  return space.kind === 'street' || space.kind === 'railroad' || space.kind === 'utility';
}

export function getSpace(index: SpaceIndex): Space {
  const space = BOARD[index];
  if (!space) throw new RangeError(`No board space at index ${index}`);
  return space;
}

export const OWNABLE_INDICES: readonly SpaceIndex[] = BOARD.filter(isOwnable).map((s) => s.index);

/** The ownable space at `index`, or null when the index is invalid or not ownable. Safe for untrusted input. */
export function ownableAt(index: unknown): OwnableSpace | null {
  if (typeof index !== 'number' || !Number.isInteger(index)) return null;
  const space = BOARD[index];
  return space && isOwnable(space) ? space : null;
}

export function streetAt(index: unknown): StreetSpace | null {
  const space = ownableAt(index);
  return space && space.kind === 'street' ? space : null;
}
