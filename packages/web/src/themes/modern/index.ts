import type { ThemeDefinition } from '../../core';
import { GameScreen } from './game/GameScreen';
import { HomeScreen } from './home/HomeScreen';
import { LobbyScreen } from './lobby/LobbyScreen';

const modern: ThemeDefinition = {
  id: 'modern',
  name: 'Modern',
  description: 'Clean, mobile-first board with light and dark modes.',
  HomeScreen,
  LobbyScreen,
  GameScreen,
};

export default modern;
