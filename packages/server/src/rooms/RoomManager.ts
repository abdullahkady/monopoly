import { randomInt } from 'node:crypto';
import type { GameEvent, HouseRules } from '@monopoly/engine';
import type { ClientId, RoomCode, RoomSnapshot, RoomSummary } from '@monopoly/protocol';
import type { Config } from '../config.js';
import type { Store } from '../db.js';
import type { Logger } from '../log.js';
import type { AppServer, AppSocket } from '../types.js';
import { CODE_ALPHABET, UserError } from '../validate.js';
import { Room, type RoomContext, type RoomData } from './Room.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const FLUSH_DELAY_MS = 250;

export const channel = (code: RoomCode) => `room:${code}`;

function parseRoomData(json: string): RoomData | null {
  try {
    const d = JSON.parse(json) as Partial<RoomData>;
    if (d.v !== 1 || typeof d.code !== 'string' || !Array.isArray(d.seats) || !Array.isArray(d.members)) return null;
    return d as RoomData;
  } catch {
    return null;
  }
}

/** Owns all rooms in memory, tracks which clients are connected, and persists dirty rooms. */
export class RoomManager implements RoomContext {
  private rooms = new Map<RoomCode, Room>();
  private sockets = new Map<ClientId, Set<AppSocket>>();
  private dirty = new Set<RoomCode>();
  private flushTimer: NodeJS.Timeout | null = null;
  private gcTimer: NodeJS.Timeout | null = null;
  private creations = new Map<ClientId, number[]>();

  constructor(
    private io: AppServer,
    private store: Store,
    private config: Config,
    readonly log: Logger,
  ) {}

  /** Loads every unfinished room; games in progress come back paused. */
  start(): void {
    this.gc();
    const now = Date.now();
    for (const row of this.store.loadActiveRooms()) {
      const data = parseRoomData(row.data);
      if (!data) {
        this.log.warn('skipping unreadable room', { code: row.code });
        continue;
      }
      const room = Room.restore(this, data, now);
      this.rooms.set(room.code, room);
      if (room.paused) this.dirty.add(room.code);
    }
    this.flush();
    this.log.info('rooms loaded', { count: this.rooms.size });
    this.gcTimer = setInterval(() => this.gc(), HOUR);
    this.gcTimer.unref();
  }

  close(): void {
    if (this.gcTimer) clearInterval(this.gcTimer);
    for (const room of this.rooms.values()) room.dispose();
    this.flush();
  }

  // --- RoomContext ------------------------------------------------------------------------------

  isConnected(clientId: ClientId): boolean {
    return (this.sockets.get(clientId)?.size ?? 0) > 0;
  }

  broadcast(room: Room, recentEvents: GameEvent[]): void {
    this.io.to(channel(room.code)).emit('room:snapshot', room.snapshot(recentEvents));
  }

  notice(code: RoomCode, level: 'info' | 'warn', message: string): void {
    this.io.to(channel(code)).emit('room:notice', { code, level, message });
  }

  markDirty(room: Room): void {
    this.dirty.add(room.code);
    this.flushTimer ??= setTimeout(() => this.flush(), FLUSH_DELAY_MS);
  }

  flush(): void {
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    if (this.dirty.size === 0) return;
    const now = Date.now();
    const rows = [];
    for (const code of this.dirty) {
      const room = this.rooms.get(code);
      if (!room) continue;
      rows.push({
        code,
        data: JSON.stringify(room.toData(now)),
        status: room.status,
        is_public: room.isPublic ? 1 : 0,
        updated_at: room.updatedAt,
      });
    }
    try {
      this.store.saveRooms(rows);
      this.dirty.clear();
    } catch (err) {
      this.log.error('failed to save rooms', { err });
      this.flushTimer = setTimeout(() => this.flush(), 5000);
    }
  }

  // --- Sockets ----------------------------------------------------------------------------------

  /** Registers a new socket and re-attaches it to every room its client belongs to. */
  attach(socket: AppSocket): void {
    const clientId = socket.data.clientId;
    let set = this.sockets.get(clientId);
    if (!set) this.sockets.set(clientId, (set = new Set()));
    const first = set.size === 0;
    set.add(socket);
    for (const room of this.roomsOf(clientId)) {
      void socket.join(channel(room.code));
      if (first) room.onConnectionChange(clientId, true);
      else socket.emit('room:snapshot', room.snapshot([]));
    }
  }

  detach(socket: AppSocket): void {
    const clientId = socket.data.clientId;
    const set = this.sockets.get(clientId);
    if (!set) return;
    set.delete(socket);
    if (set.size > 0) return;
    this.sockets.delete(clientId);
    for (const room of this.roomsOf(clientId)) room.onConnectionChange(clientId, false);
  }

  private roomsOf(clientId: ClientId): Room[] {
    return [...this.rooms.values()].filter((r) => r.isMember(clientId));
  }

  private socketsOf(clientId: ClientId): AppSocket[] {
    return [...(this.sockets.get(clientId) ?? [])];
  }

  // --- Rooms ------------------------------------------------------------------------------------

  /** In-memory room, or a finished one lazily loaded from the database. */
  getRoom(code: RoomCode): Room | undefined {
    const live = this.rooms.get(code);
    if (live) return live;
    const row = this.store.loadRoom(code);
    const data = row && parseRoomData(row.data);
    if (!data) return undefined;
    const room = Room.restore(this, data, Date.now());
    this.rooms.set(code, room);
    return room;
  }

  requireRoom(code: RoomCode): Room {
    const room = this.getRoom(code);
    if (!room) throw new UserError('Room not found');
    return room;
  }

  createRoom(
    clientId: ClientId,
    p: { name: string; displayName: string; isPublic: boolean; rules: Partial<HouseRules> | undefined },
  ): RoomCode {
    const now = Date.now();
    const recent = (this.creations.get(clientId) ?? []).filter((t) => t > now - HOUR);
    if (recent.length >= this.config.maxRoomsCreatedPerClientPerHour) {
      throw new UserError('You have created too many rooms; try again later');
    }
    if (this.rooms.size >= this.config.maxRooms) throw new UserError('The server is full; try again later');
    recent.push(now);
    this.creations.set(clientId, recent);

    const code = this.newCode();
    const room = Room.create(this, {
      code,
      name: p.name,
      isPublic: p.isPublic,
      host: { clientId, displayName: p.displayName },
      rules: p.rules,
      now,
    });
    this.rooms.set(code, room);
    this.store.setDisplayName(clientId, p.displayName);
    this.joinChannel(clientId, code);
    room.commit();
    this.log.info('room created', { code });
    return code;
  }

  joinRoom(clientId: ClientId, code: RoomCode, displayName: string): RoomSnapshot {
    const room = this.requireRoom(code);
    this.joinChannel(clientId, code);
    try {
      room.join(clientId, displayName, this.config.maxMembersPerRoom);
    } catch (err) {
      this.leaveChannel(clientId, code);
      throw err;
    }
    if (displayName) this.store.setDisplayName(clientId, displayName);
    return room.snapshot([]);
  }

  leaveRoom(clientId: ClientId, code: RoomCode, from: AppSocket): void {
    const room = this.requireRoom(code);
    room.leave(clientId);
    this.leaveChannel(clientId, code);
    for (const s of this.socketsOf(clientId)) {
      if (s !== from) s.emit('room:closed', { code, reason: 'You left the room' });
    }
  }

  deleteRoom(clientId: ClientId, code: RoomCode): void {
    const room = this.requireRoom(code);
    room.requireHost(clientId);
    this.io.to(channel(code)).emit('room:closed', { code, reason: 'The host deleted the room' });
    this.removeRoom(code);
    this.log.info('room deleted', { code });
  }

  listFor(clientId: ClientId): RoomSummary[] {
    return this.list((r) => (r.isPublic && r.status !== 'finished') || r.isMember(clientId));
  }

  listPublic(): RoomSummary[] {
    return this.list((r) => r.isPublic && r.status !== 'finished');
  }

  private list(filter: (r: Room) => boolean): RoomSummary[] {
    return [...this.rooms.values()]
      .filter(filter)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, 100)
      .map((r) => r.summary());
  }

  private joinChannel(clientId: ClientId, code: RoomCode): void {
    for (const s of this.socketsOf(clientId)) void s.join(channel(code));
  }

  private leaveChannel(clientId: ClientId, code: RoomCode): void {
    for (const s of this.socketsOf(clientId)) void s.leave(channel(code));
  }

  private removeRoom(code: RoomCode): void {
    this.rooms.get(code)?.dispose();
    this.rooms.delete(code);
    this.dirty.delete(code);
    this.io.in(channel(code)).socketsLeave(channel(code));
    this.store.deleteRoom(code);
  }

  private newCode(): RoomCode {
    for (let attempt = 0; attempt < 100; attempt++) {
      let code = '';
      for (let i = 0; i < 5; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
      if (!this.rooms.has(code) && !this.store.roomExists(code)) return code;
    }
    throw new Error('could not allocate a room code');
  }

  /**
   * Deletes rooms untouched for 30 days and idle empty lobbies after 24h; unloads idle finished games
   * from memory after an hour (they stay in the database and load again on join).
   */
  gc(now = Date.now()): void {
    try {
      for (const code of this.store.gc(now)) this.removeRoom(code);
      for (const room of [...this.rooms.values()]) {
        if (room.hasConnectedMember()) continue;
        const idle = now - room.updatedAt;
        if (idle > 30 * DAY || (room.status === 'lobby' && idle > DAY)) {
          this.removeRoom(room.code);
        } else if (room.status === 'finished' && idle > HOUR && !this.dirty.has(room.code)) {
          room.dispose();
          this.rooms.delete(room.code);
        }
      }
    } catch (err) {
      this.log.error('gc failed', { err });
    }
  }
}
