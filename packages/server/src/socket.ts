import type { HouseRules } from '@monopoly/engine';
import type { Ack, ClientToServerEvents } from '@monopoly/protocol';
import type { Config } from './config.js';
import type { Store } from './db.js';
import { authenticate } from './identity.js';
import type { Logger } from './log.js';
import type { RoomManager } from './rooms/RoomManager.js';
import type { AppServer, AppSocket } from './types.js';
import * as v from './validate.js';

class TokenBucket {
  private tokens: number;
  private last = Date.now();

  constructor(
    private perSecond: number,
    private burst: number,
  ) {
    this.tokens = burst;
  }

  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.burst, this.tokens + ((now - this.last) / 1000) * this.perSecond);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

type Handler = (payload: unknown, socket: AppSocket) => unknown;

/** Wires identity and every ClientToServerEvents handler onto the Socket.IO server. */
export function registerSocketHandlers(io: AppServer, rooms: RoomManager, store: Store, config: Config, log: Logger): void {
  io.on('connection', (socket) => {
    let identity;
    try {
      identity = authenticate(store, socket.handshake.auth, Date.now());
    } catch (err) {
      log.error('authentication failed', { err });
      socket.disconnect(true);
      return;
    }
    socket.data.clientId = identity.clientId;
    socket.emit('session', { clientId: identity.clientId, clientSecret: identity.clientSecret });

    const bucket = new TokenBucket(config.rateLimit.perSecond, config.rateLimit.burst);
    const on = (event: keyof ClientToServerEvents, handler: Handler) => {
      (socket as unknown as { on(ev: string, fn: (...args: unknown[]) => void): void }).on(event, (...args) => {
        const last = args[args.length - 1];
        const ack = typeof last === 'function' ? (last as (res: Ack<unknown>) => void) : () => {};
        const payload = typeof args[0] === 'function' ? undefined : args[0];
        if (!bucket.take()) {
          ack({ ok: false, error: 'Too many requests; slow down' });
          return;
        }
        try {
          ack({ ok: true, data: handler(payload, socket) as unknown });
        } catch (err) {
          if (err instanceof v.UserError) {
            ack({ ok: false, error: err.message });
          } else {
            log.error('handler failed', { event, clientId: socket.data.clientId, err });
            ack({ ok: false, error: 'Internal server error' });
          }
        }
      });
    };
    const me = () => socket.data.clientId;

    on('room:list', () => rooms.listFor(me()));

    on('room:create', (raw) => {
      const p = v.obj(raw);
      const displayName = v.requiredName(p.displayName, 'Your name');
      const name = v.sanitizeName(p.name, v.ROOM_NAME_MAX) || `${displayName}'s game`;
      const rules = p.rules === undefined ? undefined : (v.obj(p.rules, 'rules') as Partial<HouseRules>);
      const code = rooms.createRoom(me(), { name, displayName, isPublic: v.bool(p.isPublic, 'isPublic'), rules });
      return { code };
    });

    on('room:join', (raw) => {
      const p = v.obj(raw);
      return rooms.joinRoom(me(), v.roomCode(p.code), v.sanitizeName(p.displayName));
    });

    on('room:leave', (raw) => {
      rooms.leaveRoom(me(), v.roomCode(v.obj(raw).code), socket);
    });

    on('room:updateRules', (raw) => {
      const p = v.obj(raw);
      rooms.requireRoom(v.roomCode(p.code)).updateRules(me(), v.obj(p.rules, 'rules'));
    });

    on('room:start', (raw) => rooms.requireRoom(v.roomCode(v.obj(raw).code)).start(me()));
    on('room:pause', (raw) => rooms.requireRoom(v.roomCode(v.obj(raw).code)).pause(me()));
    on('room:resume', (raw) => rooms.requireRoom(v.roomCode(v.obj(raw).code)).resume(me()));
    on('room:delete', (raw) => rooms.deleteRoom(me(), v.roomCode(v.obj(raw).code)));

    on('seat:add', (raw) => {
      const p = v.obj(raw);
      const room = rooms.requireRoom(v.roomCode(p.code));
      const playerId = room.addSeat(me(), {
        name: v.requiredName(p.name, 'Player name'),
        token: v.token(p.token),
        color: v.color(p.color),
        bot: v.bool(p.bot, 'bot'),
      });
      return { playerId };
    });

    on('seat:update', (raw) => {
      const p = v.obj(raw);
      const room = rooms.requireRoom(v.roomCode(p.code));
      room.updateSeat(me(), v.id(p.playerId, 'player id'), {
        name: p.name === undefined ? undefined : v.requiredName(p.name, 'Player name'),
        token: p.token === undefined ? undefined : v.token(p.token),
        color: p.color === undefined ? undefined : v.color(p.color),
      });
    });

    on('seat:remove', (raw) => {
      const p = v.obj(raw);
      rooms.requireRoom(v.roomCode(p.code)).removeSeat(me(), v.id(p.playerId, 'player id'));
    });

    on('seat:assign', (raw) => {
      const p = v.obj(raw);
      rooms.requireRoom(v.roomCode(p.code)).assignSeat(me(), v.id(p.playerId, 'player id'), v.assignTarget(p.to));
    });

    on('game:action', (raw) => {
      const p = v.obj(raw);
      const room = rooms.requireRoom(v.roomCode(p.code));
      const expected = p.expectedVersion === undefined ? undefined : v.int(p.expectedVersion, 'expectedVersion', 0, Number.MAX_SAFE_INTEGER);
      room.act(me(), v.id(p.playerId, 'player id'), v.gameAction(p.action), expected);
    });

    socket.on('disconnect', () => {
      try {
        rooms.detach(socket);
      } catch (err) {
        log.error('detach failed', { err });
      }
    });

    try {
      rooms.attach(socket);
    } catch (err) {
      log.error('attach failed', { err });
    }
  });
}
