import { expect, test, type Page } from '@playwright/test';
import { closeAll, expectSameState, newDevice, playUntil, readOwnership, readPlayers, RULE, setupRoom } from '../helpers/app';

async function cash(page: Page) {
  return Object.fromEntries((await readPlayers(page)).map((p) => [p.name, p.cash]));
}

async function alicesProperties(page: Page) {
  return (await readOwnership(page)).filter((l) => l.endsWith('owned by Alice')).map((l) => l.replace(/, owned by Alice$/, ''));
}

/** From the Players panel: open the partner's card and start a trade with them. */
async function openTradeWith(page: Page, partner: string) {
  const card = page.locator('button[aria-expanded]').filter({ hasText: partner }).filter({ hasText: /Worth \$/ });
  if ((await card.getAttribute('aria-expanded')) !== 'true') await card.click();
  await page.getByRole('button', { name: `Propose a trade to ${partner}` }).click();
  const dialog = page.getByRole('dialog', { name: `Trade with ${partner}` });
  await expect(dialog).toBeVisible();
  return dialog;
}

async function setCash(dialog: ReturnType<Page['getByRole']>, side: 'give' | 'receive', amount: number) {
  const input = dialog.getByRole('textbox', { name: `${side} cash` });
  await input.fill(String(amount));
  await input.press('Enter');
  await expect(input).toHaveValue(String(amount));
}

async function openTrades(page: Page) {
  await page.getByRole('button', { name: /^Trades \(\d+ incoming\)$/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Trades' });
  await expect(sheet).toBeVisible();
  return sheet;
}

test('trade: Carol buys a property from Alice, then a counter-offer is accepted @core', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], rules: { [RULE.auctions]: false, [RULE.botSpeed]: 0 } });

    // Alice buys everything she lands on, Carol buys nothing, until Alice owns two properties.
    await playUntil(
      [
        { device: a, strategy: { onOffer: 'buy' } },
        { device: b, strategy: { onOffer: 'decline' } },
      ],
      async () => (await alicesProperties(a.page)).length >= 2,
      { timeout: 150_000, message: 'Alice owns two properties' },
    );
    await expectSameState([a, b]);
    const [p1, p2] = await alicesProperties(a.page);

    // 1) Carol offers $100 for p1; Alice accepts.
    let before = await cash(a.page);
    let dialog = await openTradeWith(b.page, 'Alice');
    await dialog.getByRole('button', { name: p1!, exact: true }).click();
    await expect(dialog.getByRole('button', { name: p1!, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await setCash(dialog, 'give', 100);
    await dialog.getByRole('button', { name: 'Review' }).click();
    await dialog.getByRole('button', { name: 'Send offer' }).click();
    await expect(dialog).toBeHidden();

    let trades = await openTrades(a.page);
    await expect(trades.getByText(/Carol offers you a trade/)).toBeVisible();
    await trades.getByRole('button', { name: 'Accept' }).click();
    await expect(trades.getByText('No open trades.')).toBeVisible();
    await trades.getByRole('button', { name: 'Close' }).click();

    let state = await expectSameState([a, b]);
    expect(state.owned).toContain(`${p1}, owned by Carol`);
    let after = await cash(b.page);
    expect(after.Alice).toBe(before.Alice! + 100);
    expect(after.Carol).toBe(before.Carol! - 100);

    // 2) Carol offers $50 for p2; Alice counters with $120; Carol accepts the counter-offer.
    before = after;
    dialog = await openTradeWith(b.page, 'Alice');
    await dialog.getByRole('button', { name: p2!, exact: true }).click();
    await setCash(dialog, 'give', 50);
    await dialog.getByRole('button', { name: 'Review' }).click();
    await dialog.getByRole('button', { name: 'Send offer' }).click();
    await expect(dialog).toBeHidden();

    trades = await openTrades(a.page);
    await trades.getByRole('button', { name: 'Counter' }).click();
    const counter = a.page.getByRole('dialog', { name: 'Counter-offer' });
    await expect(counter).toBeVisible();
    await expect(counter.getByRole('button', { name: p2!, exact: true })).toHaveAttribute('aria-pressed', 'true');
    await setCash(counter, 'receive', 120);
    await counter.getByRole('button', { name: 'Review' }).click();
    await counter.getByRole('button', { name: 'Send counter-offer' }).click();
    await expect(counter).toBeHidden();

    trades = await openTrades(b.page);
    await expect(trades.getByText(/Alice offers you a trade/)).toBeVisible();
    await expect(trades.getByText('$120')).toBeVisible();
    await trades.getByRole('button', { name: 'Accept' }).click();
    await expect(trades.getByText('No open trades.')).toBeVisible();

    state = await expectSameState([a, b]);
    expect(state.owned).toContain(`${p2}, owned by Carol`);
    after = await cash(a.page);
    expect(after.Alice).toBe(before.Alice! + 120);
    expect(after.Carol).toBe(before.Carol! - 120);
    // The original $50 offer is gone (countered), so nothing is left open on Alice's side either.
    await expect(a.page.getByRole('button', { name: /^Trades \(/ })).toHaveCount(0);
  } finally {
    await closeAll([a, b]);
  }
});
