import { createContext, useContext, type ReactNode } from 'react';
import type { RoomCode } from '@monopoly/protocol';

const RoomCodeContext = createContext<RoomCode | null>(null);

/** Provided by the app shell around LobbyScreen / GameScreen (and by the dev mock). */
export function RoomCodeProvider({ code, children }: { code: RoomCode; children: ReactNode }) {
  return <RoomCodeContext.Provider value={code}>{children}</RoomCodeContext.Provider>;
}

/** The room code of the current route. Throws outside a room route. */
export function useRoomCode(): RoomCode {
  const code = useContext(RoomCodeContext);
  if (!code) throw new Error('useRoomCode() must be used inside a room route');
  return code;
}
