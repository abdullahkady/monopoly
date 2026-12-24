import type { ClientToServerEvents, ServerToClientEvents } from '@monopoly/protocol';
import type { Server, Socket } from 'socket.io';

export interface SocketData {
  clientId: string;
}

export type AppServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
export type AppSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
