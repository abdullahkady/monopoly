import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression check for the web themes (not part of the normal e2e suite).
 *
 * Screenshots the dev board (`/dev/board?s=<scenario>&clean=1`, an in-browser mock room) and the home
 * page in both themes on a phone and a desktop viewport. The dev board only exists in Vite dev mode,
 * so this config starts the Vite dev server instead of the production build.
 *
 *   # Record baselines (e.g. before a refactor), then compare after each change:
 *   npx playwright test -c e2e/visual/playwright.visual.config.ts --update-snapshots
 *   npx playwright test -c e2e/visual/playwright.visual.config.ts
 *
 * Baselines are machine-specific (fonts, GPU) and are not committed: e2e/visual/__screenshots__ is
 * gitignored. VISUAL_PORT overrides the dev server port (default 5180).
 */
const PORT = Number(process.env.VISUAL_PORT ?? 5180);

export default defineConfig({
  testDir: '.',
  testMatch: process.env.VISUAL_SPEC ?? 'visual.spec.ts',
  outputDir: '../../test-results/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  timeout: 60_000,
  globalTimeout: 10 * 60_000,
  fullyParallel: true,
  workers: 4,
  retries: 0,
  reporter: [['list']],
  expect: {
    toHaveScreenshot: { maxDiffPixelRatio: 0.002, animations: 'disabled', caret: 'hide' },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    reducedMotion: 'reduce',
    colorScheme: 'light',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    {
      name: 'phone',
      use: { ...devices['Pixel 7'], browserName: 'chromium', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
    },
  ],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    cwd: '../../packages/web',
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: false,
    timeout: 120_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
});
