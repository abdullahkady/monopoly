import { afterAll, describe, expect, it } from 'vitest';
import { bootServer, cleanupTempDirs, TestClient } from './helpers.js';

afterAll(() => cleanupTempDirs());

describe('bots', () => {
  it(
    'plays a bot-only game to completion without blocking the event loop',
    async () => {
      const t = await bootServer();
      const host = await TestClient.connect(t.url);
      try {
        // The time limit is a backstop: bots that never complete a colour set can play forever.
        const code = await host.createRoom({ botDelayMs: 0, startingCash: 500, gameTimeLimitMinutes: 0.2 });
        await host.addSeat(code, 'Bot A', 'car', '#e53935', true);
        await host.addSeat(code, 'Bot B', 'dog', '#1e88e5', true);
        await host.addSeat(code, 'Bot C', 'hat', '#43a047', true);
        await host.call('room:start', { code });

        // The server must stay responsive while bots play.
        let healthChecks = 0;
        const started = Date.now();
        const poll = setInterval(() => {
          fetch(`${t.url}/api/health`).then(
            (r) => r.ok && healthChecks++,
            () => {},
          );
        }, 200);
        const end = await host.waitFor(code, (s) => s.status === 'finished', 50_000, 'game over');
        clearInterval(poll);
        if (end.game?.endReason !== 'bankruptcy') {
          console.warn(`bot-only game ended by ${end.game?.endReason} after ${end.game?.turnNumber} turns`);
        }

        expect(end.game?.phase).toBe('game-over');
        expect(end.game?.winner).toBeTruthy();
        expect(end.paused).toBeNull();
        if (Date.now() - started > 1500) expect(healthChecks).toBeGreaterThan(0);
      } finally {
        host.close();
        await t.stop();
      }
    },
    60_000,
  );
});
