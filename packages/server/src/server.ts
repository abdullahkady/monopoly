import { createServer as createHttpServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Server } from 'socket.io';
import { isCorsOriginAllowed, type Config } from './config.js';
import { Store } from './db.js';
import { createHttpApp } from './http.js';
import { createLogger } from './log.js';
import { RoomManager } from './rooms/RoomManager.js';
import { registerSocketHandlers } from './socket.js';
import type { AppServer } from './types.js';

export interface RunningServer {
  port: number;
  rooms: RoomManager;
  /** Stops accepting connections, flushes rooms to disk and closes the database. */
  close(): Promise<void>;
}

/** Express + Socket.IO on one port, backed by SQLite. */
export async function startServer(config: Config): Promise<RunningServer> {
  const log = createLogger(config.logLevel);
  const store = new Store(config.dataDir);
  let rooms: RoomManager | null = null;
  // Socket.IO must attach after Express so it can intercept /socket.io requests before Express sees them.
  const httpServer = createHttpServer(createHttpApp(config, () => rooms?.listPublic() ?? [], log));
  const io: AppServer = new Server(httpServer, {
    serveClient: false,
    maxHttpBufferSize: 64 * 1024,
    pingInterval: 10_000,
    pingTimeout: 8_000,
    cors: {
      origin: (origin, cb) => cb(null, origin ? isCorsOriginAllowed(config, origin) : false),
    },
  });
  rooms = new RoomManager(io, store, config, log);
  rooms.start();
  registerSocketHandlers(io, rooms, store, config, log);

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(config.port, config.host, () => {
      httpServer.off('error', reject);
      resolve();
    });
  });
  const port = (httpServer.address() as AddressInfo).port;
  log.info('server listening', { host: config.host, port, webDist: config.webDist ?? '(none)', dataDir: config.dataDir });

  let closing: Promise<void> | null = null;
  const manager = rooms;
  const close = () =>
    (closing ??= (async () => {
      manager.close();
      await new Promise<void>((resolve) => {
        io.close(() => resolve());
        httpServer.closeAllConnections?.();
      });
      store.close();
      log.info('server stopped');
    })());

  return { port, rooms: manager, close };
}
