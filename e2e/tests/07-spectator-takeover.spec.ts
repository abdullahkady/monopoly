import { expect, test } from '@playwright/test';
import { actionTitle, actOnce, closeAll, knownBug, newDevice, openRoom, playUntil, resumeIfStillPaused, RULE, setupRoom, waitForGame } from '../helpers/app';

test('spectator joins mid-game and takes over a vacated seat', async ({ browser }, testInfo) => {
  test.setTimeout(200_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  const c = await newDevice(browser, testInfo, 'Dave', { setName: false });
  try {
    const code = await setupRoom({ host: a, guests: [b], bots: 1, rules: { [RULE.botSpeed]: 200 } });

    // Carol leaves for good: her seat becomes open.
    await b.page.getByRole('button', { name: 'Menu' }).click();
    await b.page.getByRole('button', { name: 'Leave room' }).click();
    await b.page.getByRole('dialog', { name: 'Leave the game?' }).getByRole('button', { name: 'Leave' }).click();
    await b.page.waitForURL((u) => u.pathname === '/');
    const carolOnA = a.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' });
    await expect(carolOnA.getByText('Open seat')).toBeVisible();

    // Dave opens the link mid-game: he's a spectator and is offered the open seat.
    await openRoom(c, code);
    await waitForGame(c.page);
    // Carol's leaving paused the game; the pause overlay (on top of everything) offers her open seat.
    const overlayC = c.page.getByRole('dialog', { name: 'Game paused' });
    await expect(overlayC).toBeVisible();
    const fix = overlayC.locator('li').filter({ hasText: 'Carol' });
    await expect(fix.getByText('Open seat')).toBeVisible();
    await fix.getByRole('button', { name: 'Play as' }).click();

    const carolOnC = c.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' });
    await expect(carolOnC.getByText('You', { exact: true })).toBeVisible();
    await expect(carolOnA.getByText('Open seat')).toHaveCount(0);
    await resumeIfStillPaused(a.page);
    await expect(overlayC).toBeHidden();

    // Dave plays Carol's turn from device C.
    let daveActed = false;
    await playUntil(
      [a],
      async () => {
        if (!daveActed && (await actOnce(c.page))) daveActed = true;
        return daveActed;
      },
      { timeout: 90_000, message: "Dave acts for Carol's seat" },
    );
  } finally {
    await closeAll([a, b, c]);
  }
});

test('spectator can take over a bot seat mid-game', async ({ browser }, testInfo) => {
  knownBug('APP BUG: no in-game UI to take a bot-controlled seat (SpectatorActions lists vacant seats only)');
  test.setTimeout(120_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const c = await newDevice(browser, testInfo, 'Dave');
  try {
    const code = await setupRoom({ host: a, bots: 2, rules: { [RULE.botSpeed]: 300 } });
    await openRoom(c, code);
    await waitForGame(c.page);
    await expect(actionTitle(c.page)).toBeVisible();
    // Protocol: "Any member may take ('me') a seat that is vacant, bot-controlled, or whose human is disconnected."
    const take = c.page.getByRole('button', { name: /^(Play as|Take over|Take seat)/ });
    await expect(take.first(), 'spectator should be offered a bot seat to take over').toBeVisible({ timeout: 10_000 });
    await take.first().click();
    await expect(c.page.locator('button[aria-expanded]').getByText('You', { exact: true })).toBeVisible();
  } finally {
    await closeAll([a, c]);
  }
});
