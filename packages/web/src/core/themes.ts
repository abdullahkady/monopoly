import type { ThemeId } from './theme';

export interface ThemeChoice {
  id: ThemeId;
  name: string;
  description: string;
}

/** Metadata for the theme switcher, available without loading any theme chunk. */
export const THEME_CHOICES: ThemeChoice[] = [
  { id: 'modern', name: 'Modern', description: 'Clean, bright and smooth — light & dark.' },
  { id: 'retro', name: 'Retro', description: 'The classic boxed-game look.' },
];
