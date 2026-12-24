import { MAX_SEATS, MIN_SEATS, PLAYER_COLORS, TOKENS, type ClientId, type RoomSnapshot, type Seat } from '@monopoly/protocol';
import type { TokenId } from '@monopoly/engine';
import { controlsSeat } from './seats';

export { MAX_SEATS, MIN_SEATS, PLAYER_COLORS, TOKENS };

export function freeTokens(seats: Seat[], except?: Seat): TokenId[] {
  const taken = new Set(seats.filter((s) => s !== except).map((s) => s.token));
  return TOKENS.map((t) => t.id).filter((t) => !taken.has(t));
}

export function freeColors(seats: Seat[], except?: Seat): string[] {
  const taken = new Set(seats.filter((s) => s !== except).map((s) => s.color.toLowerCase()));
  return PLAYER_COLORS.filter((c) => !taken.has(c.toLowerCase()));
}

const BOT_NAMES = ['Rich Uncle Bot', 'Botty McBotface', 'Penny Bot', 'Mr. Monopolybot', 'Baron Bot', 'Tycoon-9000', 'Landlord Bot', 'Banker Bot'];

/** Sensible defaults for a new seat: first free token and colour, and a unique name. */
export function suggestSeat(seats: Seat[], opts: { bot: boolean; name?: string }): { name: string; token: TokenId; color: string } {
  const names = new Set(seats.map((s) => s.name.toLowerCase()));
  let name = opts.name?.trim() ?? '';
  if (!name || names.has(name.toLowerCase())) {
    // Humans: "Player N" for the seat they'll take, so the third seat suggests "Player 3".
    const pool = opts.bot
      ? BOT_NAMES
      : Array.from({ length: MAX_SEATS }, (_, i) => `Player ${((seats.length + i) % MAX_SEATS) + 1}`);
    name = pool.find((n) => !names.has(n.toLowerCase())) ?? `${opts.bot ? 'Bot' : 'Player'} ${seats.length + 1}`;
  }
  return {
    name,
    token: freeTokens(seats)[0] ?? 'car',
    color: freeColors(seats)[0] ?? PLAYER_COLORS[seats.length % PLAYER_COLORS.length]!,
  };
}

export interface SeatPermissions {
  /** This device controls the seat. */
  mine: boolean;
  /** Lobby: may change name/token/colour. */
  canEdit: boolean;
  canRemove: boolean;
  /** seat:assign { kind: 'me' } is allowed. */
  canTake: boolean;
  /** seat:assign { kind: 'bot' } is allowed. */
  canHandToBot: boolean;
  /** seat:assign { kind: 'vacant' } is allowed. */
  canRelease: boolean;
  /** Host: may hand the seat to any member. */
  canAssignToOthers: boolean;
}

/** Mirrors the server's seat rules (protocol comments on seat:update / seat:remove / seat:assign). */
export function seatPermissions(seat: Seat, room: Pick<RoomSnapshot, 'hostClientId' | 'status'>, clientId: ClientId | null): SeatPermissions {
  const isHost = clientId != null && room.hostClientId === clientId;
  const mine = controlsSeat(seat, clientId);
  const lobby = room.status === 'lobby';
  const isBot = seat.controller.kind === 'bot';
  const takeable =
    seat.controller.kind === 'vacant' || isBot || (seat.controller.kind === 'human' && !seat.connected) || seat.originalClientId === clientId;
  const createdUnheld = clientId != null && seat.controller.kind !== 'human' && seat.originalClientId === clientId;
  const editable = lobby && (mine || isHost || createdUnheld);
  return {
    mine,
    canEdit: editable,
    canRemove: editable,
    canTake: !mine && clientId != null && (isHost || takeable),
    canHandToBot: !isBot && (mine || isHost),
    canRelease: seat.controller.kind !== 'vacant' && (mine || isHost),
    canAssignToOthers: isHost,
  };
}

export function canStartGame(room: Pick<RoomSnapshot, 'hostClientId' | 'status' | 'seats'>, clientId: ClientId | null): { ok: boolean; reason: string | null } {
  if (room.status !== 'lobby') return { ok: false, reason: 'The game has already started.' };
  if (room.hostClientId !== clientId) return { ok: false, reason: 'Waiting for the host to start the game.' };
  if (room.seats.length < MIN_SEATS) return { ok: false, reason: `Add at least ${MIN_SEATS} players to start.` };
  if (room.seats.length > MAX_SEATS) return { ok: false, reason: `At most ${MAX_SEATS} players can play.` };
  return { ok: true, reason: null };
}
