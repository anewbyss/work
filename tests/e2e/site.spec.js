import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { quietNetwork, watchErrors } from './helpers.js';

test('start page links to both apps and opens Reader settings', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('./');
  await expect(page.locator('h1')).toContainText('typed up');
  await expect(page.locator('#sa-btn')).toHaveCount(0); // the start page has its own button
  await page.click('#setKey');
  await expect(page.locator('#sa-dlg')).toBeVisible();
  await page.click('#sa-close');
  await page.click('.apps a[href="ink-to-text/"]');
  await expect(page).toHaveTitle(/SparkInk Notes/);
  errors.assert();
});

test('version.json names the build, for support and rollouts', async ({ request }) => {
  const v = await (await request.get('version.json')).json();
  expect(v.version).toMatch(/^\d+\.\d+\.\d+$/);
  expect(v.build).toMatch(/^[0-9a-f]{10}$/);
});

// Accessibility: no critical problems on any page. Serious ones are listed in the report to fix over time.
for (const [name, url] of [['start page', './'], ['SparkInk Notes', 'ink-to-text/'], ['SparkInk Agenda', 'agenda-desk/']]) {
  test(`accessibility: ${name}`, async ({ page }, info) => {
    await quietNetwork(page);
    await page.goto(url);
    await page.waitForTimeout(500);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
    const critical = r.violations.filter((v) => v.impact === 'critical');
    const serious = r.violations.filter((v) => v.impact === 'serious');
    if (serious.length) info.annotations.push({ type: 'a11y-serious', description: serious.map((v) => `${v.id} (${v.nodes.length})`).join(', ') });
    expect(critical.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
