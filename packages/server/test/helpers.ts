import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { GameAction, HouseRules, PlayerId, TokenId } from '@monopoly/engine';
import type { Ack, RoomSnapshot, ServerToClientEvents } from '@monopoly/protocol';
import { io, type Socket } from 'socket.io-client';
import { loadConfig, type Config } from '../src/config.js';
import { startServer, type RunningServer } from '../src/server.js';

export interface TestServer {
  server: RunningServer;
  url: string;
  dataDir: string;
  stop(): Promise<void>;
}

const tempDirs: string[] = [];

export function tempDataDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'monopoly-server-test-'));
  tempDirs.push(dir);
  return dir;
}

export function cleanupTempDirs(): void {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
}

export async function bootServer(dataDir = tempDataDir(), overrides: Partial<Config> = {}): Promise<TestServer> {
  const config: Config = {
    ...loadConfig({}),
    port: 0,
    host: '127.0.0.1',
    dataDir,
    webDist: null,
    logLevel: 'silent',
    rateLimit: { perSecond: 10_000, burst: 10_000 },
    ...overrides,
  };
  const server = await startServer(config);
  return { server, url: `http://127.0.0.1:${server.port}`, dataDir, stop: () => server.close() };
}

export interface Session {
  clientId: string;
  clientSecret: string;
}

type Notice = Parameters<ServerToClientEvents['room:notice']>[0];

/** A socket.io-client wrapper that records the latest snapshot per room. */
export class TestClient {
  readonly snapshots = new Map<string, RoomSnapshot>();
  readonly notices: Notice[] = [];
  readonly closed: { code: string; reason: string }[] = [];
  private listeners = new Set<() => void>();

  private constructor(
    readonly socket: Socket,
    readonly session: Session,
  ) {}

  static async connect(url: string, auth?: Partial<Session>): Promise<TestClient> {
    const socket = io(url, { auth: auth ?? {}, transports: ['websocket'], reconnection: false, forceNew: true });
    let client: TestClient | null = null;
    const early: RoomSnapshot[] = [];
    socket.on('room:snapshot', (s: RoomSnapshot) => (client ? client.onSnapshot(s) : early.push(s)));
    const session = await new Promise<Session>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('no session')), 5000);
      socket.once('session', (s: Session) => {
        clearTimeout(timer);
        resolve(s);
      });
      socket.once('connect_error', reject);
    });
    client = new TestClient(socket, session);
    socket.on('room:notice', (n: Notice) => client.notices.push(n));
    socket.on('room:closed', (c: { code: string; reason: string }) => client.closed.push(c));
    for (const s of early) client.onSnapshot(s);
    return client;
  }

  private onSnapshot(s: RoomSnapshot): void {
    this.snapshots.set(s.code, s);
    for (const l of [...this.listeners]) l();
  }

  get id(): string {
    return this.session.clientId;
  }

  raw<T = unknown>(event: string, payload: unknown): Promise<Ack<T>> {
    return new Promise((resolve) => this.socket.emit(event, payload, (res: Ack<T>) => resolve(res)));
  }

  async call<T = unknown>(event: string, payload: unknown): Promise<T> {
    const res = await this.raw<T>(event, payload);
    if (!res.ok) throw new Error(`${event} failed: ${res.error}`);
    return res.data;
  }

  snap(code: string): RoomSnapshot {
    const s = this.snapshots.get(code);
    if (!s) throw new Error(`no snapshot for ${code}`);
    return s;
  }

  waitFor(code: string, pred: (s: RoomSnapshot) => boolean, timeoutMs = 5000, label = 'condition'): Promise<RoomSnapshot> {
    return new Promise((resolve, reject) => {
      const check = () => {
        const s = this.snapshots.get(code);
        if (s && pred(s)) {
          cleanup();
          resolve(s);
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`timed out waiting for ${label}`));
      }, timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        this.listeners.delete(check);
      };
      this.listeners.add(check);
      check();
    });
  }

  close(): void {
    this.socket.disconnect();
  }

  // --- Shortcuts ---

  async createRoom(rules: Partial<HouseRules> = {}, name = 'Test room', isPublic = true): Promise<string> {
    const { code } = await this.call<{ code: string }>('room:create', { name, displayName: 'Host', isPublic, rules });
    await this.call('room:join', { code, displayName: 'Host' });
    return code;
  }

  addSeat(code: string, name: string, token: TokenId, color: string, bot = false): Promise<{ playerId: PlayerId }> {
    return this.call('seat:add', { code, name, token, color, bot });
  }

  act(code: string, playerId: PlayerId, action: GameAction, expectedVersion?: number): Promise<Ack> {
    return this.raw('game:action', { code, playerId, action, expectedVersion });
  }
}

export function currentPlayerId(s: RoomSnapshot): PlayerId {
  const p = s.game?.players[s.game.currentPlayerIndex];
  if (!p) throw new Error('no current player');
  return p.id;
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
