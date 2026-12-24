import { expect, test } from '@playwright/test';
import { btn, closeAll, expectSameState, newDevice, playUntil, RE, readState, resumeIfStillPaused, readTurnNumber, RULE, setupRoom, waitForGame } from '../helpers/app';
import { createServer } from '../helpers/server';

test('server crash + restart: game restored paused, state and seats intact, play continues', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  // Main server is on E2E_PORT (default 3300); own instances use the next ports.
  const port = Number(process.env.E2E_PORT ?? 3300) + 1 + testInfo.workerIndex;
  const server = createServer({ port, name: `persist-${port}` });
  await server.start();
  const baseURL = server.url;
  const a = await newDevice(browser, testInfo, 'Alice', { baseURL });
  const b = await newDevice(browser, testInfo, 'Carol', { baseURL });
  try {
    const code = await setupRoom({ host: a, guests: [b], bots: 1, rules: { [RULE.botSpeed]: 200 } });

    // Play a few turns (buying), stop when a human is about to roll (game idle).
    await playUntil(
      [a, b],
      async () => (await readTurnNumber(a.page)) >= 4 && ((await btn(a.page, RE.roll).count()) > 0 || (await btn(b.page, RE.roll).count()) > 0),
      { timeout: 120_000, message: 'turn 4 with a human to roll' },
    );
    const before = await expectSameState([a, b]);
    expect(before.owned.length, 'some property was bought').toBeGreaterThan(0);

    // Crash the server (SIGKILL, no graceful flush) after the debounced save had time to run.
    await a.page.waitForTimeout(1_000);
    await server.kill();
    await expect(a.page.getByRole('status').filter({ hasText: /Connection lost|Can't reach the server/ })).toBeVisible();

    // Keep B offline so we can observe the restored "paused" state from A alone.
    await b.context.setOffline(true);
    await server.start();
    await a.page.reload();
    await waitForGame(a.page);
    const overlay = a.page.getByRole('dialog', { name: 'Game paused' });
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText(/Carol.*lost connection/)).toBeVisible();
    expect(await readState(a.page)).toEqual(before);
    await expect(a.page.locator('button[aria-expanded]').filter({ hasText: 'Alice' }).getByText('You', { exact: true })).toBeVisible();

    // B comes back with the same identity and still holds Carol's seat.
    await b.context.setOffline(false);
    await b.page.goto(`/room/${code}`);
    await waitForGame(b.page);
    await expect(b.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' }).getByText('You', { exact: true })).toBeVisible();
    await resumeIfStillPaused(a.page);
    await expect(b.page.getByRole('dialog', { name: 'Game paused' })).toBeHidden();
    expect(await readState(b.page)).toEqual(before);

    await playUntil([a, b], async () => (await readTurnNumber(a.page)) >= before.turn + 2, { timeout: 60_000, message: 'play continues after restart' });
    await expectSameState([a, b]);
  } finally {
    await closeAll([a, b]);
    await server.stop();
  }
});
