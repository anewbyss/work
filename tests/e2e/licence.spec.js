import { test, expect } from '@playwright/test';
import { keygen, issue } from '../../scripts/licence.mjs';
import { quietNetwork } from './helpers.js';

const { publicJwk, privateJwk } = keygen();
const config = (extra = {}) => `window.INKDESK_LICENSING=${JSON.stringify({ enabled: true, product: 'inkdesk', productName: 'Agenda Desk + Ink to Text', publicKey: publicJwk, trialDays: 0, graceDays: 7, storeUrl: 'https://example.com/buy', ...extra })};`;

async function licensed(page, extra) {
  await quietNetwork(page);
  await page.route('**/licence-config.js', (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: config(extra) }));
}

// the service worker would serve its cached licence-config.js and skip the test's version
test.use({ serviceWorkers: 'block' });

test('as shipped, licensing is off and the apps open', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#lic')).toHaveCount(0);
  expect(await page.evaluate(() => window.INKDESK_LICENSING.enabled)).toBe(false);
});

test('when switched on: locked without a key, refuses a bad key, unlocks with a good one', async ({ page }) => {
  await licensed(page);
  await page.goto('agenda-desk/');
  await expect(page.locator('#lic')).toBeVisible();
  await expect(page.locator('#lic a.buy')).toHaveAttribute('href', 'https://example.com/buy');
  await page.fill('#lic-k', 'IDK1.nonsense.key');
  await page.click('#lic-go');
  await expect(page.locator('#lic-e')).not.toBeEmpty();
  await page.fill('#lic-k', issue(privateJwk, { plan: 'lifetime' }));
  await page.click('#lic-go');
  await page.waitForLoadState('load');
  await expect(page.locator('#lic')).toHaveCount(0);
  // the Ink to Text tab inside is not asked again
  await page.goto('agenda-desk/#ink');
  await expect(page.frameLocator('#inkFrame').locator('#lic')).toHaveCount(0);
  await expect(page.locator('#lic')).toHaveCount(0);
});

test('a free trial opens the app until it runs out', async ({ page }) => {
  await licensed(page, { trialDays: 14 });
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  await expect(page.locator('#lic')).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('inkdesk.firstRun', String(Date.now() - 15 * 86400000)));
  await page.reload();
  await expect(page.locator('#lic')).toBeVisible();
});

test('an expired subscription asks for renewal', async ({ page }) => {
  await licensed(page);
  const old = issue(privateJwk, { plan: 'subscription', days: 30, now: Math.floor(Date.now() / 1000) - 60 * 86400 });
  await page.addInitScript((k) => localStorage.setItem('inkdesk.licence', k), old);
  await page.goto('ink-to-text/');
  await expect(page.locator('#lic')).toContainText('licence has ended');
});
