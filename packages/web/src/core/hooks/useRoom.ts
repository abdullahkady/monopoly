import { useCallback, useEffect } from 'react';
import type { RoomCode, RoomMember, RoomSnapshot } from '@monopoly/protocol';
import { connect, isLocalRoom } from '../connection';
import { joinRoom } from '../roomApi';
import { useCoreStore } from '../store';

export type RoomStatus =
  /** No display name yet; ask for one (setDisplayName) and the join happens automatically. */
  | 'needs-name'
  | 'connecting'
  | 'joining'
  | 'ready'
  | 'error'
  /** The room was deleted or we were removed (see closedReason). */
  | 'closed';

export interface RoomView {
  code: RoomCode;
  room: RoomSnapshot | null;
  status: RoomStatus;
  error: string | null;
  closedReason: string | null;
  isHost: boolean;
  me: RoomMember | null;
  /** Retry a failed join. */
  retry(): void;
  /** A dev-mock room that lives in this browser. */
  isLocal: boolean;
}

/**
 * Subscribe to a room. Joins it as a member on mount and again after every reconnect.
 * Safe to call from several components: joins are de-duplicated per connection.
 * Unmounting does NOT leave the room (use useActions().leave for that).
 */
export function useRoom(code: RoomCode): RoomView {
  const room = useCoreStore((s) => s.rooms[code] ?? null);
  const join = useCoreStore((s) => s.joins[code]);
  const closedReason = useCoreStore((s) => s.closedRooms[code] ?? null);
  const connection = useCoreStore((s) => s.connection);
  const epoch = useCoreStore((s) => s.connectEpoch);
  const clientId = useCoreStore((s) => s.clientId);
  const hasName = useCoreStore((s) => s.displayName.trim().length > 0);
  const local = isLocalRoom(code);
  const needsName = !local && !hasName && !room;

  useEffect(() => {
    if (local || closedReason || needsName) return;
    connect();
    if (connection === 'connected') void joinRoom(code);
  }, [code, local, closedReason, needsName, connection, epoch]);

  const retry = useCallback(() => {
    useCoreStore.getState().setJoin(code, null);
    void joinRoom(code, { force: true });
  }, [code]);

  let status: RoomStatus;
  if (closedReason) status = 'closed';
  else if (local) status = room ? 'ready' : 'joining';
  else if (needsName) status = 'needs-name';
  else if (join?.status === 'error' && !room) status = 'error';
  else if (room) status = 'ready';
  else if (connection !== 'connected') status = 'connecting';
  else status = 'joining';

  return {
    code,
    room,
    status,
    error: join?.status === 'error' ? (join.error ?? 'Could not join the room.') : null,
    closedReason,
    isHost: !!room && !!clientId && room.hostClientId === clientId,
    me: room?.members.find((m) => m.clientId === clientId) ?? null,
    retry,
    isLocal: local,
  };
}
