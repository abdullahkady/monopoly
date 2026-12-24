import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import { applyAction, createGame, DEFAULT_RULES, normalizeRules, RULE_DEFINITIONS, toPublicState } from '@monopoly/engine';
import type { Actor, GameAction, GameEvent, GameState, HouseRules, PlayerId, SystemAction, TokenId } from '@monopoly/engine';
import { MAX_SEATS, MIN_SEATS } from '@monopoly/protocol';
import type {
  ClientId,
  PauseInfo,
  RoomCode,
  RoomSnapshot,
  RoomSummary,
  SeatAssignTarget,
  SeatController,
} from '@monopoly/protocol';
import type { Logger } from '../log.js';
import { UserError } from '../validate.js';
import { RoomTimers, type TimerHost } from './timers.js';

const LOCKED_DURING_GAME = new Set<string>(RULE_DEFINITIONS.filter((d) => d.lockedDuringGame).map((d) => d.key));

export interface SeatData {
  playerId: PlayerId;
  name: string;
  token: TokenId;
  color: string;
  controller: SeatController;
  originalClientId: ClientId | null;
}

export interface MemberData {
  clientId: ClientId;
  displayName: string;
}

/** Persisted form of a room (JSON in rooms.data). */
export interface RoomData {
  v: 1;
  code: RoomCode;
  name: string;
  isPublic: boolean;
  status: RoomSnapshot['status'];
  hostClientId: ClientId;
  rules: HouseRules;
  seats: SeatData[];
  members: MemberData[];
  paused: PauseInfo | null;
  game: GameState | null;
  /** Play time so far, excluding pauses (for the gameTimeLimitMinutes rule). */
  playElapsedMs: number;
  createdAt: number;
  updatedAt: number;
}

/** Services a room needs from its manager. */
export interface RoomContext {
  isConnected(clientId: ClientId): boolean;
  broadcast(room: Room, recentEvents: GameEvent[]): void;
  notice(code: RoomCode, level: 'info' | 'warn', message: string): void;
  markDirty(room: Room): void;
  log: Logger;
}

export interface SeatInput {
  name: string;
  token: TokenId;
  color: string;
  bot: boolean;
}

/**
 * One room: lobby, seats, members, pause state and the authoritative game. Every mutating method
 * validates permissions (throwing UserError) and ends with commit(), which persists, re-arms timers
 * and broadcasts a snapshot.
 */
export class Room implements TimerHost {
  readonly code: RoomCode;
  name: string;
  isPublic: boolean;
  status: RoomSnapshot['status'];
  hostClientId: ClientId;
  rules: HouseRules;
  seats: SeatData[];
  members: MemberData[];
  paused: PauseInfo | null;
  game: GameState | null;
  readonly createdAt: number;
  updatedAt: number;
  private playElapsedMs: number;
  /** Start of the current unpaused play segment. */
  private playSegmentStart: number | null = null;
  private timers: RoomTimers;
  private disposed = false;

  private constructor(
    data: RoomData,
    private ctx: RoomContext,
  ) {
    this.code = data.code;
    this.name = data.name;
    this.isPublic = data.isPublic;
    this.status = data.status;
    this.hostClientId = data.hostClientId;
    this.rules = data.rules;
    this.seats = data.seats;
    this.members = data.members;
    this.paused = data.paused;
    this.game = data.game;
    this.playElapsedMs = data.playElapsedMs;
    this.createdAt = data.createdAt;
    this.updatedAt = data.updatedAt;
    this.timers = new RoomTimers(this, ctx.log);
  }

  static create(
    ctx: RoomContext,
    p: { code: RoomCode; name: string; isPublic: boolean; host: MemberData; rules: unknown; now: number },
  ): Room {
    return new Room(
      {
        v: 1,
        code: p.code,
        name: p.name,
        isPublic: p.isPublic,
        status: 'lobby',
        hostClientId: p.host.clientId,
        rules: normalizeRules(p.rules),
        seats: [],
        members: [p.host],
        paused: null,
        game: null,
        playElapsedMs: 0,
        createdAt: p.now,
        updatedAt: p.now,
      },
      ctx,
    );
  }

  /** Restores a persisted room. A game in progress comes back paused, waiting for its humans to reconnect. */
  static restore(ctx: RoomContext, data: RoomData, now: number): Room {
    const room = new Room({ ...data, rules: normalizeRules(data.rules) }, ctx);
    if (room.status === 'playing' && room.game && room.paused?.reason !== 'manual') {
      room.paused = {
        by: null,
        reason: 'disconnect',
        disconnectedPlayers: room.activeHumanSeats().map((s) => s.playerId),
        since: now,
      };
    }
    return room;
  }

  toData(now: number): RoomData {
    return {
      v: 1,
      code: this.code,
      name: this.name,
      isPublic: this.isPublic,
      status: this.status,
      hostClientId: this.hostClientId,
      rules: this.rules,
      seats: this.seats,
      members: this.members,
      paused: this.paused,
      game: this.game,
      playElapsedMs: this.elapsedPlayMs(now),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  // --- Views ------------------------------------------------------------------------------------

  snapshot(recentEvents: GameEvent[], now = Date.now()): RoomSnapshot {
    return {
      code: this.code,
      name: this.name,
      isPublic: this.isPublic,
      status: this.status,
      hostClientId: this.hostClientId,
      rules: this.rules,
      seats: this.seats.map((s) => ({ ...s, connected: this.isSeatConnected(s) })),
      members: this.members.map((m) => ({ ...m, connected: this.ctx.isConnected(m.clientId) })),
      paused: this.paused,
      game: this.game ? toPublicState(this.game) : null,
      recentEvents,
      serverNow: now,
      decisionDeadline: this.timers.decisionDeadline,
      timeLimitRemainingMs: this.remainingPlayMs(now),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    };
  }

  summary(): RoomSummary {
    return {
      code: this.code,
      name: this.name,
      status: this.status,
      paused: this.paused !== null,
      playerCount: this.seats.length,
      vacantSeats: this.seats.filter((s) => s.controller.kind === 'vacant').length,
      memberCount: this.members.length,
      updatedAt: this.updatedAt,
    };
  }

  isMember(clientId: ClientId): boolean {
    return this.members.some((m) => m.clientId === clientId);
  }

  hasConnectedMember(): boolean {
    return this.members.some((m) => this.ctx.isConnected(m.clientId));
  }

  // --- TimerHost --------------------------------------------------------------------------------

  canRun(): boolean {
    return !this.disposed && this.status === 'playing' && this.paused === null && this.game?.phase !== 'game-over';
  }

  controllerOf(player: PlayerId): SeatController | undefined {
    return this.seats.find((s) => s.playerId === player)?.controller;
  }

  playerName(player: PlayerId): string {
    return this.seats.find((s) => s.playerId === player)?.name ?? 'A player';
  }

  remainingPlayMs(now: number): number | null {
    if (this.status !== 'playing' || !this.game || this.rules.gameTimeLimitMinutes <= 0) return null;
    return Math.max(0, Math.round(this.rules.gameTimeLimitMinutes * 60_000 - this.elapsedPlayMs(now)));
  }

  applyAutomated(actor: Actor, action: GameAction | SystemAction): { ok: true; events: GameEvent[] } | { ok: false; error: string } {
    if (!this.game) return { ok: false, error: 'No game' };
    try {
      const res = applyAction(this.game, actor, action);
      if (!res.ok) return res;
      this.game = res.state;
      return { ok: true, events: res.events };
    } catch (err) {
      this.ctx.log.error('applyAction threw', { room: this.code, actor, action: action.type, err });
      return { ok: false, error: 'Engine error' };
    }
  }

  notice(level: 'info' | 'warn', message: string): void {
    this.ctx.notice(this.code, level, message);
  }

  /** Persist, re-arm timers and broadcast after a change. */
  commit(events: GameEvent[] = []): void {
    if (this.disposed) return;
    const now = Date.now();
    this.updatedAt = now;
    if (this.status === 'playing' && this.game?.phase === 'game-over') this.finish(now);
    this.syncClock(now);
    this.timers.refresh(now);
    this.ctx.markDirty(this);
    this.ctx.broadcast(this, events);
  }

  dispose(): void {
    this.disposed = true;
    this.timers.clear();
  }

  // --- Membership -------------------------------------------------------------------------------

  /** Adds or refreshes a member. Returns false if nothing changed. */
  join(clientId: ClientId, displayName: string, maxMembers: number): boolean {
    const member = this.members.find((m) => m.clientId === clientId);
    if (member) {
      if (!displayName || member.displayName === displayName) return false;
      member.displayName = displayName;
    } else {
      if (this.members.length >= maxMembers) throw new UserError('Room is full');
      this.members.push({ clientId, displayName: displayName || 'Player' });
      if (!this.isMember(this.hostClientId)) this.hostClientId = clientId;
    }
    this.commit();
    return true;
  }

  leave(clientId: ClientId): void {
    this.requireMember(clientId);
    const name = this.memberName(clientId);
    const vacated: PlayerId[] = [];
    if (this.status === 'lobby') {
      this.seats = this.seats.filter((s) => !isHuman(s.controller, clientId));
    } else {
      for (const seat of this.seats) {
        if (!isHuman(seat.controller, clientId)) continue;
        seat.controller = { kind: 'vacant' };
        if (!this.isBankrupt(seat.playerId)) vacated.push(seat.playerId);
      }
    }
    this.members = this.members.filter((m) => m.clientId !== clientId);
    if (this.hostClientId === clientId) this.transferHost();
    if (vacated.length && this.rules.autoPauseOnDisconnect) this.pauseForDisconnect(vacated);
    this.notice('info', vacated.length ? `${name} left — their seat is open.` : `${name} left.`);
    this.commit();
  }

  private transferHost(): void {
    const connected = this.members.filter((m) => this.ctx.isConnected(m.clientId));
    const seated = (m: MemberData) => this.seats.some((s) => isHuman(s.controller, m.clientId));
    const next = connected.find(seated) ?? connected[0] ?? this.members.find(seated) ?? this.members[0];
    if (next) this.hostClientId = next.clientId;
  }

  /** Called by the manager when a member's first socket connects or last socket disconnects. */
  onConnectionChange(clientId: ClientId, connected: boolean): void {
    if (!this.isMember(clientId)) return;
    const held = this.activeHumanSeats().filter((s) => isHuman(s.controller, clientId));
    const name = this.memberName(clientId);
    if (this.status === 'playing' && held.length) {
      if (connected) {
        if (!this.tryAutoResume()) this.notice('info', `${name} reconnected.`);
      } else if (this.rules.autoPauseOnDisconnect && this.paused?.reason !== 'manual') {
        this.pauseForDisconnect(held.map((s) => s.playerId));
        this.notice('warn', `${name} disconnected — game paused.`);
      } else {
        this.notice('warn', `${name} disconnected.`);
      }
    } else if (connected) {
      this.tryAutoResume();
    }
    this.commit();
  }

  // --- Rules / lifecycle ------------------------------------------------------------------------

  updateRules(clientId: ClientId, partial: Record<string, unknown>): void {
    this.requireHost(clientId);
    if (!(this.status === 'lobby' || (this.status === 'playing' && this.paused))) {
      throw new UserError('Rules can only be changed in the lobby or while the game is paused');
    }
    const merged: Record<string, unknown> = { ...this.rules };
    for (const [key, value] of Object.entries(partial)) {
      if (!(key in DEFAULT_RULES) || typeof value !== typeof DEFAULT_RULES[key as keyof HouseRules]) continue;
      if (this.game && LOCKED_DURING_GAME.has(key) && value !== merged[key]) {
        throw new UserError('That rule can only be changed before the game starts');
      }
      merged[key] = value;
    }
    this.rules = normalizeRules(merged);
    if (this.game) this.game = { ...this.game, rules: this.rules };
    this.commit();
  }

  start(clientId: ClientId): void {
    this.requireHost(clientId);
    if (this.status !== 'lobby') throw new UserError('The game has already started');
    if (this.seats.length < MIN_SEATS || this.seats.length > MAX_SEATS) {
      throw new UserError(`A game needs ${MIN_SEATS} to ${MAX_SEATS} players`);
    }
    if (this.seats.some((s) => s.controller.kind === 'vacant')) throw new UserError('Every seat needs a player or a bot');
    let game: GameState;
    try {
      game = createGame({
        id: randomUUID(),
        players: this.seats.map(({ playerId, name, token, color }) => ({ id: playerId, name, token, color })),
        rules: this.rules,
        seed: randomInt(0, 0x7fffffff),
        now: Date.now(),
      });
    } catch (err) {
      this.ctx.log.error('createGame failed', { room: this.code, err });
      throw new UserError('Could not start the game');
    }
    this.game = game;
    this.status = 'playing';
    this.paused = null;
    this.playElapsedMs = 0;
    const offline = this.activeHumanSeats().filter((s) => !this.isSeatConnected(s));
    if (offline.length && this.rules.autoPauseOnDisconnect) this.pauseForDisconnect(offline.map((s) => s.playerId));
    this.commit(game.log.slice());
  }

  pause(clientId: ClientId): void {
    this.requireCanPause(clientId);
    if (this.paused) throw new UserError('The game is already paused');
    this.paused = { by: clientId, reason: 'manual', disconnectedPlayers: [], since: Date.now() };
    this.notice('info', `${this.memberName(clientId)} paused the game.`);
    this.commit();
  }

  resume(clientId: ClientId): void {
    this.requireCanPause(clientId);
    if (!this.paused) throw new UserError('The game is not paused');
    this.paused = null;
    this.notice('info', `${this.memberName(clientId)} resumed the game.`);
    this.commit();
  }

  requireHost(clientId: ClientId): void {
    this.requireMember(clientId);
    if (this.hostClientId !== clientId) throw new UserError('Only the host can do that');
  }

  // --- Seats ------------------------------------------------------------------------------------

  addSeat(clientId: ClientId, input: SeatInput): PlayerId {
    this.requireMember(clientId);
    this.requireLobby();
    if (this.seats.length >= MAX_SEATS) throw new UserError(`At most ${MAX_SEATS} players`);
    this.checkUnique(input.token, input.color, null);
    const playerId = `p_${randomBytes(4).toString('hex')}`;
    this.seats.push({
      playerId,
      name: input.name,
      token: input.token,
      color: input.color,
      controller: input.bot ? { kind: 'bot' } : { kind: 'human', clientId },
      originalClientId: clientId,
    });
    this.commit();
    return playerId;
  }

  updateSeat(clientId: ClientId, playerId: PlayerId, p: { name?: string; token?: TokenId; color?: string }): void {
    this.requireLobby();
    const seat = this.requireEditableSeat(clientId, playerId);
    this.checkUnique(p.token, p.color, playerId);
    if (p.name !== undefined) seat.name = p.name;
    if (p.token !== undefined) seat.token = p.token;
    if (p.color !== undefined) seat.color = p.color;
    this.commit();
  }

  removeSeat(clientId: ClientId, playerId: PlayerId): void {
    this.requireLobby();
    this.requireEditableSeat(clientId, playerId);
    this.seats = this.seats.filter((s) => s.playerId !== playerId);
    this.commit();
  }

  /** Substitution; see the seat:assign rules in @monopoly/protocol. */
  assignSeat(clientId: ClientId, playerId: PlayerId, to: SeatAssignTarget): void {
    this.requireMember(clientId);
    if (this.status === 'finished') throw new UserError('The game is over');
    const seat = this.requireSeat(playerId);
    const c = seat.controller;
    const isController = isHuman(c, clientId);
    const takeable = c.kind === 'vacant' || c.kind === 'bot' || (c.kind === 'human' && !this.ctx.isConnected(c.clientId));
    const allowed =
      this.hostClientId === clientId ||
      (to.kind === 'me' && (takeable || isController || seat.originalClientId === clientId)) ||
      (isController && (to.kind === 'vacant' || to.kind === 'bot'));
    if (!allowed) throw new UserError('You may not reassign this seat');

    let next: SeatController;
    if (to.kind === 'me') next = { kind: 'human', clientId };
    else if (to.kind === 'client') {
      if (!this.isMember(to.clientId)) throw new UserError('That player is not in the room');
      next = { kind: 'human', clientId: to.clientId };
    } else next = { kind: to.kind };
    if (sameController(c, next)) return;

    seat.controller = next;
    this.notice('info', `${seat.name} is now ${this.describeController(next)}.`);
    if (this.status === 'playing' && !this.tryAutoResume() && !this.paused && this.rules.autoPauseOnDisconnect) {
      if (!this.isBankrupt(playerId) && !this.isSeatConnected(seat)) this.pauseForDisconnect([playerId]);
    }
    this.commit();
  }

  // --- Game actions -----------------------------------------------------------------------------

  act(clientId: ClientId, playerId: PlayerId, action: GameAction, expectedVersion: number | undefined): GameEvent[] {
    this.requireMember(clientId);
    if (this.status !== 'playing' || !this.game) throw new UserError('The game is not running');
    if (this.paused) throw new UserError('The game is paused');
    const seat = this.requireSeat(playerId);
    if (!isHuman(seat.controller, clientId)) throw new UserError('You do not control this player');
    if (expectedVersion !== undefined && expectedVersion !== this.game.version) {
      throw new UserError('The game has moved on; please try again');
    }
    const res = this.applyAutomated(playerId, action);
    if (!res.ok) throw new UserError(res.error);
    this.commit(res.events);
    return res.events;
  }

  // --- Internals --------------------------------------------------------------------------------

  private finish(now: number): void {
    this.syncClock(now);
    this.status = 'finished';
    this.paused = null;
    const winner = this.game?.winner;
    this.notice('info', winner ? `Game over — ${this.playerName(winner)} wins!` : 'Game over.');
  }

  private elapsedPlayMs(now: number): number {
    return this.playElapsedMs + (this.playSegmentStart === null ? 0 : now - this.playSegmentStart);
  }

  /** Starts or stops the play clock to match whether the game is running. */
  private syncClock(now: number): void {
    const running = this.canRun();
    if (running && this.playSegmentStart === null) this.playSegmentStart = now;
    if (!running && this.playSegmentStart !== null) {
      this.playElapsedMs += now - this.playSegmentStart;
      this.playSegmentStart = null;
    }
  }

  private pauseForDisconnect(players: PlayerId[]): void {
    if (this.status !== 'playing' || !this.game) return;
    if (this.paused?.reason === 'manual') return;
    if (this.paused) {
      for (const p of players) if (!this.paused.disconnectedPlayers.includes(p)) this.paused.disconnectedPlayers.push(p);
      return;
    }
    this.paused = { by: null, reason: 'disconnect', disconnectedPlayers: [...players], since: Date.now() };
  }

  /** Resumes a disconnect pause once every player who caused it is back (or substituted). */
  private tryAutoResume(): boolean {
    if (this.status !== 'playing' || this.paused?.reason !== 'disconnect') return false;
    const back = this.paused.disconnectedPlayers.every((p) => {
      const seat = this.seats.find((s) => s.playerId === p);
      return !seat || this.isBankrupt(p) || (seat.controller.kind !== 'vacant' && this.isSeatConnected(seat));
    });
    if (!back) return false;
    this.paused = null;
    this.notice('info', 'Everyone is back — game resumed.');
    return true;
  }

  private isSeatConnected(seat: SeatData): boolean {
    const c = seat.controller;
    return c.kind === 'bot' || (c.kind === 'human' && this.ctx.isConnected(c.clientId));
  }

  private isBankrupt(player: PlayerId): boolean {
    return this.game?.players.find((p) => p.id === player)?.bankrupt ?? false;
  }

  /** Human-controlled seats whose player is still in the game. */
  private activeHumanSeats(): SeatData[] {
    return this.seats.filter((s) => s.controller.kind === 'human' && !this.isBankrupt(s.playerId));
  }

  private memberName(clientId: ClientId): string {
    return this.members.find((m) => m.clientId === clientId)?.displayName ?? 'A player';
  }

  private describeController(c: SeatController): string {
    if (c.kind === 'bot') return 'played by a bot';
    if (c.kind === 'vacant') return 'open for anyone to take';
    return `played by ${this.memberName(c.clientId)}`;
  }

  private requireMember(clientId: ClientId): void {
    if (!this.isMember(clientId)) throw new UserError('Join the room first');
  }

  private requireLobby(): void {
    if (this.status !== 'lobby') throw new UserError('Seats can only be changed in the lobby');
  }

  private requireSeat(playerId: PlayerId): SeatData {
    const seat = this.seats.find((s) => s.playerId === playerId);
    if (!seat) throw new UserError('No such player');
    return seat;
  }

  /**
   * Own seats, bot or vacant seats you created, or any seat for the host. Bot seats saved before
   * originalClientId was recorded for bots have it null, so only the host may change those.
   */
  private requireEditableSeat(clientId: ClientId, playerId: PlayerId): SeatData {
    this.requireMember(clientId);
    const seat = this.requireSeat(playerId);
    const ok =
      this.hostClientId === clientId ||
      isHuman(seat.controller, clientId) ||
      (seat.controller.kind !== 'human' && seat.originalClientId === clientId);
    if (!ok) throw new UserError('You may not change this seat');
    return seat;
  }

  private requireCanPause(clientId: ClientId): void {
    this.requireMember(clientId);
    if (this.status !== 'playing') throw new UserError('The game is not running');
    const holdsSeat = this.seats.some((s) => isHuman(s.controller, clientId));
    if (!holdsSeat && this.hostClientId !== clientId) throw new UserError('Only players or the host can pause or resume');
  }

  private checkUnique(token: TokenId | undefined, color: string | undefined, except: PlayerId | null): void {
    const others = this.seats.filter((s) => s.playerId !== except);
    if (token !== undefined && others.some((s) => s.token === token)) throw new UserError('That token is taken');
    if (color !== undefined && others.some((s) => s.color.toLowerCase() === color.toLowerCase())) {
      throw new UserError('That color is taken');
    }
  }
}

function isHuman(c: SeatController, clientId: ClientId): boolean {
  return c.kind === 'human' && c.clientId === clientId;
}

function sameController(a: SeatController, b: SeatController): boolean {
  if (a.kind !== b.kind) return false;
  return a.kind !== 'human' || (b.kind === 'human' && a.clientId === b.clientId);
}
