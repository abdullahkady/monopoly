import { useCallback, useLayoutEffect, useRef, type MouseEvent } from 'react';

/** Two taps closer together than this are one double-tap. */
export const DOUBLE_TAP_MS = 250;

/**
 * True for the second tap of a double-tap whose first tap changed the layout: the content moved
 * between the two taps, so the second one was aimed at whatever used to be under the finger.
 * Taps on freshly shown buttons, or further apart than a double-tap, are never stray.
 */
export function isStrayTap(t: { now: number; previousTap: number; layoutChangedAt: number }, ms = DOUBLE_TAP_MS): boolean {
  const { now, previousTap, layoutChangedAt } = t;
  return previousTap <= layoutChangedAt && layoutChangedAt <= now && now - previousTap < ms;
}

/**
 * Click guard for a container whose content changes under the user's finger (e.g. the action bar after
 * "End turn" or "Roll dice"). Spread the returned handler on the container; `layoutKey` should change
 * whenever the buttons inside move. Clicks in portals (dialogs opened from inside) are not affected.
 */
export function useTapGuard(layoutKey: string, ms = DOUBLE_TAP_MS): { onClickCapture(e: MouseEvent<HTMLElement>): void } {
  const changedAt = useRef(Number.NEGATIVE_INFINITY);
  const lastKey = useRef(layoutKey);
  const previousTap = useRef(Number.NEGATIVE_INFINITY);

  useLayoutEffect(() => {
    if (lastKey.current === layoutKey) return;
    lastKey.current = layoutKey;
    changedAt.current = performance.now();
  }, [layoutKey]);

  const onClickCapture = useCallback(
    (e: MouseEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.target as Node)) return;
      const now = performance.now();
      const stray = isStrayTap({ now, previousTap: previousTap.current, layoutChangedAt: changedAt.current }, ms);
      previousTap.current = now;
      if (stray) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    [ms],
  );
  return { onClickCapture };
}
