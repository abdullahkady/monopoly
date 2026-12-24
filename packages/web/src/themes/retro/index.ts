import type { ThemeDefinition } from '../../core';
import { GameScreen } from './game/GameScreen';
import { HomeScreen } from './home/HomeScreen';
import { LobbyScreen } from './lobby/LobbyScreen';

const retro: ThemeDefinition = {
  id: 'retro',
  name: 'Retro',
  description: 'The classic boxed-game look: mint board, title deeds, paper money.',
  HomeScreen,
  LobbyScreen,
  GameScreen,
};

export default retro;
