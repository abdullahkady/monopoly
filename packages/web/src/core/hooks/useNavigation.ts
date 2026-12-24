import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import type { RoomCode } from '@monopoly/protocol';

export interface AppNavigation {
  goHome(): void;
  goToRoom(code: RoomCode): void;
  /** Absolute share link for a room. */
  roomUrl(code: RoomCode): string;
}

export function roomUrl(code: RoomCode): string {
  const origin = typeof location === 'undefined' ? '' : location.origin;
  return `${origin}/room/${code}`;
}

/** Routing helpers so themes don't hard-code paths. */
export function useAppNavigation(): AppNavigation {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      goHome: () => navigate('/'),
      goToRoom: (code) => navigate(`/room/${code}`),
      roomUrl,
    }),
    [navigate],
  );
}
