import { expect, test } from '@playwright/test';
import { actionTitle, actOnce, closeAll, expectSameState, newDevice, playUntil, readTurnNumber, RULE, setupRoom, TURN_ACTION } from '../helpers/app';

test('pause by a guest shows the overlay everywhere, blocks actions; resume continues play @core', async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], bots: 1, rules: { [RULE.botSpeed]: 300 } });
    const turnBefore = await readTurnNumber(a.page);

    await b.page.getByRole('button', { name: 'Pause game' }).click();
    for (const d of [a, b]) {
      const overlay = d.page.getByRole('dialog', { name: 'Game paused' });
      await expect(overlay).toBeVisible();
      await expect(overlay.getByText(/Paused by Carol/)).toBeVisible();
      await expect(actionTitle(d.page)).toHaveText('Game paused');
      await expect(d.page.getByRole('button', { name: TURN_ACTION }).filter({ visible: true })).toHaveCount(0);
      expect(await actOnce(d.page), `${d.name} has nothing to do while paused`).toBeNull();
      await expect(d.page.getByRole('button', { name: 'Pause game' })).toHaveCount(0);
    }
    // Nothing moves while paused (bots included).
    const frozen = await expectSameState([a, b]);
    await a.page.waitForTimeout(1500);
    expect((await expectSameState([a, b])).turn).toBe(frozen.turn);

    await a.page.getByRole('dialog', { name: 'Game paused' }).getByRole('button', { name: 'Resume game' }).click();
    for (const d of [a, b]) await expect(d.page.getByRole('dialog', { name: 'Game paused' })).toBeHidden();

    await playUntil([a, b], async () => (await readTurnNumber(a.page)) >= turnBefore + 2, { timeout: 60_000, message: 'play continues after resume' });
    await expectSameState([a, b]);
  } finally {
    await closeAll([a, b]);
  }
});
