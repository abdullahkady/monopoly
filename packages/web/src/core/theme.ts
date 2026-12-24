import type { ComponentType } from 'react';

/**
 * A theme is purely presentational. All game logic, networking, and derived state
 * live in `src/core` and are consumed through its hooks (useRoom, useGame, useLegal,
 * useActions, useSession, ...). A theme must never import from another theme and must
 * never talk to the socket directly.
 *
 * The app shell (src/App.tsx) owns routing and picks the active theme from user settings
 * (persisted per device in localStorage), so each device can use a different theme in the same game.
 */
export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  description: string;
  /** Create a room, join by code, browse public rooms, resume recent rooms. Route: "/" */
  HomeScreen: ComponentType;
  /** Seats, tokens, bots, rule editor, share link, start. Route: "/room/:code" while status === 'lobby'. */
  LobbyScreen: ComponentType;
  /** Board, players, actions, dialogs, log, pause overlay, game over. Route: "/room/:code" while playing/finished. */
  GameScreen: ComponentType;
}

export type ThemeId = 'modern' | 'retro';
