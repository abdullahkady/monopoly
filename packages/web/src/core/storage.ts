/** Tiny localStorage wrapper that never throws (private mode, quota, SSR/tests). */

const PREFIX = 'monopoly.';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readJson<T>(key: string, fallback: T): T {
  const raw = storage()?.getItem(PREFIX + key);
  if (raw == null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    if (value === undefined || value === null) storage()?.removeItem(PREFIX + key);
    else storage()?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: preferences just won't persist.
  }
}

export const STORAGE_KEYS = {
  auth: 'auth',
  displayName: 'displayName',
  recentRooms: 'recentRooms',
  theme: 'theme',
  colorScheme: 'colorScheme',
  heldSeats: 'heldSeats',
} as const;
