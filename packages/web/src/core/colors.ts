import type { ColorGroup } from '@monopoly/engine';

/** Classic US Monopoly colour-group hex values. */
export const GROUP_COLORS: Record<ColorGroup, string> = {
  brown: '#955436',
  lightBlue: '#aae0fa',
  pink: '#d93a96',
  orange: '#f7941d',
  red: '#ed1b24',
  yellow: '#fef200',
  green: '#1fb25a',
  darkBlue: '#0072bb',
};

export const GROUP_LABELS: Record<ColorGroup, string> = {
  brown: 'Brown',
  lightBlue: 'Light blue',
  pink: 'Pink',
  orange: 'Orange',
  red: 'Red',
  yellow: 'Yellow',
  green: 'Green',
  darkBlue: 'Dark blue',
};

/** Board order of the colour groups (GO → Boardwalk). */
export const GROUP_ORDER: ColorGroup[] = ['brown', 'lightBlue', 'pink', 'orange', 'red', 'yellow', 'green', 'darkBlue'];

/** Other classic board colours themes may want. */
export const BOARD_COLORS = {
  /** The pale green of the classic board. */
  board: '#cde6d0',
  chance: '#f7941d',
  communityChest: '#fef200',
  logoRed: '#ed1b24',
  houseGreen: '#1fb25a',
  hotelRed: '#ed1b24',
} as const;

/** Black or white, whichever reads better on `hex`. */
export function readableTextColor(hex: string): '#000000' | '#ffffff' {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m?.[1]) return '#000000';
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#000000' : '#ffffff';
}
