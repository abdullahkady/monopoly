import { expect, test, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';

/** One simulated device: its own browser context (localStorage identity) and page. */
export interface Device {
  name: string;
  context: BrowserContext;
  page: Page;
  /** Warning / error toasts this device has shown (collected from role=alert toasts). */
  alerts: string[];
}

export type RuleValue = number | boolean | string;

/**
 * Mark the current test as blocked by a known app bug (expected to fail). Set E2E_STRICT=1 to run
 * such tests as normal tests and see where they fail.
 */
export function knownBug(description: string) {
  test.info().annotations.push({ type: 'app-bug', description });
  if (!process.env.E2E_STRICT) test.fail(true, description);
}

/** Context options of the current project (viewport, touch, ...) for manually created contexts. */
export function contextOptions(testInfo: TestInfo, baseURL?: string) {
  const u = testInfo.project.use;
  return {
    viewport: u.viewport,
    isMobile: u.isMobile,
    hasTouch: u.hasTouch,
    userAgent: u.userAgent,
    deviceScaleFactor: u.deviceScaleFactor,
    reducedMotion: 'reduce' as const,
    baseURL: baseURL ?? u.baseURL,
  };
}

export function isPhone(testInfo: TestInfo): boolean {
  return testInfo.project.name === 'phone';
}

/** Records alert toasts so tests can assert "no errors" and failures carry the app's messages. */
async function watchAlerts(device: Device) {
  await device.page.exposeFunction('__e2eAlert', (msg: string) => device.alerts.push(msg));
  await device.page.addInitScript(() => {
    const seen = new WeakSet<Element>();
    const scan = () => {
      document.querySelectorAll('[role="alert"]').forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        (window as unknown as { __e2eAlert(m: string): void }).__e2eAlert(el.textContent ?? '');
      });
    };
    new MutationObserver(scan).observe(document, { childList: true, subtree: true });
  });
}

/**
 * New device with its own context. Opens the home page and types the display name through the UI
 * unless `setName: false` (e.g. to exercise the room's name prompt).
 */
export async function newDevice(
  browser: Browser,
  testInfo: TestInfo,
  name: string,
  opts: { baseURL?: string; setName?: boolean } = {},
): Promise<Device> {
  const context = await browser.newContext(contextOptions(testInfo, opts.baseURL));
  // E2E_THEME=retro runs the suite in another theme (stored preference, same as the theme picker).
  if (process.env.E2E_THEME) {
    await context.addInitScript((theme) => {
      if (!localStorage.getItem('monopoly.theme')) localStorage.setItem('monopoly.theme', JSON.stringify(theme));
    }, process.env.E2E_THEME);
  }
  const page = await context.newPage();
  const device: Device = { name, context, page, alerts: [] };
  await watchAlerts(device);
  if (opts.setName !== false) {
    await page.goto('/');
    await setHomeName(page, name);
  }
  return device;
}

/** A second page in the same context (same localStorage identity), e.g. after closing the first. */
export async function reopenPage(device: Device): Promise<Page> {
  const page = await device.context.newPage();
  device.page = page;
  await watchAlerts(device);
  return page;
}

export async function setHomeName(page: Page, name: string) {
  const input = page.getByLabel('Your name');
  await expect(input).toBeVisible();
  await input.fill(name);
  await expect(input).toHaveValue(name);
}

// --- Rules -------------------------------------------------------------------------------------

/** Rule labels as shown in the editor (RULE_DEFINITIONS labels). */
export const RULE = {
  freeParking: 'Free Parking',
  auctions: 'Auctions',
  botSpeed: 'Bot speed',
  timeLimit: 'Game time limit',
  jailFine: 'Jail fine',
  housesInBank: 'Houses in bank',
  autoPause: 'Auto-pause on disconnect',
  startingCash: 'Starting cash',
} as const;

/**
 * Set rules through a visible RuleEditor: numbers via the stepper input (commit with Enter),
 * booleans via the switch, selects via the segmented radio group (option label).
 */
export async function setRules(scope: Page | Locator, rules: Record<string, RuleValue>) {
  for (const [label, value] of Object.entries(rules)) {
    if (typeof value === 'number') {
      const input = scope.getByRole('textbox', { name: label, exact: true });
      await input.fill(String(value));
      await input.press('Enter');
      await expect(input).toHaveValue(String(value));
    } else if (typeof value === 'boolean') {
      const sw = scope.getByRole('switch', { name: new RegExp(`^${escapeRe(label)}`) });
      // Space on the focused input: a forced click at the (visually hidden) input's coordinates can miss
      // while the "House rules" section is still expanding.
      if ((await sw.isChecked()) !== value) await sw.press('Space');
      await expect(sw).toBeChecked({ checked: value });
    } else {
      const group = scope.getByRole('radiogroup', { name: label, exact: true });
      await group.getByRole('radio', { name: value }).click();
      await expect(group.getByRole('radio', { name: value })).toHaveAttribute('aria-checked', 'true');
    }
  }
}

export function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// --- Home & lobby ------------------------------------------------------------------------------

/** Create a room from the home page (optionally with house rules) and wait for its lobby. Returns the code. */
export async function createRoom(page: Page, opts: { roomName?: string; rules?: Record<string, RuleValue>; isPublic?: boolean } = {}) {
  if (opts.roomName) await page.getByLabel('Room name').fill(opts.roomName);
  if (opts.isPublic) await page.getByRole('switch', { name: /^List publicly/ }).click({ force: true });
  if (opts.rules && Object.keys(opts.rules).length) {
    await page.getByRole('button', { name: /^House rules/ }).click();
    await setRules(page, opts.rules);
  }
  await page.getByRole('button', { name: 'Create room' }).click();
  await page.waitForURL(/\/room\/[A-Z]{5}$/);
  const code = page.url().match(/\/room\/([A-Z]{5})$/)![1]!;
  await expect(page.getByRole('heading', { name: 'Players' })).toBeVisible();
  return code;
}

/** Open a room by URL. Answers the name prompt if this device has no name yet. */
export async function openRoom(device: Device, code: string) {
  const { page } = device;
  await page.goto(`/room/${code}`);
  const prompt = page.getByRole('heading', { name: `Join room ${code}` });
  const ready = page.getByRole('heading', { name: 'Players' }).or(page.getByRole('main'));
  await expect(prompt.or(ready).first()).toBeVisible();
  if (await prompt.isVisible()) {
    await page.getByLabel('Your name').fill(device.name);
    await page.getByRole('button', { name: 'Join', exact: true }).click();
  }
  await expect(ready.first()).toBeVisible();
}

export async function takeOwnSeat(device: Device) {
  await device.page.getByRole('button', { name: `Join as ${device.name}` }).click();
  await expect(seatRow(device.page, device.name)).toBeVisible();
}

/** Lobby seat row (button labelled "Edit <name>" or just "<name>"). */
export function seatRow(page: Page, name: string) {
  return page.getByRole('button', { name: new RegExp(`^(Edit )?${escapeRe(name)}$`) });
}

/** Hot-seat: add another local player and rename them. */
export async function addHotSeatPlayer(page: Page, name: string) {
  const before = await page.getByRole('button', { name: /^Edit Player \d+$/ }).count();
  await page.getByRole('button', { name: /^Add player here/ }).click();
  // Current UI: a sheet asks for the name first. Older UI: adds "Player N", then edit it.
  const addSheet = page.getByRole('dialog', { name: 'Add a player on this device' });
  const added = page.getByRole('button', { name: /^Edit Player \d+$/ });
  await expect(addSheet.or(added.nth(before))).toBeVisible();
  if (await addSheet.isVisible()) {
    await addSheet.getByLabel('Name').fill(name);
    await addSheet.getByRole('button', { name: 'Add player' }).click();
    await expect(addSheet).toBeHidden();
  } else {
    await added.last().click();
    const sheet = page.getByRole('dialog', { name: 'Edit player' });
    await sheet.getByLabel('Name').fill(name);
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toBeHidden();
  }
  await expect(seatRow(page, name)).toBeVisible();
}

export async function addBot(page: Page) {
  const before = await page.getByText('Bot', { exact: true }).count();
  await page.getByRole('button', { name: /^Add bot/ }).click();
  await expect(page.getByText('Bot', { exact: true })).toHaveCount(before + 1);
}

export async function startGame(page: Page) {
  await page.getByRole('button', { name: /^Start game/ }).click();
  await waitForGame(page);
}

export async function waitForGame(page: Page) {
  await expect(page.getByRole('button', { name: /^Boardwalk,/ })).toBeVisible({ timeout: 20_000 });
}

/**
 * Typical setup: host creates a room with rules, adds own seat (+ optional hot-seat players and bots),
 * guests join by URL and take their seats.
 */
export async function setupRoom(opts: {
  host: Device;
  guests?: Device[];
  hotSeat?: string[];
  bots?: number;
  rules?: Record<string, RuleValue>;
  roomName?: string;
  start?: boolean;
}) {
  const { host } = opts;
  const code = await createRoom(host.page, { roomName: opts.roomName, rules: opts.rules });
  await takeOwnSeat(host);
  for (const n of opts.hotSeat ?? []) await addHotSeatPlayer(host.page, n);
  for (const g of opts.guests ?? []) {
    await openRoom(g, code);
    await takeOwnSeat(g);
  }
  for (let i = 0; i < (opts.bots ?? 0); i++) await addBot(host.page);
  if (opts.start !== false) {
    await startGame(host.page);
    for (const g of opts.guests ?? []) await waitForGame(g.page);
  }
  return code;
}

// --- Reading game state from the UI ------------------------------------------------------------

export interface PanelPlayer {
  id: string;
  name: string;
  cash: number;
  worth: number;
  turn: boolean;
  badges: string[];
}

/** Player card of the "Players" panel (data-testid="player-card-<id>", data-cash, data-worth). */
export function playerCard(page: Page, name: string) {
  return page.locator('[data-testid^="player-card-"]').filter({ has: page.locator('button[aria-expanded]').filter({ hasText: name }) });
}

/** Player cards of the "Players" panel (id, name, cash and net worth from data attributes, badges). */
export async function readPlayers(page: Page): Promise<PanelPlayer[]> {
  const cards = page.locator('[data-testid^="player-card-"]');
  const all = await cards.evaluateAll((els) =>
    els.map((el) => {
      const head = el.querySelector('button[aria-expanded]') as HTMLElement | null;
      const emoji = new Set(Array.from(head?.querySelectorAll('[role="img"]') ?? []).map((i) => (i.textContent ?? '').trim()));
      const lines = (head?.innerText ?? '')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !emoji.has(l));
      const data = (el as HTMLElement).dataset;
      return {
        id: (el.getAttribute('data-testid') ?? '').replace(/^player-card-/, ''),
        cash: Number(data.cash),
        worth: Number(data.worth),
        current: data.current !== undefined && data.bankrupt === undefined,
        lines,
      };
    }),
  );
  return all.map(({ id, cash, worth, current, lines }) => {
    // Money lines (cash, "Worth $…", animated "+$50" deltas) aren't badges.
    const badges = lines.slice(1).filter((l) => !/^(worth )?[+−-]?\$[\d,]+$/i.test(l));
    return { id, name: lines[0]!, cash, worth, turn: current, badges };
  });
}

/** Property chip in a trade dialog (data-testid="trade-chip-<space>"), by property name. */
export function tradeChip(scope: Locator, property: string) {
  return scope.locator('[data-testid^="trade-chip-"]').filter({ hasText: new RegExp(`^${escapeRe(property)}`) });
}

/** Board tokens as "<playerId>@<space>" (sorted), from data-player-id / data-position. */
export async function readTokens(page: Page): Promise<string[]> {
  const tokens = await page
    .locator('[data-player-id][data-position]')
    .evaluateAll((els) => els.map((e) => `${e.getAttribute('data-player-id')}@${e.getAttribute('data-position')}`));
  return tokens.sort();
}

/** Board spaces that have an owner, as "Space, owned by X[, mortgaged...]" labels (sorted). */
export async function readOwnership(page: Page): Promise<string[]> {
  const labels = await page
    .getByRole('main')
    .getByRole('button', { name: /owned by/ })
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
  return labels.sort();
}

export async function readTurnNumber(page: Page): Promise<number> {
  return Number(await page.getByTestId('turn-number').first().getAttribute('data-turn'));
}

export async function currentPlayerName(page: Page): Promise<string | null> {
  const players = await readPlayers(page);
  return players.find((p) => p.turn)?.name ?? null;
}

/** Comparable summary of what a device shows: turn, players (cash/worth/turn), token positions, ownership. */
export async function readState(page: Page) {
  const [turn, players, tokens, owned] = await Promise.all([readTurnNumber(page), readPlayers(page), readTokens(page), readOwnership(page)]);
  return {
    turn,
    players: players.map((p) => `${p.id}:${p.name}:${p.cash}:${p.worth}:${p.turn ? 'T' : '-'}`).sort(),
    tokens,
    owned,
  };
}

/** Wait until every device shows the same turn / cash / worth / token positions / ownership. Returns that state. */
export async function expectSameState(devices: Device[], timeout = 10_000) {
  let last: unknown[] = [];
  await expect
    .poll(
      async () => {
        last = await Promise.all(devices.map((d) => readState(d.page)));
        return last.every((s) => JSON.stringify(s) === JSON.stringify(last[0]));
      },
      { timeout, message: 'devices should show the same game state' },
    )
    .toBe(true)
    .catch((e) => {
      throw new Error(`${(e as Error).message}\nStates:\n${last.map((s, i) => `${devices[i]!.name}: ${JSON.stringify(s)}`).join('\n')}`);
    });
  return last[0] as Awaited<ReturnType<typeof readState>>;
}

/** Action-bar title, e.g. "Your turn", "Bob's turn", "Waiting for Alice…", "Game paused". */
export function actionTitle(page: Page) {
  return page.getByTestId('action-title').first();
}

// --- Driving turns -----------------------------------------------------------------------------

export interface Strategy {
  /** What to do when offered an unowned property. */
  onOffer?: 'buy' | 'decline' | ((property: string, page: Page) => 'buy' | 'decline' | Promise<'buy' | 'decline'>);
  /** What to do when it's this device's turn to bid. Default: drop out. */
  onBid?: (page: Page) => Promise<boolean | void> | boolean | void;
  /** Click "End turn" (default true). False stops the device once only End turn is left. */
  endTurn?: boolean;
  /** Whether to acknowledge hot-seat handoffs (default true). */
  handoff?: boolean;
}

/** Buttons in the action area or open dialogs that are visible and enabled. */
export function btn(page: Page, name: RegExp | string) {
  return page.getByRole('button', { name }).filter({ visible: true }).and(page.locator(':enabled'));
}

/** Turn-decision buttons (roll, buy, auction, pay, end turn, bid). */
export const TURN_ACTION = /^(Roll (dice|again|for doubles)|Buy \$|Auction\s*(Everyone can bid)?$|Don't buy|Pay \$|End turn$|Drop out$|Use card$|Declare bankruptcy$)/;

export const RE = {
  handoff: /^I'm .+ — let's go$/,
  keepMortgaged: /^Keep mortgaged/,
  dropOut: /^Drop out$/,
  buy: /^Buy \$[\d,]+/,
  decline: /^(Auction|Don't buy)\s*(Everyone can bid)?$/,
  roll: /^Roll (dice|again|for doubles)$/,
  pay: /^Pay \$[\d,]+/,
  endTurn: /^End turn$/,
  bankrupt: /^Declare bankruptcy$/,
};

export type ActResult = 'handoff' | 'card' | 'mortgage' | 'bid' | 'buy' | 'decline' | 'roll' | 'pay' | 'end' | 'bankrupt' | null;

async function clickIfThere(loc: Locator): Promise<boolean> {
  if ((await loc.count()) === 0) return false;
  try {
    await loc.first().click({ timeout: 2_000 });
    return true;
  } catch {
    return false;
  }
}

/** Offered property name from "<Name> is for sale". */
async function offeredProperty(page: Page): Promise<string> {
  const t = await page.getByText(/ is for sale$/).first().innerText().catch(() => '');
  return t.replace(/ is for sale$/, '');
}

/**
 * Take at most one decision for whatever this device is being asked right now.
 * Returns what it did, or null if there was nothing to do (not my turn, paused, waiting...).
 */
export async function actOnce(page: Page, strategy: Strategy = {}): Promise<ActResult> {
  if (strategy.handoff !== false && (await clickIfThere(btn(page, RE.handoff)))) return 'handoff';

  const card = page.getByRole('alertdialog', { name: /Chance card|Community Chest card/ });
  if (await card.isVisible().catch(() => false)) {
    await card.click({ timeout: 2_000 }).catch(() => {});
    return 'card';
  }
  if (await clickIfThere(btn(page, RE.keepMortgaged))) return 'mortgage';

  if ((await btn(page, RE.dropOut).count()) > 0) {
    if (strategy.onBid) {
      const did = await strategy.onBid(page);
      if (did !== false) return 'bid';
    }
    if (await clickIfThere(btn(page, RE.dropOut))) return 'bid';
  }

  const confirmBankrupt = page.getByRole('dialog', { name: 'Declare bankruptcy?' });
  if (await confirmBankrupt.isVisible().catch(() => false)) {
    await confirmBankrupt.getByRole('button', { name: 'Declare bankruptcy' }).click();
    return 'bankrupt';
  }

  if ((await btn(page, RE.buy).count()) > 0 || (await btn(page, RE.decline).count()) > 0) {
    const onOffer = strategy.onOffer ?? 'buy';
    const choice = typeof onOffer === 'function' ? await onOffer(await offeredProperty(page), page) : onOffer;
    if (choice === 'buy' && (await clickIfThere(btn(page, RE.buy)))) return 'buy';
    if (await clickIfThere(btn(page, RE.decline))) return 'decline';
  }
  if (await clickIfThere(btn(page, RE.roll))) return 'roll';
  if (await clickIfThere(btn(page, RE.pay))) return 'pay';
  if (strategy.endTurn !== false && (await clickIfThere(btn(page, RE.endTurn)))) return 'end';
  if (await clickIfThere(btn(page, RE.bankrupt))) return 'bankrupt';
  return null;
}

/**
 * Drive several devices (each with its own strategy) until `done()` is true or the timeout hits.
 * Bots play on the server in between.
 */
export async function playUntil(
  devices: { device: Device; strategy?: Strategy }[] | Device[],
  done: () => Promise<boolean>,
  opts: { timeout?: number; message?: string } = {},
) {
  const list = (devices as ({ device: Device; strategy?: Strategy } | Device)[]).map((d) =>
    'page' in d ? { device: d, strategy: {} as Strategy } : { device: d.device, strategy: d.strategy ?? {} },
  );
  const deadline = Date.now() + (opts.timeout ?? 60_000);
  while (Date.now() < deadline) {
    if (await done()) return;
    let acted = false;
    for (const { device, strategy } of list) {
      if (device.page.isClosed()) continue;
      const r = await actOnce(device.page, strategy);
      if (r) {
        acted = true;
        // Let the snapshot for this action arrive before deciding again.
        await device.page.waitForTimeout(r === 'card' ? 150 : 250);
        if (await done()) return;
      }
    }
    if (!acted) await list[0]!.device.page.waitForTimeout(200);
  }
  throw new Error(`playUntil timed out: ${opts.message ?? 'condition not reached'}`);
}

/** Play whole turns until the header's turn counter reaches `n`. */
export async function playToTurn(devices: Parameters<typeof playUntil>[0], n: number, timeout = 90_000) {
  const first = 'page' in devices[0]! ? (devices[0] as Device) : (devices[0] as { device: Device }).device;
  await playUntil(devices, async () => (await readTurnNumber(first.page)) >= n, { timeout, message: `reach turn ${n}` });
}

// --- Misc --------------------------------------------------------------------------------------

/** Assert no horizontal page scroll. */
export async function expectNoHorizontalScroll(page: Page, what: string) {
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({
    scrollWidth: document.scrollingElement!.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(scrollWidth, `${what}: scrollWidth ${scrollWidth} should be <= innerWidth ${innerWidth}`).toBeLessThanOrEqual(innerWidth);
}

/** Bounding box once it stopped moving (sheets spring in; motion ignores reducedMotion). */
export async function settledBox(loc: Locator) {
  let prev = await loc.boundingBox();
  for (let i = 0; i < 40; i++) {
    await loc.page().waitForTimeout(100);
    const box = await loc.boundingBox();
    if (box && prev && Math.abs(box.y - prev.y) < 0.5 && Math.abs(box.height - prev.height) < 0.5) return box;
    prev = box;
  }
  return prev;
}

/** Bounding box is fully inside the viewport. */
export async function expectInViewport(page: Page, loc: Locator, what: string) {
  const box = await settledBox(loc);
  const vp = page.viewportSize()!;
  expect(box, `${what} should be rendered`).not.toBeNull();
  expect(box!.x, `${what} left edge`).toBeGreaterThanOrEqual(-1);
  expect(box!.y, `${what} top edge`).toBeGreaterThanOrEqual(-1);
  expect(box!.x + box!.width, `${what} right edge`).toBeLessThanOrEqual(vp.width + 1);
  expect(box!.y + box!.height, `${what} bottom edge`).toBeLessThanOrEqual(vp.height + 1);
}

/**
 * After a substitution the server may auto-resume (the overlay then animates out); otherwise press
 * Resume. Ends with the pause overlay gone.
 */
export async function resumeIfStillPaused(page: Page) {
  const overlay = page.getByRole('dialog', { name: 'Game paused' });
  try {
    await expect(overlay).toBeHidden({ timeout: 3_000 });
  } catch {
    await overlay.getByRole('button', { name: 'Resume game' }).click();
    await expect(overlay).toBeHidden();
  }
}

export async function closeAll(devices: Device[]) {
  await Promise.all(devices.map((d) => d.context.close().catch(() => {})));
}
