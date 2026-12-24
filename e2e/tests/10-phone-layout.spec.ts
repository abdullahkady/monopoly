import { expect, test } from '@playwright/test';
import {
  addBot,
  btn,
  closeAll,
  createRoom,
  expectInViewport,
  expectNoHorizontalScroll,
  newDevice,
  playUntil,
  RE,
  RULE,
  startGame,
  takeOwnSeat,
} from '../helpers/app';

test('phone layout: no horizontal scroll, reachable buttons, sheets fit the screen @phone', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const { page } = a;
  try {
    await expectNoHorizontalScroll(page, 'home');
    await createRoom(page, { rules: { [RULE.botSpeed]: 300 } });
    await expectNoHorizontalScroll(page, 'lobby (empty)');
    await takeOwnSeat(a);
    await addBot(page);
    await expectNoHorizontalScroll(page, 'lobby (2 seats)');
    const start = page.getByRole('button', { name: /^Start game/ });
    await expectInViewport(page, start, 'Start game button');
    await startGame(page);
    await expectNoHorizontalScroll(page, 'game');

    // Primary action button: inside the viewport and a comfortable tap target.
    const decision = page.getByRole('button', { name: /^(Roll dice|Roll again|Roll for doubles|End turn|Buy \$)/ }).filter({ visible: true }).first();
    await playUntil([{ device: a, strategy: { endTurn: false, onOffer: 'buy' } }], async () => (await btn(page, RE.roll).count()) > 0, {
      timeout: 60_000,
      message: "Alice's turn to roll",
    });
    await expectInViewport(page, decision, 'primary action button');
    const box = (await decision.boundingBox())!;
    expect(box.height, 'primary action button height').toBeGreaterThanOrEqual(40);

    // Tapping a board space opens its title deed in a sheet that fits the screen.
    await page.getByRole('main').getByRole('button', { name: /^Boardwalk,/ }).tap();
    const deed = page.getByRole('dialog').filter({ hasText: 'Boardwalk' });
    await expect(deed).toBeVisible();
    await expect(deed.getByText(/For sale by the bank|Owned by/)).toBeVisible();
    await expectInViewport(page, deed, 'title deed sheet');
    await expectNoHorizontalScroll(page, 'title deed open');
    await deed.getByRole('button', { name: 'Close' }).tap();
    await expect(deed).toBeHidden();

    // Trade composer fits (partner step and compose step).
    await page.getByRole('button', { name: 'Trade', exact: true }).tap();
    const trade = page.getByRole('dialog', { name: /^Trade with/ });
    await expect(trade).toBeVisible();
    await expectInViewport(page, trade, 'trade sheet (partner)');
    await trade.getByRole('button', { name: /Rich Uncle Bot/ }).tap();
    await expect(trade.getByText('You give')).toBeVisible();
    await expectInViewport(page, trade, 'trade sheet (compose)');
    await expectNoHorizontalScroll(page, 'trade sheet open');
    await trade.getByRole('button', { name: 'Close' }).tap();
    await expect(trade).toBeHidden();

    // Decline a property to get an auction; the auction sheet and its controls fit.
    const auction = page.getByRole('dialog', { name: 'Auction' });
    await playUntil([{ device: a, strategy: { onOffer: 'decline', onBid: () => true } }], async () => btn(page, RE.dropOut).isVisible(), {
      timeout: 120_000,
      message: 'an auction with Alice to bid',
    });
    await expectInViewport(page, auction, 'auction sheet');
    await expectInViewport(page, auction.getByRole('button', { name: 'Drop out' }), 'auction Drop out button');
    await expectInViewport(page, auction.getByRole('button', { name: /^Bid \$/ }), 'auction Bid button');
    await expectNoHorizontalScroll(page, 'auction open');
  } finally {
    await closeAll([a]);
  }
});
