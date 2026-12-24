/**
 * Wire protocol between @monopoly/server and @monopoly/web (Socket.IO).
 *
 * Model:
 * - A *client* is a browser/device. It gets a { clientId, clientSecret } pair from the server on first
 *   connect and stores it in localStorage. It reconnects with it via the Socket.IO handshake:
 *   io({ auth: { clientId, clientSecret } }). clientId is public; clientSecret never leaves that device.
 * - A *room* has members (clients) and seats (players in the game). One client may control several
 *   seats (hot-seat play on one device). Seats can also be controlled by the server-side bot.
 * - The server is authoritative. After every change it broadcasts a full RoomSnapshot to all members.
 */
import type {
  GameAction,
  GameEvent,
  HouseRules,
  PlayerId,
  PublicGameState,
  TokenId,
} from '@monopoly/engine';

export type ClientId = string;
export type RoomCode = string; // 5 uppercase letters, e.g. "QWERT"

export type SeatController =
  | { kind: 'human'; clientId: ClientId }
  | { kind: 'bot' }
  /** Nobody controls the seat (its human left or was released). Any member can claim it. */
  | { kind: 'vacant' };

export interface Seat {
  playerId: PlayerId;
  name: string;
  token: TokenId;
  color: string;
  controller: SeatController;
  /** For human seats: whether the controlling client is currently connected. Always true for bots. */
  connected: boolean;
  /**
   * The client who created the seat (for bot seats: the member who added the bot). They may always
   * reclaim it after being substituted, and may edit/remove it in the lobby while it is a bot or vacant.
   * Null only for bot seats persisted by older servers (host-only for those).
   */
  originalClientId: ClientId | null;
}

export interface RoomMember {
  clientId: ClientId;
  displayName: string;
  connected: boolean;
}

export type PauseInfo = {
  /** clientId of the member who paused, or null when paused automatically. */
  by: ClientId | null;
  reason: 'manual' | 'disconnect';
  /** Player ids whose disconnection caused the pause. */
  disconnectedPlayers: PlayerId[];
  since: number;
};

export interface RoomSnapshot {
  code: RoomCode;
  name: string;
  isPublic: boolean;
  status: 'lobby' | 'playing' | 'finished';
  /** Host can start the game, edit rules, and reassign any seat. Passes to another connected member if the host leaves. */
  hostClientId: ClientId;
  rules: HouseRules;
  seats: Seat[];
  members: RoomMember[];
  paused: PauseInfo | null;
  game: PublicGameState | null;
  /** Events produced by the most recent game action (also in game.log); used to drive animations. */
  recentEvents: GameEvent[];
  /** Server clock at snapshot time (ms), so clients can render timers despite clock skew. */
  serverNow: number;
  /** When the current decision timer expires (turnTimerSeconds rule), or null. */
  decisionDeadline: number | null;
  /** Remaining play time in ms for the gameTimeLimitMinutes rule (pause-aware), or null. */
  timeLimitRemainingMs: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface RoomSummary {
  code: RoomCode;
  name: string;
  status: RoomSnapshot['status'];
  paused: boolean;
  playerCount: number;
  /** Seats with no controller (claimable). */
  vacantSeats: number;
  memberCount: number;
  updatedAt: number;
}

export type Ack<T = undefined> = { ok: true; data: T } | { ok: false; error: string };
export type AckFn<T = undefined> = (res: Ack<T>) => void;

/** Who a seat is handed to with seat:assign. */
export type SeatAssignTarget =
  | { kind: 'me' }
  | { kind: 'bot' }
  | { kind: 'vacant' }
  | { kind: 'client'; clientId: ClientId };

export interface ClientToServerEvents {
  /** Public rooms plus any room this client is a member of. */
  'room:list': (p: Record<string, never>, ack: AckFn<RoomSummary[]>) => void;
  'room:create': (
    p: { name: string; displayName: string; isPublic: boolean; rules?: Partial<HouseRules> },
    ack: AckFn<{ code: RoomCode }>,
  ) => void;
  /** Join as a member (or rejoin). Does not create a seat. The server then pushes room:snapshot. */
  'room:join': (p: { code: RoomCode; displayName: string }, ack: AckFn<RoomSnapshot>) => void;
  /** Leave the room. Your seats become vacant (lobby: removed). */
  'room:leave': (p: { code: RoomCode }, ack: AckFn) => void;
  /** Host only. Allowed in the lobby, or while the game is paused. */
  'room:updateRules': (p: { code: RoomCode; rules: Partial<HouseRules> }, ack: AckFn) => void;
  /** Host only, lobby only, needs 2-8 seats. */
  'room:start': (p: { code: RoomCode }, ack: AckFn) => void;
  /** Any member who controls a seat (or the host). */
  'room:pause': (p: { code: RoomCode }, ack: AckFn) => void;
  'room:resume': (p: { code: RoomCode }, ack: AckFn) => void;
  /** Host only. Deletes the room permanently. */
  'room:delete': (p: { code: RoomCode }, ack: AckFn) => void;

  /** Lobby only. Adds a seat controlled by the caller (bot: false) or by the bot (bot: true). */
  'seat:add': (
    p: { code: RoomCode; name: string; token: TokenId; color: string; bot: boolean },
    ack: AckFn<{ playerId: PlayerId }>,
  ) => void;
  /**
   * Lobby only. Allowed for: the host (any seat); the seat's controller; or the seat's originalClientId
   * while the seat is bot-controlled or vacant (so a bot may be edited only by the host or whoever added it).
   */
  'seat:update': (
    p: { code: RoomCode; playerId: PlayerId; name?: string; token?: TokenId; color?: string },
    ack: AckFn,
  ) => void;
  /** Lobby only. Same permissions as seat:update. */
  'seat:remove': (p: { code: RoomCode; playerId: PlayerId }, ack: AckFn) => void;
  /**
   * Substitution. Rules:
   * - Host may assign any seat to anyone.
   * - Any member may take ('me') a seat that is vacant, bot-controlled, or whose human is disconnected.
   * - The seat's originalClientId may always reclaim it.
   * - A seat's controller may release it ('vacant') or hand it to the bot.
   */
  'seat:assign': (p: { code: RoomCode; playerId: PlayerId; to: SeatAssignTarget }, ack: AckFn) => void;

  /** Caller must control `playerId`. Rejected while paused. expectedVersion guards against stale double-clicks. */
  'game:action': (
    p: { code: RoomCode; playerId: PlayerId; action: GameAction; expectedVersion?: number },
    ack: AckFn,
  ) => void;
}

export interface ServerToClientEvents {
  /** Sent right after connecting. Store both values; use them in the handshake auth next time. */
  session: (p: { clientId: ClientId; clientSecret: string }) => void;
  'room:snapshot': (s: RoomSnapshot) => void;
  /** Toasts, e.g. "Alice disconnected — game paused". */
  'room:notice': (n: { code: RoomCode; level: 'info' | 'warn'; message: string }) => void;
  /** The room was deleted or you were removed. */
  'room:closed': (p: { code: RoomCode; reason: string }) => void;
}

export interface HandshakeAuth {
  clientId?: ClientId;
  clientSecret?: string;
}

export const TOKENS: { id: TokenId; label: string; emoji: string }[] = [
  { id: 'car', label: 'Race Car', emoji: '🏎️' },
  { id: 'dog', label: 'Scottie Dog', emoji: '🐕' },
  { id: 'hat', label: 'Top Hat', emoji: '🎩' },
  { id: 'boot', label: 'Boot', emoji: '👢' },
  { id: 'ship', label: 'Battleship', emoji: '🚢' },
  { id: 'iron', label: 'Iron', emoji: '🧺' },
  { id: 'thimble', label: 'Thimble', emoji: '🧵' },
  { id: 'wheelbarrow', label: 'Wheelbarrow', emoji: '🛒' },
  { id: 'cat', label: 'Cat', emoji: '🐈' },
  { id: 'duck', label: 'Rubber Duck', emoji: '🦆' },
];

export const PLAYER_COLORS: string[] = [
  '#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa', '#fb8c00', '#00acc1', '#6d4c41',
];

export const MAX_SEATS = 8;
export const MIN_SEATS = 2;
