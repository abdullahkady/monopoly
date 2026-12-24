import { expect, test, type Page } from '@playwright/test';
import { btn, closeAll, newDevice, playUntil, RE, readState, readTurnNumber, RULE, setupRoom, waitForGame } from '../helpers/app';

async function switchTheme(page: Page, theme: 'Retro' | 'Modern') {
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.getByRole('button', { name: 'Appearance' }).click();
  const sheet = page.getByRole('dialog', { name: 'Appearance' });
  await sheet.getByRole('radio', { name: new RegExp(`^${theme}`) }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase());
  await waitForGame(page);
  // Close whatever sheets are still open (appearance + menu) in the new theme.
  for (let i = 0; i < 3 && (await page.getByRole('dialog').count()) > 0; i++) {
    const close = page.getByRole('dialog').last().getByRole('button', { name: 'Close' });
    if (await close.count()) await close.first().click();
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
  }
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('switching to retro mid-game keeps the state and the turn buttons work; switch back @core', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  try {
    await setupRoom({ host: a, bots: 1, rules: { [RULE.botSpeed]: 200 } });
    const idle = async () => (await btn(a.page, RE.roll).count()) > 0;
    await playUntil([{ device: a, strategy: { onOffer: 'buy' } }], async () => (await readTurnNumber(a.page)) >= 3 && (await idle()), {
      timeout: 90_000,
      message: "turn 3, Alice's roll",
    });
    const before = await readState(a.page);

    await switchTheme(a.page, 'Retro');
    expect(await readState(a.page)).toEqual(before);
    await expect(btn(a.page, RE.roll)).toBeVisible();

    // Play two of Alice's turns in retro (roll / buy / end turn).
    await playUntil([a], async () => (await readTurnNumber(a.page)) >= before.turn + 2 && (await idle()), {
      timeout: 90_000,
      message: 'two more turns in retro',
    });
    const mid = await readState(a.page);
    expect(mid.turn).toBeGreaterThan(before.turn);

    await switchTheme(a.page, 'Modern');
    expect(await readState(a.page)).toEqual(mid);
    await playUntil([a], async () => (await readTurnNumber(a.page)) >= mid.turn + 1, { timeout: 60_000, message: 'play continues in modern' });
    expect(a.alerts).toEqual([]);
  } finally {
    await closeAll([a]);
  }
});
