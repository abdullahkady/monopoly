import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ThemeDefinition, ThemeId } from '../core';

type ThemeModule = { default: ThemeDefinition };

/** Each theme is its own chunk (JS + CSS), loaded only when selected. */
const LOADERS: Record<ThemeId, () => Promise<ThemeModule>> = {
  modern: () => import('./modern'),
  retro: () => import('./retro'),
};

export interface LazyTheme {
  id: ThemeId;
  HomeScreen: LazyExoticComponent<ComponentType>;
  LobbyScreen: LazyExoticComponent<ComponentType>;
  GameScreen: LazyExoticComponent<ComponentType>;
}

const cache = new Map<ThemeId, LazyTheme>();

export function getTheme(id: ThemeId): LazyTheme {
  let theme = cache.get(id);
  if (!theme) {
    const load = LOADERS[id] ?? LOADERS.modern;
    const screen = (key: 'HomeScreen' | 'LobbyScreen' | 'GameScreen') =>
      lazy(() => load().then((m) => ({ default: m.default[key] })));
    theme = { id, HomeScreen: screen('HomeScreen'), LobbyScreen: screen('LobbyScreen'), GameScreen: screen('GameScreen') };
    cache.set(id, theme);
  }
  return theme;
}

/** Start downloading a theme before it is needed (e.g. on hover in a theme switcher). */
export function preloadTheme(id: ThemeId): void {
  void LOADERS[id]?.();
}
