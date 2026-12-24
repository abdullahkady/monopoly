import { describe, expect, it } from 'vitest';
import { BOARD_SIZE, spacePlacement, spaceRect, SPACE_PLACEMENTS, tokenPoint, walkPath } from '../boardLayout';

describe('spacePlacement', () => {
  it('puts the corners where a classic board has them', () => {
    expect(spacePlacement(0)).toMatchObject({ row: 10, col: 10, corner: true, side: 'bottom' });
    expect(spacePlacement(10)).toMatchObject({ row: 10, col: 0, corner: true });
    expect(spacePlacement(20)).toMatchObject({ row: 0, col: 0, corner: true });
    expect(spacePlacement(30)).toMatchObject({ row: 0, col: 10, corner: true });
  });

  it('walks each side in the right direction with content facing the centre', () => {
    expect(spacePlacement(1)).toMatchObject({ row: 10, col: 9, side: 'bottom', rotation: 0 });
    expect(spacePlacement(11)).toMatchObject({ row: 9, col: 0, side: 'left', rotation: 90 });
    expect(spacePlacement(21)).toMatchObject({ row: 0, col: 1, side: 'top', rotation: 180 });
    expect(spacePlacement(39)).toMatchObject({ row: 9, col: 10, side: 'right', rotation: 270 });
  });

  it('gives 1-based grid lines', () => {
    expect(spacePlacement(0)).toMatchObject({ gridRow: 11, gridColumn: 11 });
    expect(spacePlacement(20)).toMatchObject({ gridRow: 1, gridColumn: 1 });
  });

  it('maps all 40 spaces to distinct perimeter cells', () => {
    const cells = new Set(SPACE_PLACEMENTS.map((p) => `${p.row},${p.col}`));
    expect(cells.size).toBe(BOARD_SIZE);
    for (const p of SPACE_PLACEMENTS) {
      expect(p.row === 0 || p.row === 10 || p.col === 0 || p.col === 10).toBe(true);
    }
  });

  it('wraps out-of-range indices', () => {
    expect(spacePlacement(40).index).toBe(0);
    expect(spacePlacement(-1).index).toBe(39);
  });
});

describe('spaceRect', () => {
  it('tiles the board edge exactly', () => {
    const go = spaceRect(0);
    expect(go.x + go.w).toBeCloseTo(100);
    expect(go.y + go.h).toBeCloseTo(100);
    const parking = spaceRect(20);
    expect(parking.x).toBeCloseTo(0);
    expect(parking.y).toBeCloseTo(0);
    // The bottom row spans the full width.
    const width = Array.from({ length: 11 }, (_, i) => spaceRect(i).w).reduce((a, b) => a + b, 0);
    expect(width).toBeCloseTo(100);
  });
});

describe('tokenPoint', () => {
  const inside = (i: number, slot = 0, count = 1, inJail = false) => {
    const r = spaceRect(i);
    const p = tokenPoint(i, slot, count, { inJail });
    return p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
  };

  it('keeps tokens inside their space', () => {
    for (let i = 0; i < BOARD_SIZE; i++) {
      for (let n = 1; n <= 4; n++) for (let s = 0; s < n; s++) expect(inside(i, s, n)).toBe(true);
    }
  });

  it('separates tokens sharing a space', () => {
    const a = tokenPoint(5, 0, 2);
    const b = tokenPoint(5, 1, 2);
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1);
  });

  it('puts jailed tokens in a different spot than visitors', () => {
    const jailed = tokenPoint(10, 0, 1, { inJail: true });
    const visiting = tokenPoint(10, 0, 1);
    expect(jailed).not.toEqual(visiting);
    expect(inside(10, 0, 1, true)).toBe(true);
  });
});

describe('walkPath', () => {
  it('walks clockwise through GO', () => {
    expect(walkPath(37, 2)).toEqual([38, 39, 0, 1, 2]);
  });

  it('walks backwards', () => {
    expect(walkPath(7, 4, true)).toEqual([6, 5, 4]);
  });

  it('is empty when not moving', () => {
    expect(walkPath(12, 12)).toEqual([]);
  });
});
