import { describe, expect, it } from 'vitest';
import { DOUBLE_TAP_MS, isStrayTap } from '../hooks/useTapGuard';

describe('isStrayTap', () => {
  it('blocks the second tap of a double-tap that straddles a layout change', () => {
    // Tap "End turn" at 1000, the bar changes at 1030, the second tap lands at 1120.
    expect(isStrayTap({ previousTap: 1000, layoutChangedAt: 1030, now: 1120 })).toBe(true);
  });

  it('allows a first tap on freshly shown buttons', () => {
    // The bot ended its turn at 1000 and "Roll dice" appeared; the last tap was long before.
    expect(isStrayTap({ previousTap: Number.NEGATIVE_INFINITY, layoutChangedAt: 1000, now: 1020 })).toBe(false);
    expect(isStrayTap({ previousTap: 200, layoutChangedAt: 1000, now: 1020 })).toBe(false);
  });

  it('allows deliberate taps slower than a double-tap', () => {
    expect(isStrayTap({ previousTap: 1000, layoutChangedAt: 1030, now: 1000 + DOUBLE_TAP_MS })).toBe(false);
  });

  it('allows repeated taps when nothing moved in between', () => {
    expect(isStrayTap({ previousTap: 1100, layoutChangedAt: 1030, now: 1200 })).toBe(false);
  });
});
