import { useMemo } from 'react';
import { getLegalActions, type LegalActions, type PlayerId } from '@monopoly/engine';
import type { RoomCode } from '@monopoly/protocol';
import { useCoreStore } from '../store';

/**
 * Everything `playerId` may do right now, computed locally with the engine on the public state.
 * Null outside a game, without a player, or while the room is paused (the server rejects actions then).
 */
export function useLegal(code: RoomCode, playerId: PlayerId | null | undefined): LegalActions | null {
  const game = useCoreStore((s) => s.rooms[code]?.game ?? null);
  const paused = useCoreStore((s) => !!s.rooms[code]?.paused);
  return useMemo(() => {
    if (!game || !playerId || paused) return null;
    if (!game.players.some((p) => p.id === playerId)) return null;
    return getLegalActions(game, playerId);
  }, [game, playerId, paused]);
}
