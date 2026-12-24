import { join } from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import type { RoomSnapshot } from '@monopoly/protocol';
import { bootServer, cleanupTempDirs, TestClient } from './helpers.js';

const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as { DatabaseSync: typeof DatabaseSyncType };

afterAll(() => cleanupTempDirs());

describe('persistence', () => {
  it('restores a room after a restart, paused, with the game intact', async () => {
    const first = await bootServer();
    const a = await TestClient.connect(first.url);
    const code = await a.createRoom({ autoPauseOnDisconnect: false, jailFine: 70 });
    const { playerId: pa } = await a.addSeat(code, 'Alice', 'car', '#e53935');
    await a.addSeat(code, 'Robo', 'dog', '#1e88e5', true);
    const lobby = await TestClient.connect(first.url);
    const lobbyCode = await lobby.createRoom({}, 'Waiting room');
    await a.call('room:start', { code });
    const before = await a.waitFor(code, (s) => s.status === 'playing');
    // Alice is first to act, so the bot is idle and the state is stable.
    a.close();
    lobby.close();
    await first.stop();

    const second = await bootServer(first.dataDir);
    try {
      const rooms = await (await fetch(`${second.url}/api/rooms`)).json();
      expect(rooms).toEqual(expect.arrayContaining([expect.objectContaining({ code, paused: true })]));
      expect(rooms).toEqual(expect.arrayContaining([expect.objectContaining({ code: lobbyCode, status: 'lobby' })]));

      const watcher = await TestClient.connect(second.url);
      const restored = await watcher.call<typeof before>('room:join', { code, displayName: 'Watcher' });
      expect(restored.status).toBe('playing');
      expect(restored.paused).toMatchObject({ reason: 'disconnect', disconnectedPlayers: [pa] });
      expect(restored.rules.jailFine).toBe(70);
      expect(restored.game).toEqual(before.game);
      expect(restored.seats.find((s) => s.playerId === pa)?.connected).toBe(false);

      // Same identity after restart; Alice is re-attached automatically and the game resumes.
      const a2 = await TestClient.connect(second.url, a.session);
      expect(a2.id).toBe(a.id);
      await a2.waitFor(code, (s) => s.paused === null, 5000, 'auto resume after restart');
      watcher.close();
      a2.close();
    } finally {
      await second.stop();
    }
  });

  it('treats bot seats saved without an originalClientId as host-only', async () => {
    const first = await bootServer();
    const host = await TestClient.connect(first.url);
    const guest = await TestClient.connect(first.url);
    const code = await host.createRoom();
    await guest.call('room:join', { code, displayName: 'Guest' });
    const { playerId: bot } = await guest.addSeat(code, 'Old bot', 'car', '#e53935', true);
    const { playerId: bot2 } = await guest.addSeat(code, 'Old bot 2', 'dog', '#1e88e5', true);
    host.close();
    guest.close();
    await first.stop();

    // Simulate a room persisted by an older server, which stored null for bot seats.
    const db = new DatabaseSync(join(first.dataDir, 'monopoly.sqlite'));
    const row = db.prepare('SELECT data FROM rooms WHERE code = ?').get(code) as { data: string };
    const data = JSON.parse(row.data) as { seats: { originalClientId: string | null }[] };
    for (const seat of data.seats) seat.originalClientId = null;
    db.prepare('UPDATE rooms SET data = ? WHERE code = ?').run(JSON.stringify(data), code);
    db.close();

    const second = await bootServer(first.dataDir);
    try {
      const host2 = await TestClient.connect(second.url, host.session);
      const guest2 = await TestClient.connect(second.url, guest.session);
      await host2.call('room:join', { code, displayName: 'Host' });
      const s = await guest2.call<RoomSnapshot>('room:join', { code, displayName: 'Guest' });
      expect(s.seats.map((x) => x.originalClientId)).toEqual([null, null]);
      expect((await guest2.raw('seat:remove', { code, playerId: bot })).ok).toBe(false);
      expect((await guest2.raw('seat:update', { code, playerId: bot, name: 'X' })).ok).toBe(false);
      await host2.call('seat:update', { code, playerId: bot, name: 'Renamed' });
      await host2.call('seat:remove', { code, playerId: bot2 });
      await host2.waitFor(code, (x) => x.seats.length === 1 && x.seats[0]!.name === 'Renamed');
      host2.close();
      guest2.close();
    } finally {
      await second.stop();
    }
  });
});
