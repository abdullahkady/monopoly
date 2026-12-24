import { expect, test, type Page } from '@playwright/test';
import { closeAll, knownBug, newDevice, RULE, setupRoom } from '../helpers/app';

/** Host: pause, open "Rules & menu" from the pause overlay and switch the rule editor on. */
async function openRuleEditorWhilePaused(page: Page) {
  await page.getByRole('button', { name: 'Pause game' }).click();
  const overlay = page.getByRole('dialog', { name: 'Game paused' });
  await expect(overlay).toBeVisible();
  await overlay.getByRole('button', { name: 'Rules & menu' }).click();
  const menu = page.getByRole('dialog', { name: 'Rules room' });
  await menu.getByRole('button', { name: 'Edit rules (game is paused)' }).click();
  return { overlay, menu };
}

test('host changes the jail fine while paused; everyone sees it and the game uses it', async ({ browser }, testInfo) => {
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], bots: 1, rules: { [RULE.botSpeed]: 300 }, roomName: 'Rules room' });

    // Rules can't be edited while the game runs.
    await a.page.getByRole('button', { name: 'Menu' }).click();
    const running = a.page.getByRole('dialog', { name: 'Rules room' });
    await expect(running).toBeVisible();
    await expect(running.getByRole('button', { name: /^Edit rules/ })).toHaveCount(0);
    await running.getByRole('button', { name: 'Close' }).click();

    const { overlay, menu } = await openRuleEditorWhilePaused(a.page);
    const fine = menu.getByRole('textbox', { name: RULE.jailFine, exact: true });
    await fine.fill('100');
    await fine.press('Enter');
    await expect(fine).toHaveValue('100');
    await expect(a.page.getByRole('alert')).toHaveCount(0);

    // Carol (not host) sees the new jail fine and can't edit.
    await b.page.getByRole('dialog', { name: 'Game paused' }).getByRole('button', { name: 'Menu' }).click();
    const bMenu = b.page.getByRole('dialog', { name: 'Rules room' });
    await expect(bMenu.locator('li').filter({ hasText: RULE.jailFine })).toContainText('$100');
    await expect(bMenu.getByRole('button', { name: /^Edit rules/ })).toHaveCount(0);
    await bMenu.getByRole('button', { name: 'Close' }).click();

    await menu.getByRole('button', { name: 'Close' }).click();
    await overlay.getByRole('button', { name: 'Resume game' }).click();
    await expect(overlay).toBeHidden();
    await expect(b.page.getByRole('dialog', { name: 'Game paused' })).toBeHidden();

    // In-game text uses the new fine.
    await b.page.getByRole('main').getByRole('button', { name: /Jail|Visiting/ }).first().click();
    await expect(b.page.getByRole('dialog').getByText(/paying \$100/)).toBeVisible();
  } finally {
    await closeAll([a, b]);
  }
});

test('"Houses in bank" cannot be changed mid-game (locked or refused, UI shows the real value)', async ({ browser }, testInfo) => {
  knownBug('APP BUG: after the server refuses the change, the focused field keeps showing the refused value');
  const a = await newDevice(browser, testInfo, 'Alice');
  try {
    await setupRoom({ host: a, bots: 1, rules: { [RULE.botSpeed]: 300 }, roomName: 'Rules room' });
    const { menu } = await openRuleEditorWhilePaused(a.page);
    const houses = menu.getByRole('textbox', { name: RULE.housesInBank, exact: true });
    await expect(houses).toHaveValue('32');
    if (await houses.isEnabled()) {
      testInfo.annotations.push({ type: 'ux', description: '"Houses in bank" is editable mid-game; refused only after submit.' });
      await houses.fill('20');
      await houses.press('Enter');
      await expect(a.page.getByRole('alert').filter({ hasText: /before the game starts/i })).toBeVisible();
      await expect(houses, 'field should show the value actually in effect').toHaveValue('32', { timeout: 3_000 });
    }
  } finally {
    await closeAll([a]);
  }
});
