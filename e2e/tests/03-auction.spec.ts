import { expect, test } from '@playwright/test';
import { btn, closeAll, expectSameState, newDevice, playUntil, readOwnership, readPlayers, RULE, setupRoom } from '../helpers/app';

test('declined property is auctioned; two devices bid; winner pays and owns it everywhere @core', async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], rules: { [RULE.botSpeed]: 0 } });

    const auctionA = a.page.getByTestId('auction-sheet');
    const auctionB = b.page.getByTestId('auction-sheet');
    const wait = { onOffer: 'decline' as const, onBid: () => true };
    await playUntil([{ device: a, strategy: wait }, { device: b, strategy: wait }], async () => (await auctionA.isVisible()) && (await auctionB.isVisible()), {
      timeout: 90_000,
      message: 'an auction to start',
    });

    const subtitle = await auctionA.getByText(/ · list price \$/).innerText();
    const property = subtitle.split(' · ')[0]!;
    await expect(auctionB.getByText(subtitle)).toBeVisible();
    const before = Object.fromEntries((await readPlayers(a.page)).map((p) => [p.name, p.cash]));
    const ownedBefore = await readOwnership(a.page);

    const bids: Record<string, number> = {};
    const order: string[] = [];
    const deadline = Date.now() + 30_000;
    while ((await auctionA.isVisible()) || (await auctionB.isVisible())) {
      expect(Date.now(), 'auction should finish').toBeLessThan(deadline);
      for (const [me, other] of [
        [a, b],
        [b, a],
      ] as const) {
        const myDialog = me.page.getByRole('dialog', { name: 'Auction' });
        if ((await btn(me.page, /^Drop out$/).count()) === 0) continue;
        // The other device must not be able to bid now.
        await expect(btn(other.page, /^Drop out$/)).toHaveCount(0);
        if (!bids[me.name]) {
          const quick = myDialog.getByRole('button', { name: /^\+\$10\b/ });
          const amount = Number((await quick.innerText()).split('\n').pop()!.replace(/[$,]/g, ''));
          await quick.click();
          bids[me.name] = amount;
          order.push(me.name);
          const otherDialog = other.page.getByTestId('auction-sheet');
          const highest = otherDialog.getByTestId('highest-bid');
          await expect(highest).toHaveAttribute('data-amount', String(amount));
          await expect(highest.getByText('Highest bid')).toBeVisible();
          await expect(highest.getByText(`$${amount}`, { exact: true })).toBeVisible();
          await expect(highest).toContainText(me.name);
        } else {
          // On phones the sheet can re-render mid-click; the while-loop re-checks the auction state anyway.
          await myDialog.getByRole('button', { name: 'Drop out' }).click({ timeout: 3_000 }).catch(() => {});
        }
        await me.page.waitForTimeout(300);
      }
    }

    expect(order, 'both devices placed a bid').toHaveLength(2);
    const winner = order[order.length - 1]!;
    const price = bids[winner]!;
    const loser = order.find((n) => n !== winner)!;
    const state = await expectSameState([a, b]);
    expect(state.owned).toContain(`${property}, owned by ${winner}`);
    expect(state.owned.length).toBe(ownedBefore.length + 1);
    const after = Object.fromEntries((await readPlayers(b.page)).map((p) => [p.name, p.cash]));
    expect(after[winner]).toBe(before[winner]! - price);
    expect(after[loser]).toBe(before[loser]);
  } finally {
    await closeAll([a, b]);
  }
});
