import { expect, test } from '@playwright/test';
import {
  actionTitle,
  btn,
  closeAll,
  expectSameState,
  newDevice,
  playUntil,
  readTurnNumber,
  RE,
  RULE,
  setupRoom,
  TURN_ACTION,
  type Device,
} from '../helpers/app';

test('turns across devices: only the active device can act, panels agree, hot-seat handoff @core', async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol');
  try {
    await setupRoom({ host: a, guests: [b], hotSeat: ['Bob'], bots: 1, rules: { [RULE.botSpeed]: 300 } });
    await expectSameState([a, b]);

    const checkedTurns = new Set<number>();
    let bobHandoffs = 0;
    let blockedChecks = 0;

    // When a device is waiting for its human (Roll available), the game is idle: compare devices
    // and check that the other device has no decision buttons.
    const checkpoint = async (me: Device, other: Device) => {
      if ((await btn(me.page, RE.roll).count()) === 0) return;
      const turn = await readTurnNumber(me.page);
      if (checkedTurns.has(turn)) return;
      checkedTurns.add(turn);
      await expectSameState([a, b]);
      const title = (await actionTitle(me.page).innerText()).trim();
      const actor = title === 'Your turn' ? me.name : title.replace(/'s turn$/, '');
      await expect(actionTitle(other.page)).toHaveText(new RegExp(`^Waiting for ${actor}…`));
      await expect(other.page.getByRole('button', { name: TURN_ACTION }).filter({ visible: true })).toHaveCount(0);
      blockedChecks++;
    };

    await playUntil(
      [{ device: a, strategy: { handoff: false } }, { device: b }],
      async () => {
        // Hot-seat: Bob's turn on device A is announced with a handoff screen, then shown as Bob's turn.
        const handoff = a.page.getByRole('dialog', { name: 'Pass the device to Bob' });
        if (await handoff.isVisible()) {
          await expect(b.page.getByRole('dialog', { name: /Pass the device/ })).toHaveCount(0);
          await handoff.getByRole('button', { name: "I'm Bob — let's go" }).click();
          await expect(handoff).toBeHidden();
          await expect(actionTitle(a.page)).toHaveText(/^Bob('s turn| to bid)$/);
          bobHandoffs++;
        }
        const back = a.page.getByRole('dialog', { name: /^Pass the device to (Alice)$/ });
        // The overlay can re-render/animate out under the click; the next loop iteration re-checks.
        if (await back.isVisible()) await back.getByRole('button', { name: RE.handoff }).click({ timeout: 2_000 }).catch(() => {});

        await checkpoint(a, b);
        await checkpoint(b, a);
        return (await readTurnNumber(a.page)) > 12;
      },
      { timeout: 200_000, message: '3 full rounds' },
    );

    expect(bobHandoffs, 'Bob got the device at least twice').toBeGreaterThanOrEqual(2);
    expect(blockedChecks, 'checked the idle device during human turns').toBeGreaterThanOrEqual(4);
    await expectSameState([a, b]);
    expect([...a.alerts, ...b.alerts].filter((m) => !/sent a trade offer/.test(m)), 'no warning toasts').toEqual([]);
  } finally {
    await closeAll([a, b]);
  }
});
