import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';

// Loaded at runtime: some bundlers/test runners don't recognise the prefix-only `node:sqlite` module.
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');

export interface ClientRow {
  client_id: string;
  secret_hash: string;
  display_name: string;
}

export interface RoomRow {
  code: string;
  data: string;
  status: string;
  is_public: number;
  updated_at: number;
}

const DAY = 24 * 60 * 60 * 1000;

/** SQLite persistence (`$DATA_DIR/monopoly.sqlite`). All queries are parameterised. */
export class Store {
  private db: DatabaseSyncType;

  constructor(dataDir: string) {
    mkdirSync(dataDir, { recursive: true });
    this.db = new DatabaseSync(join(dataDir, 'monopoly.sqlite'));
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA busy_timeout = 5000;
      CREATE TABLE IF NOT EXISTS clients (
        client_id    TEXT PRIMARY KEY,
        secret_hash  TEXT NOT NULL,
        display_name TEXT NOT NULL DEFAULT '',
        created_at   INTEGER NOT NULL,
        last_seen    INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS rooms (
        code       TEXT PRIMARY KEY,
        data       TEXT NOT NULL,
        status     TEXT NOT NULL,
        is_public  INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS rooms_status ON rooms(status);
    `);
  }

  getClient(clientId: string): ClientRow | undefined {
    return this.db
      .prepare('SELECT client_id, secret_hash, display_name FROM clients WHERE client_id = ?')
      .get(clientId) as ClientRow | undefined;
  }

  insertClient(clientId: string, secretHash: string, now: number): void {
    this.db
      .prepare('INSERT INTO clients (client_id, secret_hash, display_name, created_at, last_seen) VALUES (?, ?, ?, ?, ?)')
      .run(clientId, secretHash, '', now, now);
  }

  touchClient(clientId: string, now: number): void {
    this.db.prepare('UPDATE clients SET last_seen = ? WHERE client_id = ?').run(now, clientId);
  }

  setDisplayName(clientId: string, name: string): void {
    this.db.prepare('UPDATE clients SET display_name = ? WHERE client_id = ?').run(name, clientId);
  }

  saveRooms(rows: RoomRow[]): void {
    if (rows.length === 0) return;
    const stmt = this.db.prepare(
      `INSERT INTO rooms (code, data, status, is_public, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(code) DO UPDATE SET data = excluded.data, status = excluded.status,
         is_public = excluded.is_public, updated_at = excluded.updated_at`,
    );
    this.db.exec('BEGIN');
    try {
      for (const r of rows) stmt.run(r.code, r.data, r.status, r.is_public, r.updated_at);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  deleteRoom(code: string): void {
    this.db.prepare('DELETE FROM rooms WHERE code = ?').run(code);
  }

  roomExists(code: string): boolean {
    return this.db.prepare('SELECT 1 FROM rooms WHERE code = ?').get(code) !== undefined;
  }

  loadRoom(code: string): RoomRow | undefined {
    return this.db.prepare('SELECT * FROM rooms WHERE code = ?').get(code) as RoomRow | undefined;
  }

  loadActiveRooms(): RoomRow[] {
    return this.db.prepare("SELECT * FROM rooms WHERE status != 'finished'").all() as unknown as RoomRow[];
  }

  /** Deletes rooms untouched for 30 days and clients unseen for 90 days. Returns deleted room codes. */
  gc(now: number): string[] {
    const cutoff = now - 30 * DAY;
    const codes = (this.db.prepare('SELECT code FROM rooms WHERE updated_at < ?').all(cutoff) as { code: string }[]).map(
      (r) => r.code,
    );
    this.db.prepare('DELETE FROM rooms WHERE updated_at < ?').run(cutoff);
    this.db.prepare('DELETE FROM clients WHERE last_seen < ?').run(now - 90 * DAY);
    return codes;
  }

  close(): void {
    if (this.db.isOpen) this.db.close();
  }
}
