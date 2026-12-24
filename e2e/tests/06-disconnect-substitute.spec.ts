import { expect, test } from '@playwright/test';
import {
  actOnce,
  closeAll,
  currentPlayerName,
  knownBug,
  newDevice,
  playUntil,
  readPlayers,
  reopenPage,
  resumeIfStillPaused,
  RULE,
  setupRoom,
  waitForGame,
} from '../helpers/app';

test('disconnect pauses; host hands seat to bot; bot plays; same device reclaims the seat', async ({ browser }, testInfo) => {
  knownBug('APP BUG: a returning player has no UI to reclaim their seat once it was handed to the bot');
  test.setTimeout(200_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    const code = await setupRoom({ host: a, guests: [b], bots: 1, rules: { [RULE.botSpeed]: 200 } });

    // B's device goes away (tab closed). Its context (localStorage identity) is kept.
    await b.page.close();
    const overlay = a.page.getByRole('dialog', { name: 'Game paused' });
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText(/Carol lost connection/)).toBeVisible();
    const fix = overlay.locator('li').filter({ hasText: 'Carol' });
    await expect(fix.getByText('Disconnected')).toBeVisible();
    await expect(a.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' }).getByText('Offline')).toBeVisible();

    // Host hands Carol's seat to the bot; the game resumes (automatically or via Resume).
    await fix.getByRole('button', { name: 'Bot' }).click();
    await expect(a.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' }).getByText('Bot', { exact: true })).toBeVisible();
    await resumeIfStillPaused(a.page);

    // The bot plays Carol's turn: Carol becomes the current player and then the turn moves on.
    let sawCarol = false;
    const carolCash: number[] = [];
    await playUntil(
      [a],
      async () => {
        const cur = await currentPlayerName(a.page);
        if (cur === 'Carol') {
          sawCarol = true;
          carolCash.push((await readPlayers(a.page)).find((p) => p.name === 'Carol')!.cash);
        }
        return sawCarol && cur !== 'Carol';
      },
      { timeout: 90_000, message: "the bot to play Carol's turn" },
    );

    // Carol comes back on the same device (same identity) and reclaims her seat.
    const page = await reopenPage(b);
    await page.goto(`/room/${code}`);
    await waitForGame(page);
    const carolCard = page.locator('button[aria-expanded]').filter({ hasText: 'Carol' });
    await expect(carolCard.getByText('Bot', { exact: true })).toBeVisible();
    const reclaim = page.getByRole('button', { name: /^(Play as Carol|Play as|Take back|Reclaim|Take over)/ });
    await expect(reclaim.first(), 'a returning player should be offered their old seat back').toBeVisible({ timeout: 10_000 });
    await reclaim.first().click();
    await expect(carolCard.getByText('You', { exact: true })).toBeVisible();
    await expect(a.page.locator('button[aria-expanded]').filter({ hasText: 'Carol' }).getByText('Bot', { exact: true })).toHaveCount(0);

    // And she can play her next turn from device B.
    let carolActed = false;
    await playUntil(
      [a, { ...b, page }],
      async () => {
        if (!carolActed && (await actOnce(page))) carolActed = true;
        return carolActed;
      },
      { timeout: 90_000, message: 'Carol acts from device B after reclaiming' },
    );
  } finally {
    await closeAll([a, b]);
  }
});
