import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3300);
// Per-port so two concurrent runs (E2E_PORT=...) don't wipe each other's data.
const DATA_DIR = `e2e/.data/main-${PORT}`;

/**
 * E2E suite against the real production build. Each test opens several browser contexts
 * (one per "device", each with its own localStorage identity) against one server.
 *
 * Tags: tests tagged @core also run on the phone project; @phone runs only on the phone project.
 */
export default defineConfig({
  testDir: './e2e/tests',
  outputDir: PORT === 3300 ? './test-results' : `./test-results/port-${PORT}`,
  timeout: 180_000,
  globalTimeout: 12 * 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : 4,
  retries: 0,
  // Hard cap for the whole run so nothing can hang indefinitely.
  globalTimeout: 20 * 60_000,
  reporter: [['list'], ['html', { open: 'never', outputFolder: PORT === 3300 ? 'playwright-report' : `playwright-report/port-${PORT}` }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
    // AnimatedMoney and motion springs snap to their final values, so text can be compared directly.
    reducedMotion: 'reduce',
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: 'desktop',
      grepInvert: /@phone/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'phone',
      grep: /@core|@phone/,
      use: {
        ...devices['Pixel 7'],
        browserName: 'chromium',
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: {
    command: `rm -rf ${DATA_DIR} && mkdir -p ${DATA_DIR} && npm run build && node packages/server/dist/index.js`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
    env: {
      NODE_ENV: 'production',
      PORT: String(PORT),
      DATA_DIR,
      LOG_LEVEL: 'warn',
      // Tests create many rooms from few identities only when re-using contexts; keep the cap out of the way.
      MAX_ROOMS_PER_CLIENT_PER_HOUR: '200',
    },
  },
});
