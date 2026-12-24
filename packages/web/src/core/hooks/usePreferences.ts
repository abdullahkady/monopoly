import { useEffect, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { ThemeId } from '../theme';
import { useCoreStore, type ColorSchemePreference, type Notice, type RecentRoom } from '../store';
import { THEME_CHOICES, type ThemeChoice } from '../themes';

export interface ThemePreference {
  themeId: ThemeId;
  setThemeId(id: ThemeId): void;
  /** Every registered theme (id, name, description), for a theme switcher. */
  choices: ThemeChoice[];
}

/** Per-device theme choice (persisted). */
export function useThemePreference(): ThemePreference {
  const { themeId, setThemeId } = useCoreStore(useShallow((s) => ({ themeId: s.themeId, setThemeId: s.setThemeId })));
  return { themeId, setThemeId, choices: THEME_CHOICES };
}

export interface ColorSchemeView {
  preference: ColorSchemePreference;
  /** The scheme actually in effect after resolving 'system'. */
  resolved: 'light' | 'dark';
  setPreference(pref: ColorSchemePreference): void;
  /** Cycle light ↔ dark (pinning the opposite of what is shown now). */
  toggle(): void;
}

function systemPrefersDark(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Light/dark preference (persisted). The app shell mirrors `resolved` to <html data-scheme>. */
export function useColorScheme(): ColorSchemeView {
  const { preference, setPreference } = useCoreStore(
    useShallow((s) => ({ preference: s.colorScheme, setPreference: s.setColorScheme })),
  );
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemDark(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;
  return { preference, resolved, setPreference, toggle: () => setPreference(resolved === 'dark' ? 'light' : 'dark') };
}

/** True when the user asked the OS for reduced motion. */
export function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia === 'undefined') return;
    const mq = matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export interface RecentRoomsView {
  recent: RecentRoom[];
  remove(code: string): void;
}

/** Rooms this device visited (persisted), newest first, for "resume" on the home screen. */
export function useRecentRooms(): RecentRoomsView {
  return useCoreStore(useShallow((s) => ({ recent: s.recentRooms, remove: s.removeRecentRoom })));
}

export interface NoticesView {
  notices: Notice[];
  dismiss(id: number): void;
  push(notice: Omit<Notice, 'id'>, ttlMs?: number): number;
}

/** Toasts from the server (room:notice), failed actions and the app. They expire on their own. */
export function useNotices(): NoticesView {
  return useCoreStore(useShallow((s) => ({ notices: s.notices, dismiss: s.dismissNotice, push: s.pushNotice })));
}
