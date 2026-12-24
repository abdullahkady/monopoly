import { io, type Socket } from 'socket.io-client';
import type {
  Ack,
  ClientToServerEvents,
  HandshakeAuth,
  RoomCode,
  ServerToClientEvents,
} from '@monopoly/protocol';
import { useCoreStore } from './store';
import { readJson, STORAGE_KEYS, writeJson } from './storage';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;
export type RequestName = keyof ClientToServerEvents;
export type RequestPayload<E extends RequestName> = Parameters<ClientToServerEvents[E]>[0];
export type RequestResult<E extends RequestName> =
  Parameters<ClientToServerEvents[E]>[1] extends (res: Ack<infer T>) => void ? T : never;

/**
 * Handles requests for a room that lives in this browser instead of on the server
 * (the dev mock). Receives the same event names and payloads as the socket.
 */
export type LocalRoomHandler = <E extends RequestName>(
  event: E,
  payload: RequestPayload<E>,
) => Promise<Ack<RequestResult<E>>>;

const REQUEST_TIMEOUT_MS = 10_000;

let socket: AppSocket | null = null;
const localRooms = new Map<RoomCode, LocalRoomHandler>();

function loadAuth(): HandshakeAuth {
  const auth = readJson<HandshakeAuth | null>(STORAGE_KEYS.auth, null);
  return auth && typeof auth.clientId === 'string' && typeof auth.clientSecret === 'string'
    ? { clientId: auth.clientId, clientSecret: auth.clientSecret }
    : {};
}

function createSocket(): AppSocket {
  const store = useCoreStore.getState;
  const s: AppSocket = io({
    autoConnect: false,
    // Re-read on every (re)connect so a freshly issued session is used.
    auth: (cb) => cb(loadAuth() as Record<string, unknown>),
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
  });

  s.on('connect', () => {
    store().setConnection('connected');
    store().bumpEpoch();
  });
  s.on('disconnect', (reason) => {
    store().setConnection(reason === 'io client disconnect' ? 'idle' : 'reconnecting');
  });
  s.on('connect_error', (err) => {
    // The server rejected our credentials (e.g. its database was reset): drop them and start fresh.
    if (/auth|session|secret/i.test(err.message)) {
      writeJson(STORAGE_KEYS.auth, null);
      store().setClientId(null);
    }
    store().setConnection(s.active ? 'reconnecting' : 'offline');
    if (!s.active) setTimeout(() => s.connect(), 2000);
  });

  s.on('session', ({ clientId, clientSecret }) => {
    writeJson(STORAGE_KEYS.auth, { clientId, clientSecret });
    store().setClientId(clientId);
  });
  s.on('room:snapshot', (snapshot) => store().applySnapshot(snapshot));
  s.on('room:notice', ({ code, level, message }) => store().pushNotice({ code, level, message }));
  s.on('room:closed', ({ code, reason }) => {
    store().closeRoom(code, reason);
    store().removeRecentRoom(code);
    store().pushNotice({ code, level: 'warn', message: reason });
  });

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      if (!s.connected) s.connect();
    });
  }
  return s;
}

/** The single Socket.IO client. Created lazily; call `connect()` to open it. */
export function getSocket(): AppSocket {
  socket ??= createSocket();
  return socket;
}

export function connect(): void {
  const s = getSocket();
  if (s.connected || s.active) return;
  useCoreStore.getState().setConnection('connecting');
  s.connect();
}

export function disconnect(): void {
  socket?.disconnect();
}

/** Route requests for `code` to an in-browser handler (dev mock). Returns an unregister function. */
export function registerLocalRoom(code: RoomCode, handler: LocalRoomHandler): () => void {
  localRooms.set(code, handler);
  return () => {
    if (localRooms.get(code) === handler) localRooms.delete(code);
  };
}

export function isLocalRoom(code: RoomCode): boolean {
  return localRooms.has(code);
}

interface LooseEmitter {
  emit(event: string, payload: unknown, ack: (err: Error | null, res: Ack<unknown>) => void): void;
}

/**
 * Emit a client→server event and resolve with its ack. Never rejects: transport failures and
 * timeouts resolve to `{ ok: false, error }`.
 */
export function request<E extends RequestName>(
  event: E,
  payload: RequestPayload<E>,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<Ack<RequestResult<E>>> {
  const code = (payload as { code?: unknown }).code;
  const local = typeof code === 'string' ? localRooms.get(code) : undefined;
  if (local) return local(event, payload);

  const s = getSocket();
  connect();
  return new Promise((resolve) => {
    (s.timeout(timeoutMs) as unknown as LooseEmitter).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: 'The server did not respond. Check your connection and try again.' });
      else resolve(res as Ack<RequestResult<E>>);
    });
  });
}
