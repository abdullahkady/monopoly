import { expect, test } from '@playwright/test';
import { actionTitle, addBot, closeAll, createRoom, newDevice, RULE, startGame } from '../helpers/app';

test('bot-only game at full speed reaches the game-over screen', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const a = await newDevice(browser, testInfo, 'Host');
  try {
    await createRoom(a.page, { rules: { [RULE.botSpeed]: 0, [RULE.timeLimit]: 1 } });
    for (let i = 0; i < 3; i++) await addBot(a.page);
    await startGame(a.page);
    await expect(actionTitle(a.page)).toHaveText(/Watching|is thinking…|Waiting for/);
    await expect(a.page.getByRole('button', { name: 'Pause game' })).toHaveCount(1); // host may pause

    const over = a.page.getByRole('dialog', { name: 'Game over' });
    await expect(over).toBeVisible({ timeout: 150_000 });
    await expect(over.getByText(/Winner|Game over/).first()).toBeVisible();
    await expect(over.getByText(/1st/)).toBeVisible();
    await over.getByRole('button', { name: 'View board' }).click();
    await expect(actionTitle(a.page)).toHaveText(/ wins!$|^Game over$/);
    await expect(a.page.getByRole('button', { name: 'Final standings' })).toBeVisible();
    expect(a.alerts).toEqual([]);
  } finally {
    await closeAll([a]);
  }
});
