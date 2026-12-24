// Placeholder until the retro theme exists: reuses the modern screens.
import type { ThemeDefinition } from '../../core';
import modern from '../modern';

const retro: ThemeDefinition = {
  ...modern,
  id: 'retro',
  name: 'Retro',
  description: 'The classic boxed-game look (coming soon — currently the modern theme).',
};

export default retro;
