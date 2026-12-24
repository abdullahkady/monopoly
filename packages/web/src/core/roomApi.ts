import type { HouseRules } from '@monopoly/engine';
import type { Ack, RoomCode, RoomSummary } from '@monopoly/protocol';
import { connect, isLocalRoom, request } from './connection';
import { useCoreStore } from './store';

/** Name used when the player hasn't picked one yet. */
export function effectiveDisplayName(): string {
  return useCoreStore.getState().displayName.trim() || 'Player';
}

/**
 * Join (or re-join) a room as a member. Idempotent per connection: concurrent callers share the
 * in-flight request, and a reconnect (new epoch) triggers a fresh join.
 */
export async function joinRoom(code: RoomCode, opts: { force?: boolean } = {}): Promise<Ack<undefined>> {
  const store = useCoreStore.getState();
  if (isLocalRoom(code)) return { ok: true, data: undefined };
  const existing = store.joins[code];
  if (!opts.force && existing && existing.epoch === store.connectEpoch && existing.status !== 'error') {
    return { ok: true, data: undefined };
  }
  const epoch = store.connectEpoch;
  store.setJoin(code, { status: 'joining', epoch });
  const res = await request('room:join', { code, displayName: effectiveDisplayName() });
  const now = useCoreStore.getState();
  if (!res.ok) {
    now.setJoin(code, { status: 'error', error: res.error, epoch });
    return res;
  }
  now.applySnapshot(res.data, { absorb: true });
  now.setJoin(code, { status: 'joined', epoch });
  now.rememberRoom({ code, name: res.data.name, status: res.data.status });
  return { ok: true, data: undefined };
}

export interface CreateRoomParams {
  name: string;
  isPublic: boolean;
  rules?: Partial<HouseRules>;
}

export async function createRoom(params: CreateRoomParams): Promise<Ack<{ code: RoomCode }>> {
  connect();
  const res = await request('room:create', { ...params, displayName: effectiveDisplayName() });
  if (res.ok) useCoreStore.getState().rememberRoom({ code: res.data.code, name: params.name, status: 'lobby' });
  return res;
}

export function listRooms(): Promise<Ack<RoomSummary[]>> {
  connect();
  return request('room:list', {});
}

/** Leave for good: seats become vacant (or are removed in the lobby) and the room leaves "recent". */
export async function leaveRoom(code: RoomCode): Promise<Ack<undefined>> {
  const res = await request('room:leave', { code });
  if (res.ok) {
    const s = useCoreStore.getState();
    s.forgetRoom(code);
    s.removeRecentRoom(code);
  }
  return res;
}
