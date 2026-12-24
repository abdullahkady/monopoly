import { expect, test, type Locator, type Page } from '@playwright/test';
import {
  actOnce,
  btn,
  closeAll,
  newDevice,
  playUntil,
  RE,
  readTurnNumber,
  RULE,
  seatRow,
  setupRoom,
  takeOwnSeat,
  createRoom,
  waitForGame,
} from '../helpers/app';

/** A quick human double-tap: two clicks ~120 ms apart at the same spot. */
async function doubleTap(page: Page, target: Locator) {
  // Wait until nothing covers the target (e.g. a card reveal still animating out): raw mouse clicks skip that check.
  await target.click({ trial: true });
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  await page.mouse.click(x, y);
}

async function rollsOf(page: Page, name: string) {
  return (await page.getByRole('list', { name: 'Game log' }).getByText(new RegExp(`^${name} rolled \\d`)).allInnerTexts()).length;
}

test('double-tapping Roll and End turn does not double-act or raise errors', async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  try {
    await setupRoom({ host: a, bots: 1, rules: { [RULE.botSpeed]: 600, [RULE.auctions]: false } });
    await a.page.getByRole('radio', { name: 'Game log' }).click();

    for (let round = 0; round < 3; round++) {
      await playUntil([a], async () => (await btn(a.page, RE.roll).count()) > 0, { timeout: 60_000, message: "Alice's roll" });
      const rollsBefore = await rollsOf(a.page, 'Alice');
      await doubleTap(a.page, btn(a.page, RE.roll).first());
      await a.page.waitForTimeout(800);
      const rolled = (await rollsOf(a.page, 'Alice')) - rollsBefore;
      const lastRoll = await a.page.getByRole('list', { name: 'Game log' }).getByText(/^Alice rolled \d/).last().innerText();
      // A second roll is only legitimate if the first one was doubles (then "Roll again" sits under the finger).
      if (/doubles/.test(lastRoll) && rolled === 2) testInfo.annotations.push({ type: 'ux', description: 'double-tap after doubles rolled again' });
      else expect(rolled, `one roll per double-tap (log: ${lastRoll})`).toBe(1);

      // Finish the decision(s) until only End turn is left, then double-tap it.
      await playUntil([{ device: a, strategy: { endTurn: false } }], async () => (await btn(a.page, RE.endTurn).count()) > 0 && (await btn(a.page, RE.roll).count()) === 0, {
        timeout: 30_000,
        message: 'End turn available',
      });
      const turn = await readTurnNumber(a.page);
      await doubleTap(a.page, btn(a.page, RE.endTurn).first());
      await expect.poll(() => readTurnNumber(a.page)).toBe(turn + 1);
      await a.page.waitForTimeout(500);
      expect(await readTurnNumber(a.page), 'End turn applied once').toBeLessThanOrEqual(turn + 1);
      // The second tap must not land on whatever slid under the finger (Manage / Trade).
      if (await a.page.getByRole('dialog').count()) {
        const title = await a.page.getByRole('dialog').first().locator('h2').first().innerText().catch(() => 'a dialog');
        await testInfo.attach(`stray-tap-round-${round}`, { body: await a.page.screenshot(), contentType: 'image/png' });
        expect.soft(title, 'second tap on End turn should not open a dialog').toBe('');
        await a.page.keyboard.press('Escape');
        await expect(a.page.getByRole('dialog')).toHaveCount(0);
      }
    }
    expect(a.alerts, 'no error toasts from double taps').toEqual([]);
  } finally {
    await closeAll([a]);
  }
});

test('reloading during an auction restores the auction UI', async ({ browser }, testInfo) => {
  test.setTimeout(150_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], rules: { [RULE.botSpeed]: 0 } });
    const auctionA = a.page.getByRole('dialog', { name: 'Auction' });
    const auctionB = b.page.getByRole('dialog', { name: 'Auction' });
    const wait = { onOffer: 'decline' as const, onBid: () => true };
    await playUntil([{ device: a, strategy: wait }, { device: b, strategy: wait }], async () => (await auctionA.isVisible()) && (await auctionB.isVisible()), {
      timeout: 90_000,
      message: 'an auction',
    });
    const subtitle = await auctionA.getByText(/ · list price \$/).innerText();
    const bidder = (await btn(a.page, RE.dropOut).count()) > 0 ? a : b;
    const watcher = bidder === a ? b : a;

    for (const d of [watcher, bidder]) {
      await d.page.reload();
      await waitForGame(d.page);
      const dlg = d.page.getByRole('dialog', { name: 'Auction' });
      await expect(dlg, `${d.name}: auction sheet after reload`).toBeVisible();
      await expect(dlg.getByText(subtitle)).toBeVisible();
    }
    await expect(btn(bidder.page, RE.dropOut), 'bidder can still bid after reload').toBeVisible();
    await expect(btn(watcher.page, RE.dropOut)).toHaveCount(0);

    await playUntil([a, b], async () => !(await auctionA.isVisible()) && !(await auctionB.isVisible()), { timeout: 30_000, message: 'auction ends' });
  } finally {
    await closeAll([a, b]);
  }
});

test('unknown or malformed room codes show a friendly error', async ({ browser }, testInfo) => {
  const a = await newDevice(browser, testInfo, 'Alice');
  try {
    await a.page.goto('/room/QQQQQ');
    await expect(a.page.getByRole('heading', { name: "Couldn't join QQQQQ" })).toBeVisible();
    const card = a.page.locator('section').filter({ has: a.page.getByRole('heading', { name: "Couldn't join QQQQQ" }) });
    const text = await card.innerText();
    expect(text).not.toMatch(/Internal|Error:|undefined|stack|at \w+ \(/);
    await expect(a.page.getByRole('button', { name: 'Try again' })).toBeVisible();
    await a.page.getByRole('button', { name: 'Home' }).click();
    await a.page.waitForURL((u) => u.pathname === '/');

    // Via the Join card.
    await a.page.getByLabel('Room code').fill('zzzzz');
    await expect(a.page.getByLabel('Room code')).toHaveValue('ZZZZZ');
    await a.page.getByRole('button', { name: 'Join', exact: true }).click();
    await expect(a.page.getByRole('heading', { name: "Couldn't join ZZZZZ" })).toBeVisible();

    // Malformed code in the URL: back to home, no crash.
    await a.page.goto('/room/ab1');
    await a.page.waitForURL((u) => u.pathname === '/');
    await expect(a.page.getByRole('button', { name: 'Create room' })).toBeVisible();
    expect(a.alerts.join(' ')).not.toMatch(/Internal/);
  } finally {
    await closeAll([a]);
  }
});

test('"Your rooms" on Home rejoins a lobby and a running game with the same seat', async ({ browser }, testInfo) => {
  const a = await newDevice(browser, testInfo, 'Alice');
  try {
    // Lobby room.
    const lobbyCode = await createRoom(a.page, { roomName: 'Recent lobby' });
    await takeOwnSeat(a);
    // Running game.
    await a.page.goto('/');
    const gameCode = await setupRoom({ host: a, bots: 1, roomName: 'Recent game', rules: { [RULE.botSpeed]: 300 } });

    await a.page.getByRole('button', { name: 'Home' }).click();
    await a.page.waitForURL((u) => u.pathname === '/');
    const recent = a.page.locator('section').filter({ has: a.page.getByRole('heading', { name: 'Your rooms' }) });
    await expect(recent.getByRole('link', { name: new RegExp(lobbyCode) })).toBeVisible();
    await expect(recent.getByRole('link', { name: new RegExp(gameCode) })).toBeVisible();

    await recent.getByRole('link', { name: new RegExp(gameCode) }).click();
    await waitForGame(a.page);
    await expect(a.page.locator('button[aria-expanded]').filter({ hasText: 'Alice' }).getByText('You', { exact: true })).toBeVisible();
    expect(await actOnce(a.page).then(() => true)).toBe(true);

    await a.page.getByRole('button', { name: 'Home' }).click();
    await a.page.locator('section').filter({ has: a.page.getByRole('heading', { name: 'Your rooms' }) }).getByRole('link', { name: new RegExp(lobbyCode) }).click();
    await expect(a.page.getByRole('heading', { name: 'Recent lobby' })).toBeVisible();
    await expect(seatRow(a.page, 'Alice')).toBeVisible();
    await expect(a.page.getByText('This device', { exact: true })).toBeVisible();
  } finally {
    await closeAll([a]);
  }
});
