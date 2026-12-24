import { create } from 'zustand';
import type { GameEvent, PlayerId } from '@monopoly/engine';
import type { RoomCode, RoomSnapshot } from '@monopoly/protocol';
import { controlsSeat } from './seats';
import type { ThemeId } from './theme';
import { readJson, STORAGE_KEYS, writeJson } from './storage';

export type ConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting' | 'offline';
export type ColorSchemePreference = 'system' | 'light' | 'dark';

export interface Notice {
  id: number;
  level: 'info' | 'warn' | 'error' | 'success';
  message: string;
  code?: RoomCode;
}

export interface RecentRoom {
  code: RoomCode;
  name: string;
  status: RoomSnapshot['status'] | 'unknown';
  lastVisited: number;
}

export interface JoinState {
  status: 'joining' | 'joined' | 'error';
  error?: string;
  /** Connection epoch the join belongs to; a reconnect bumps the epoch and forces a re-join. */
  epoch: number;
}

/** Per-room bookkeeping used to turn snapshots into a de-duplicated stream of live events. */
export interface RoomClock {
  /** serverNow - Date.now() at the last snapshot (add to Date.now() to get server time). */
  skewMs: number;
  /** Local Date.now() when the last snapshot arrived. */
  receivedAt: number;
}

const MAX_LIVE_EVENTS = 200;
const MAX_RECENT_ROOMS = 12;
const MAX_HELD_SEAT_ROOMS = 30;
const NOTICE_TTL_MS = 5000;

export interface CoreState {
  clientId: string | null;
  connection: ConnectionStatus;
  /** Increments on every successful (re)connect. */
  connectEpoch: number;

  rooms: Record<RoomCode, RoomSnapshot>;
  joins: Record<RoomCode, JoinState>;
  closedRooms: Record<RoomCode, string>;
  clocks: Record<RoomCode, RoomClock>;
  /** Highest event id already seen per room (initial snapshots are absorbed, not replayed). */
  eventCursor: Record<RoomCode, number>;
  /** Game id the cursor belongs to. */
  eventGameId: Record<RoomCode, string>;
  /** Events that arrived live (after the first snapshot), oldest first, deduped by id. Drives animations. */
  liveEvents: Record<RoomCode, GameEvent[]>;

  /** Hot-seat: which of my seats the UI acts as when no seat of mine is blocking the game. */
  viewAs: Record<RoomCode, PlayerId>;
  /** Hot-seat: last seat the user confirmed they handed the device to. */
  handoffAck: Record<RoomCode, PlayerId>;
  /** Seats this device has controlled per room (persisted), so it can offer them back after a substitution. */
  heldSeats: Record<RoomCode, PlayerId[]>;

  notices: Notice[];
  displayName: string;
  recentRooms: RecentRoom[];
  themeId: ThemeId;
  colorScheme: ColorSchemePreference;

  setClientId(id: string | null): void;
  setConnection(status: ConnectionStatus): void;
  bumpEpoch(): void;
  /** `absorb`: treat the snapshot's events as already seen (used for (re)join acks so catch-up isn't animated). */
  applySnapshot(snapshot: RoomSnapshot, opts?: { absorb?: boolean }): void;
  setJoin(code: RoomCode, join: JoinState | null): void;
  closeRoom(code: RoomCode, reason: string): void;
  forgetRoom(code: RoomCode): void;
  setViewAs(code: RoomCode, player: PlayerId): void;
  acknowledgeHandoff(code: RoomCode, player: PlayerId): void;
  pushNotice(notice: Omit<Notice, 'id'>, ttlMs?: number): number;
  dismissNotice(id: number): void;
  setDisplayName(name: string): void;
  rememberRoom(room: Pick<RecentRoom, 'code' | 'name' | 'status'>): void;
  removeRecentRoom(code: RoomCode): void;
  setThemeId(id: ThemeId): void;
  setColorScheme(pref: ColorSchemePreference): void;
}

let nextNoticeId = 1;

function isThemeId(v: unknown): v is ThemeId {
  return v === 'modern' || v === 'retro';
}

function isScheme(v: unknown): v is ColorSchemePreference {
  return v === 'system' || v === 'light' || v === 'dark';
}

function loadRecentRooms(): RecentRoom[] {
  const raw = readJson<unknown>(STORAGE_KEYS.recentRooms, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is RecentRoom => !!r && typeof r === 'object' && typeof (r as RecentRoom).code === 'string')
    .slice(0, MAX_RECENT_ROOMS);
}

function loadHeldSeats(): Record<RoomCode, PlayerId[]> {
  const raw = readJson<unknown>(STORAGE_KEYS.heldSeats, {});
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<RoomCode, PlayerId[]> = {};
  for (const [code, ids] of Object.entries(raw)) {
    if (Array.isArray(ids)) out[code] = ids.filter((id): id is PlayerId => typeof id === 'string');
  }
  return out;
}

/** Adds the seats `clientId` controls in `snapshot` to `held`; returns `held` itself when nothing is new. */
export function rememberHeldSeats(
  held: Record<RoomCode, PlayerId[]>,
  snapshot: Pick<RoomSnapshot, 'code' | 'seats'>,
  clientId: string | null,
): Record<RoomCode, PlayerId[]> {
  const prev = held[snapshot.code] ?? [];
  const fresh = snapshot.seats
    .filter((s) => controlsSeat(s, clientId) && !prev.includes(s.playerId))
    .map((s) => s.playerId);
  if (!fresh.length) return held;
  // Re-insert so the most recently updated room is last; drop the oldest beyond the cap.
  const { [snapshot.code]: _old, ...rest } = held;
  const entries: [RoomCode, PlayerId[]][] = [...Object.entries(rest), [snapshot.code, [...prev, ...fresh]]];
  return Object.fromEntries(entries.slice(-MAX_HELD_SEAT_ROOMS));
}

/**
 * Merges a snapshot's events into the per-room live stream. The first snapshot of a game only moves
 * the cursor (so a reconnect or late join doesn't replay animations); later snapshots append events
 * with ids above the cursor. Both game.log and recentEvents are read so nothing is lost if two
 * snapshots were coalesced.
 */
export function mergeLiveEvents(
  prev: { cursor: number | undefined; gameId: string | undefined; live: GameEvent[]; hadRoom: boolean; hadGame: boolean },
  snapshot: Pick<RoomSnapshot, 'game' | 'recentEvents'>,
  absorb = false,
): { cursor: number | undefined; gameId: string | undefined; live: GameEvent[]; fresh: GameEvent[] } {
  const game = snapshot.game;
  if (!game) return { cursor: prev.hadRoom ? -1 : prev.cursor, gameId: undefined, live: prev.live, fresh: [] };

  const byId = new Map<number, GameEvent>();
  for (const e of game.log) byId.set(e.id, e);
  for (const e of snapshot.recentEvents) byId.set(e.id, e);
  const all = [...byId.values()].sort((a, b) => a.id - b.id);
  const maxId = all.length ? all[all.length - 1]!.id : -1;

  const sameGame = prev.gameId === undefined || prev.gameId === game.id;
  // A lobby snapshot was seen before this game existed: everything in it is live (game just started).
  let cursor = sameGame ? prev.cursor : -1;
  if (cursor === undefined && prev.hadRoom && !prev.hadGame) cursor = -1;
  if (cursor === undefined || absorb) {
    return { cursor: Math.max(cursor ?? -1, maxId), gameId: game.id, live: sameGame ? prev.live : [], fresh: [] };
  }

  const fresh = all.filter((e) => e.id > cursor!);
  const live = [...(sameGame ? prev.live : []), ...fresh].slice(-MAX_LIVE_EVENTS);
  return { cursor: Math.max(cursor, maxId), gameId: game.id, live, fresh };
}

export const useCoreStore = create<CoreState>()((set, get) => ({
  clientId: readJson<{ clientId?: string } | null>(STORAGE_KEYS.auth, null)?.clientId ?? null,
  connection: 'idle',
  connectEpoch: 0,
  rooms: {},
  joins: {},
  closedRooms: {},
  clocks: {},
  eventCursor: {},
  eventGameId: {},
  liveEvents: {},
  viewAs: {},
  handoffAck: {},
  heldSeats: loadHeldSeats(),
  notices: [],
  displayName: readJson<string>(STORAGE_KEYS.displayName, '').slice(0, 24),
  recentRooms: loadRecentRooms(),
  themeId: ((v) => (isThemeId(v) ? v : 'modern'))(readJson<unknown>(STORAGE_KEYS.theme, 'modern')),
  colorScheme: ((v) => (isScheme(v) ? v : 'system'))(readJson<unknown>(STORAGE_KEYS.colorScheme, 'system')),

  setClientId: (clientId) => set({ clientId }),
  setConnection: (connection) => set({ connection }),
  bumpEpoch: () => set((s) => ({ connectEpoch: s.connectEpoch + 1 })),

  applySnapshot: (snapshot, opts) => {
    const s = get();
    const code = snapshot.code;
    const prevRoom = s.rooms[code];
    const merged = mergeLiveEvents(
      {
        cursor: s.eventCursor[code],
        gameId: s.eventGameId[code],
        live: s.liveEvents[code] ?? [],
        hadRoom: !!prevRoom,
        hadGame: !!prevRoom?.game,
      },
      snapshot,
      opts?.absorb,
    );
    const { [code]: _closed, ...closedRooms } = s.closedRooms;
    const heldSeats = rememberHeldSeats(s.heldSeats, snapshot, s.clientId);
    if (heldSeats !== s.heldSeats) writeJson(STORAGE_KEYS.heldSeats, heldSeats);
    set({
      heldSeats,
      rooms: { ...s.rooms, [code]: snapshot },
      closedRooms,
      clocks: { ...s.clocks, [code]: { skewMs: snapshot.serverNow - Date.now(), receivedAt: Date.now() } },
      eventCursor: merged.cursor === undefined ? s.eventCursor : { ...s.eventCursor, [code]: merged.cursor },
      eventGameId: merged.gameId === undefined ? s.eventGameId : { ...s.eventGameId, [code]: merged.gameId },
      liveEvents: merged.live === s.liveEvents[code] ? s.liveEvents : { ...s.liveEvents, [code]: merged.live },
    });
    const recent = s.recentRooms.find((r) => r.code === code);
    if (recent && (recent.name !== snapshot.name || recent.status !== snapshot.status)) {
      get().rememberRoom({ code, name: snapshot.name, status: snapshot.status });
    }
  },

  setJoin: (code, join) =>
    set((s) => {
      const joins = { ...s.joins };
      if (join) joins[code] = join;
      else delete joins[code];
      return { joins };
    }),

  closeRoom: (code, reason) => {
    set((s) => {
      const { [code]: _r, ...rooms } = s.rooms;
      const { [code]: _j, ...joins } = s.joins;
      return { rooms, joins, closedRooms: { ...s.closedRooms, [code]: reason } };
    });
  },

  forgetRoom: (code) => {
    set((s) => {
      const { [code]: _r, ...rooms } = s.rooms;
      const { [code]: _j, ...joins } = s.joins;
      const { [code]: _l, ...liveEvents } = s.liveEvents;
      const { [code]: _c, ...eventCursor } = s.eventCursor;
      const { [code]: _g, ...eventGameId } = s.eventGameId;
      return { rooms, joins, liveEvents, eventCursor, eventGameId };
    });
  },

  setViewAs: (code, player) => set((s) => ({ viewAs: { ...s.viewAs, [code]: player } })),
  acknowledgeHandoff: (code, player) => set((s) => ({ handoffAck: { ...s.handoffAck, [code]: player } })),

  pushNotice: (notice, ttlMs = NOTICE_TTL_MS) => {
    const id = nextNoticeId++;
    set((s) => ({ notices: [...s.notices.filter((n) => n.message !== notice.message), { ...notice, id }].slice(-5) }));
    if (ttlMs > 0) setTimeout(() => get().dismissNotice(id), ttlMs);
    return id;
  },
  dismissNotice: (id) => set((s) => ({ notices: s.notices.filter((n) => n.id !== id) })),

  setDisplayName: (name) => {
    const displayName = name.slice(0, 24);
    writeJson(STORAGE_KEYS.displayName, displayName.trim() || null);
    set({ displayName });
  },

  rememberRoom: (room) => {
    const recentRooms = [
      { ...room, lastVisited: Date.now() },
      ...get().recentRooms.filter((r) => r.code !== room.code),
    ].slice(0, MAX_RECENT_ROOMS);
    writeJson(STORAGE_KEYS.recentRooms, recentRooms);
    set({ recentRooms });
  },
  removeRecentRoom: (code) => {
    const recentRooms = get().recentRooms.filter((r) => r.code !== code);
    writeJson(STORAGE_KEYS.recentRooms, recentRooms);
    set({ recentRooms });
  },

  setThemeId: (themeId) => {
    writeJson(STORAGE_KEYS.theme, themeId);
    set({ themeId });
  },
  setColorScheme: (colorScheme) => {
    writeJson(STORAGE_KEYS.colorScheme, colorScheme);
    set({ colorScheme });
  },
}));
