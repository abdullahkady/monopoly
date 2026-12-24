import { expect, test } from '@playwright/test';
import {
  actOnce,
  closeAll,
  currentPlayerName,
  newDevice,
  playerCard,
  playUntil,
  readPlayers,
  reopenPage,
  resumeIfStillPaused,
  RULE,
  setupRoom,
  waitForGame,
} from '../helpers/app';

test('disconnect pauses; host hands seat to bot; bot plays; same device reclaims the seat', async ({ browser }, testInfo) => {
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
    const fix = overlay.locator('[data-testid^="seat-fix-"]').filter({ hasText: 'Carol' });
    await expect(fix.getByText('Disconnected')).toBeVisible();
    await expect(playerCard(a.page, 'Carol').getByText('Offline')).toBeVisible();

    // Host hands Carol's seat to the bot; the game resumes (automatically or via Resume).
    await fix.getByRole('button', { name: 'Bot' }).click();
    await expect(playerCard(a.page, 'Carol').getByText('Bot', { exact: true })).toBeVisible();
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

    // Carol comes back on the same device (same identity): she's offered her seat back, both in the
    // action bar and on her player card, without any confirmation.
    const page = await reopenPage(b);
    await page.goto(`/room/${code}`);
    await waitForGame(page);
    const carolCard = playerCard(page, 'Carol');
    await expect(carolCard.getByText('Bot', { exact: true })).toBeVisible();
    await expect(carolCard.getByRole('button', { name: /^Take back your seat/ })).toBeVisible();
    const reclaim = page.getByRole('button', { name: /^Take back your seat/ });
    await expect(reclaim.first(), 'a returning player should be offered their old seat back').toBeVisible({ timeout: 10_000 });
    expect(await reclaim.count(), 'action bar + player card').toBeGreaterThanOrEqual(2);
    await page.getByTestId('seat-takeovers').getByRole('button', { name: /^Take back your seat/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(carolCard.getByText('You', { exact: true })).toBeVisible();
    await expect(reclaim).toHaveCount(0);
    await expect(playerCard(a.page, 'Carol').getByText('Bot', { exact: true })).toHaveCount(0);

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
