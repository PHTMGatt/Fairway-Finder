import { defineConfig, devices } from '@playwright/test';

const port = process.env.E2E_PORT ?? '4491';
// E2E_CHROMIUM: use a browser already on this machine instead of downloading Playwright's.
const chromium = process.env.E2E_CHROMIUM ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM } } : {};

export default defineConfig({
  testDir: './tests',
  outputDir: './results',
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    headless: true,
    trace: 'retain-on-failure',
    // Cards fade in: without this, stills and contrast checks see a half-transparent page.
    contextOptions: { reducedMotion: 'reduce' },
    // The reload-with-no-signal test turns it on; elsewhere it would hide requests from the stubs.
    serviceWorkers: 'block',
  },
  webServer: {
    command: 'node server.mjs',
    url: `http://127.0.0.1:${port}/health`,
    timeout: 120_000,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5_000 },
  },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 }, ...chromium } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...chromium } },
    ...(process.env.E2E_WEBKIT ? [{ name: 'iphone', use: { ...devices['iPhone 14'] } }] : []),
  ],
});
