import { afterAll, describe, expect, it } from 'vitest';
import { bootServer, cleanupTempDirs, TestClient } from './helpers.js';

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
});
