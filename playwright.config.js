// Browser tests run against the built site (dist/). WebKit stands in for Safari on iPad, where most people
// use these apps; Chromium covers desktop browsers. Set E2E_PROJECTS=chromium to run only Chromium.
import { defineConfig, devices } from '@playwright/test';

const all = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 860 } } },
  { name: 'ipad-webkit', use: { ...devices['iPad Pro 11 landscape'] } },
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
