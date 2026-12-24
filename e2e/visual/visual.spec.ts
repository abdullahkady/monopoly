import { expect, test, type Page } from '@playwright/test';

// See playwright.visual.config.ts for how to run this.

const THEMES = ['modern', 'retro'] as const;
type ThemeId = (typeof THEMES)[number];

const SCENARIOS = ['turn', 'buy', 'auction', 'debt', 'trade', 'jail', 'tax', 'mortgage', 'paused', 'gameover', 'spectator', 'solo', 'lobby'];

/** Fixed fake time: countdowns and relative times render the same on every run. */
const T0 = new Date('2026-06-01T12:00:00Z').getTime();
/**
 * Fake time advanced after load and after each interaction so springs/fades settle. The dev mock room's
 * bots act 800ms after a state change, so every screenshot is taken before any bot moves.
 */
const SETTLE_MS = 700;

async function settle(page: Page) {
  // motion drives springs from requestAnimationFrame (fake clock) and fades through the Web
  // Animations API (real time), so advance both by the same amount.
  for (let t = 0; t < SETTLE_MS; t += 50) {
    await page.clock.runFor(50);
    await page.waitForTimeout(50);
  }
}

async function open(page: Page, theme: ThemeId, path: string) {
  await page.addInitScript((t) => {
    localStorage.setItem('monopoly.theme', JSON.stringify(t));
    localStorage.setItem('monopoly.colorScheme', JSON.stringify('light'));
  }, theme);
  // No game server in this setup: leave the home page's socket requests pending, so it shows
  // "connecting" consistently instead of an error banner that depends on timing.
  await page.route('**/socket.io/**', () => {});
  await page.clock.install({ time: T0 });
  await page.clock.pauseAt(T0 + 1_000);
  await page.goto(path);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
}

async function openBoard(page: Page, theme: ThemeId, scenario: string) {
  await open(page, theme, `/dev/board?s=${scenario}&clean=1`);
  const ready = scenario === 'lobby' ? page.getByRole('heading', { name: 'Players' }) : page.getByRole('button', { name: /^Boardwalk,/ });
  await expect(ready).toBeVisible();
  await settle(page);
}

/** Hot-seat scenarios start behind the "pass the device" screen. */
async function passHandoff(page: Page) {
  const go = page.getByRole('button', { name: /^I'm .+ — let's go$/ });
  if (await go.isVisible()) {
    await go.click();
    await settle(page);
  }
}

async function click(page: Page, name: string | RegExp) {
  await page.getByRole('button', { name }).filter({ visible: true }).first().click();
  await settle(page);
}

async function snap(page: Page, name: string) {
  await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: true });
}

/** Screens reached by clicking from a scenario (covers sheets that no scenario opens by itself). */
const INTERACTIONS: { name: string; scenario: string; run(page: Page): Promise<void> }[] = [
  { name: 'turn-menu', scenario: 'turn', run: (p) => click(p, 'Menu') },
  {
    name: 'turn-appearance',
    scenario: 'turn',
    run: async (p) => {
      await click(p, 'Menu');
      await click(p, 'Appearance');
    },
  },
  { name: 'turn-space-street', scenario: 'turn', run: (p) => click(p, /^Boardwalk,/) },
  { name: 'turn-space-tax', scenario: 'turn', run: (p) => click(p, /^Income Tax/) },
  { name: 'turn-manage', scenario: 'turn', run: (p) => click(p, /^Manage/) },
  { name: 'turn-trade-partner', scenario: 'turn', run: (p) => click(p, /^Trade$/) },
  {
    name: 'turn-trade-compose',
    scenario: 'turn',
    run: async (p) => {
      await click(p, /^Trade$/);
      await p.getByRole('dialog').getByRole('button').filter({ hasText: /\$/ }).first().click();
      await settle(p);
    },
  },
  {
    name: 'turn-player-expanded',
    scenario: 'turn',
    run: async (p) => {
      await p.locator('[data-testid^="player-card-"] button[aria-expanded]').nth(1).click();
      await settle(p);
    },
  },
  {
    name: 'turn-log',
    scenario: 'turn',
    run: async (p) => {
      await p.getByRole('radio', { name: 'Game log' }).click();
      await settle(p);
    },
  },
  { name: 'trade-trades', scenario: 'trade', run: (p) => click(p, /^Trades \(/) },
  { name: 'debt-bankrupt', scenario: 'debt', run: (p) => click(p, 'Declare bankruptcy') },
  { name: 'lobby-rules', scenario: 'lobby', run: (p) => click(p, 'Edit rules') },
  { name: 'lobby-edit-seat', scenario: 'lobby', run: (p) => click(p, /^Edit /) },
  { name: 'lobby-add-player', scenario: 'lobby', run: (p) => click(p, /^(Add player here|Join as)/) },
];

for (const theme of THEMES) {
  test.describe(theme, () => {
    test(`home`, async ({ page }) => {
      await open(page, theme, '/');
      await expect(page.getByLabel('Your name')).toBeVisible();
      await settle(page);
      await snap(page, `${theme}-home`);
    });

    test(`home-rules`, async ({ page }) => {
      await open(page, theme, '/');
      await expect(page.getByLabel('Your name')).toBeVisible();
      await settle(page);
      await click(page, /^House rules/);
      await snap(page, `${theme}-home-rules`);
    });

    for (const scenario of SCENARIOS) {
      test(scenario, async ({ page }) => {
        await openBoard(page, theme, scenario);
        await snap(page, `${theme}-${scenario}`);
      });
    }

    for (const it of INTERACTIONS) {
      test(it.name, async ({ page }) => {
        await openBoard(page, theme, it.scenario);
        await passHandoff(page);
        await it.run(page);
        await snap(page, `${theme}-${it.name}`);
      });
    }
  });
}
