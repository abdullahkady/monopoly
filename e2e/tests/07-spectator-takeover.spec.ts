import { expect, test } from '@playwright/test';
import { actionTitle, actOnce, closeAll, newDevice, openRoom, playerCard, playUntil, resumeIfStillPaused, RULE, setupRoom, waitForGame } from '../helpers/app';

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

test('spectator can take over a bot seat mid-game (after confirming) and then plays it', async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const c = await newDevice(browser, testInfo, 'Dave');
  try {
    const code = await setupRoom({ host: a, bots: 2, rules: { [RULE.botSpeed]: 300 } });
    await openRoom(c, code);
    await waitForGame(c.page);
    await expect(actionTitle(c.page)).toBeVisible();
    // Protocol: "Any member may take ('me') a seat that is vacant, bot-controlled, or whose human is disconnected."
    const take = c.page.getByTestId('seat-takeovers').getByRole('button', { name: /^Play as / });
    await expect(take, 'spectator should be offered both bot seats').toHaveCount(2, { timeout: 10_000 });
    // textContent: innerText applies CSS text-transform (retro buttons are uppercase).
    const botName = ((await take.first().textContent()) ?? '').replace(/^Play as /, '').trim();
    const botCardOnA = playerCard(a.page, botName);
    await expect(botCardOnA.getByText('Bot', { exact: true })).toBeVisible();

    // Taking a seat from the bot asks first; cancelling changes nothing.
    await take.first().click();
    const confirm = c.page.getByRole('dialog', { name: `Play as ${botName}?` });
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Cancel' }).click();
    await expect(confirm).toBeHidden();
    await expect(botCardOnA.getByText('Bot', { exact: true })).toBeVisible();

    await take.first().click();
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: `Play as ${botName}` }).click();
    await expect(confirm).toBeHidden();
    const botCardOnC = playerCard(c.page, botName);
    await expect(botCardOnC.getByText('You', { exact: true })).toBeVisible();
    await expect(botCardOnA.getByText('Bot', { exact: true })).toHaveCount(0);
    // Dave now holds a seat: no more spectator take-over offers.
    await expect(c.page.getByTestId('seat-takeovers')).toHaveCount(0);

    // Dave plays the seat from device C when its turn comes.
    let daveActed = false;
    await playUntil(
      [a],
      async () => {
        if (!daveActed && (await actOnce(c.page))) daveActed = true;
        return daveActed;
      },
      { timeout: 90_000, message: `Dave acts for ${botName}` },
    );
  } finally {
    await closeAll([a, c]);
  }
});
