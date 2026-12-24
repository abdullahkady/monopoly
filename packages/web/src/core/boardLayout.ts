/**
 * Geometry of the classic board on an 11x11 grid: GO bottom-right, Jail bottom-left,
 * Free Parking top-left, Go To Jail top-right; play runs clockwise (right-to-left along the bottom).
 * Pure functions with no engine dependency, so any theme (and tests) can use them.
 */

export type BoardSide = 'bottom' | 'left' | 'top' | 'right';

export interface SpacePlacement {
  index: number;
  /** 0-based row/column on the 11x11 grid (row 0 = top, col 0 = left). */
  row: number;
  col: number;
  /** 1-based CSS grid lines, ready for `grid-row` / `grid-column`. */
  gridRow: number;
  gridColumn: number;
  side: BoardSide;
  corner: boolean;
  /**
   * Clockwise rotation (deg) to apply to "portrait" space content (colour band on top) so the
   * band faces the centre of the board: bottom 0, left 90, top 180, right 270.
   */
  rotation: 0 | 90 | 180 | 270;
}

export const BOARD_SIZE = 40;
export const GRID_CELLS = 11;
/** Corner squares are this many times wider than a regular space (classic board ≈ 1.6). */
export const DEFAULT_CORNER_RATIO = 1.6;

export function spacePlacement(index: number): SpacePlacement {
  const i = ((index % BOARD_SIZE) + BOARD_SIZE) % BOARD_SIZE;
  let row: number;
  let col: number;
  let side: BoardSide;
  if (i <= 10) {
    row = 10;
    col = 10 - i;
    side = 'bottom';
  } else if (i < 20) {
    row = 10 - (i - 10);
    col = 0;
    side = 'left';
  } else if (i <= 30) {
    row = 0;
    col = i - 20;
    side = 'top';
  } else {
    row = i - 30;
    col = 10;
    side = 'right';
  }
  const corner = i % 10 === 0;
  // Corners take the rotation of the side they start.
  const rotation = ({ bottom: 0, left: 90, top: 180, right: 270 } as const)[side];
  return { index: i, row, col, gridRow: row + 1, gridColumn: col + 1, side, corner, rotation };
}

export const SPACE_PLACEMENTS: readonly SpacePlacement[] = Array.from({ length: BOARD_SIZE }, (_, i) => spacePlacement(i));

/** CSS `grid-template-columns`/`rows` value for the board. */
export function boardGridTemplate(cornerRatio = DEFAULT_CORNER_RATIO): string {
  return `${cornerRatio}fr repeat(9, 1fr) ${cornerRatio}fr`;
}

function trackStart(cell: number, cornerRatio: number): number {
  return cell === 0 ? 0 : cornerRatio + (cell - 1);
}

function trackSize(cell: number, cornerRatio: number): number {
  return cell === 0 || cell === GRID_CELLS - 1 ? cornerRatio : 1;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rectangle of a space in percent of the board's width/height (0-100). */
export function spaceRect(index: number, cornerRatio = DEFAULT_CORNER_RATIO): Rect {
  const { row, col } = spacePlacement(index);
  const total = 2 * cornerRatio + 9;
  const scale = 100 / total;
  return {
    x: trackStart(col, cornerRatio) * scale,
    y: trackStart(row, cornerRatio) * scale,
    w: trackSize(col, cornerRatio) * scale,
    h: trackSize(row, cornerRatio) * scale,
  };
}

/** Width of a regular (non-corner) space in percent of the board. Handy for sizing tokens. */
export function spaceUnit(cornerRatio = DEFAULT_CORNER_RATIO): number {
  return 100 / (2 * cornerRatio + 9);
}

export interface Point {
  x: number;
  y: number;
}

const OUTWARD: Record<BoardSide, Point> = {
  bottom: { x: 0, y: 1 },
  top: { x: 0, y: -1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/**
 * Centre point (percent of board) for token `slot` of `count` tokens sharing a space, arranged in a
 * small grid so they don't overlap. On Jail (10), `inJail` tokens sit in the cell, visitors on the edge.
 */
export function tokenPoint(
  index: number,
  slot = 0,
  count = 1,
  opts: { inJail?: boolean; cornerRatio?: number } = {},
): Point {
  const cornerRatio = opts.cornerRatio ?? DEFAULT_CORNER_RATIO;
  const p = spacePlacement(index);
  const r = spaceRect(index, cornerRatio);
  const unit = spaceUnit(cornerRatio);
  const gap = unit * 0.42;

  if (p.index === 10) {
    if (opts.inJail) {
      return cluster({ x: r.x + r.w * 0.6, y: r.y + r.h * 0.4 }, slot, count, 3, gap * 0.9);
    }
    // "Just visiting": along the bottom edge of the corner.
    const cols = Math.min(count, 4);
    const row = Math.floor(slot / cols);
    const colIdx = slot % cols;
    const span = r.w * 0.8;
    const step = cols > 1 ? span / (cols - 1) : 0;
    return { x: r.x + r.w * 0.12 + step * colIdx + (cols === 1 ? span / 2 - r.w * 0.02 : 0), y: r.y + r.h * 0.88 - row * gap };
  }

  const centre = { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  if (p.corner) return cluster(centre, slot, count, 3, gap);

  // Shift towards the outer edge, away from the colour band.
  const out = OUTWARD[p.side];
  const long = p.side === 'bottom' || p.side === 'top' ? r.h : r.w;
  const base = { x: centre.x + out.x * long * 0.1, y: centre.y + out.y * long * 0.1 };
  // Two tokens across the short axis, stacking along the long axis.
  const cols = Math.min(count, 2);
  const rows = Math.ceil(count / cols);
  const c = slot % cols;
  const rr = Math.floor(slot / cols);
  const across = (c - (cols - 1) / 2) * gap;
  const along = (rr - (rows - 1) / 2) * gap * 0.85;
  const shortAxis = p.side === 'bottom' || p.side === 'top' ? { x: 1, y: 0 } : { x: 0, y: 1 };
  const longAxis = { x: Math.abs(out.x), y: Math.abs(out.y) };
  return {
    x: base.x + shortAxis.x * across + longAxis.x * along,
    y: base.y + shortAxis.y * across + longAxis.y * along,
  };
}

function cluster(centre: Point, slot: number, count: number, maxCols: number, gap: number): Point {
  const cols = Math.min(count, maxCols);
  const rows = Math.ceil(count / cols);
  const c = slot % cols;
  const r = Math.floor(slot / cols);
  return { x: centre.x + (c - (cols - 1) / 2) * gap, y: centre.y + (r - (rows - 1) / 2) * gap };
}

/** Spaces walked from `from` to `to` (exclusive of `from`), clockwise, or anticlockwise when `backwards`. */
export function walkPath(from: number, to: number, backwards = false): number[] {
  const path: number[] = [];
  let cur = from;
  const step = backwards ? -1 : 1;
  for (let guard = 0; guard < BOARD_SIZE && cur !== to; guard++) {
    cur = (cur + step + BOARD_SIZE) % BOARD_SIZE;
    path.push(cur);
  }
  return path;
}
