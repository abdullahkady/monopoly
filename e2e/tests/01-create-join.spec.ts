import { expect, test } from '@playwright/test';
import {
  addBot,
  addHotSeatPlayer,
  closeAll,
  createRoom,
  currentPlayerName,
  expectSameState,
  newDevice,
  openRoom,
  RULE,
  seatRow,
  startGame,
  takeOwnSeat,
  waitForGame,
} from '../helpers/app';

test('create room with house rule, hot-seat + bot + remote guest, start @core', async ({ browser }, testInfo) => {
  const a = await newDevice(browser, testInfo, 'Alice');
  const b = await newDevice(browser, testInfo, 'Carol', { setName: false });
  try {
    const code = await createRoom(a.page, {
      roomName: 'E2E create & join',
      rules: { [RULE.freeParking]: 'Jackpot of taxes and fees', [RULE.botSpeed]: 200 },
    });
    // The lobby shows the non-default rule.
    await expect(a.page.getByText('Jackpot of taxes and fees').first()).toBeVisible();

    await takeOwnSeat(a);
    await addHotSeatPlayer(a.page, 'Bob');
    await addBot(a.page);

    // Device B opens the room link, is asked for a name, then takes a seat.
    await openRoom(b, code);
    await expect(b.page.getByRole('heading', { name: 'E2E create & join' })).toBeVisible();
    await takeOwnSeat(b);

    // Both devices see all four seats live.
    for (const d of [a, b]) {
      for (const n of ['Alice', 'Bob', 'Carol', 'Rich Uncle Bot']) await expect(seatRow(d.page, n)).toBeVisible();
      await expect(d.page.getByText('4 / 8')).toBeVisible();
    }
    // Members list: Alice is host on both devices; B sees itself marked "You".
    await expect(b.page.locator('li').filter({ hasText: 'Alice' }).getByText('Host')).toBeVisible();
    await expect(b.page.locator('li').filter({ hasText: /^Carol/ }).getByText('You')).toBeVisible();
    // B sees the house rule too and cannot start.
    await expect(b.page.getByText('Jackpot of taxes and fees').first()).toBeVisible();
    await expect(b.page.getByText('Waiting for the host to start the game.')).toBeVisible();

    await startGame(a.page);
    await waitForGame(b.page);

    // Same current player and same panel numbers on both devices.
    const state = await expectSameState([a, b]);
    expect(state.players).toHaveLength(4);
    const cur = await currentPlayerName(a.page);
    expect(cur).not.toBeNull();
    expect(await currentPlayerName(b.page)).toBe(cur);
    for (const p of state.players) expect(p).toMatch(/:1500:1500:/);
    expect(a.alerts, 'no warning toasts on A').toEqual([]);
    expect(b.alerts, 'no warning toasts on B').toEqual([]);
  } finally {
    await closeAll([a, b]);
  }
});
