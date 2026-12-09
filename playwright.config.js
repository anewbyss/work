// Browser tests run against the built site (dist/) in the three browser engines: Chromium (Chrome, Edge),
// WebKit (Safari on Mac, iPad and iPhone) and Firefox. Set E2E_PROJECTS=chromium to run only Chromium.
import { defineConfig, devices } from '@playwright/test';

const all = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
  { name: 'ipad-webkit', use: { ...devices['iPad Pro 11 landscape'] } },
  { name: 'safari', use: { ...devices['Desktop Safari'], viewport: { width: 1280, height: 860 } } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: { width: 1280, height: 860 } } },
];
const only = (process.env.E2E_PROJECTS || '').split(',').filter(Boolean);

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 45_000,
  expect: { timeout: 8_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173/', trace: 'off', acceptDownloads: true },
  projects: only.length ? all.filter((p) => only.includes(p.name)) : all,
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4173/', reuseExistingServer: !process.env.CI, timeout: 20_000 },
});
