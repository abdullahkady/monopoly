import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { PlayerId, TradeOffer } from '@monopoly/engine';

/** Which sheet the game screen shows (only one at a time). */
export type GamePanel =
  | { kind: 'space'; index: number }
  | { kind: 'manage' }
  | { kind: 'trade'; partner?: PlayerId; counter?: TradeOffer }
  | { kind: 'trades' }
  | { kind: 'menu' }
  | { kind: 'auction' }
  | { kind: 'results' }
  | null;

export interface GameUi {
  code: string;
  panel: GamePanel;
  open(panel: GamePanel): void;
  close(): void;
}

const Ctx = createContext<GameUi | null>(null);

export function GameUiProvider({ code, children }: { code: string; children: ReactNode }) {
  const [panel, setPanel] = useState<GamePanel>(null);
  const value = useMemo(() => ({ code, panel, open: setPanel, close: () => setPanel(null) }), [code, panel]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGameUi(): GameUi {
  const ui = useContext(Ctx);
  if (!ui) throw new Error('useGameUi must be used inside GameUiProvider');
  return ui;
}
