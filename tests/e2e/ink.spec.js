import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors, scribble, jpeg } from './helpers.js';

test('notebooks, photos and downloads work on the device, with no account', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('body')).toContainText('Saved on this device');
  await expect(page.locator('#icv')).toBeVisible();

  await scribble(page, '#icv');
  await page.locator('input[type=file]').first().setInputFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: await jpeg(page) });
  await expect.poll(() => page.evaluate(() => new Promise((r) => {
    const q = indexedDB.open('inkdesk', 1);
    q.onsuccess = () => { const g = q.result.transaction('blobs').objectStore('blobs').count(); g.onsuccess = () => r(g.result); };
  }))).toBe(1);

  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#iDl')]);
  expect(dl.suggestedFilename()).toMatch(/\.md$/);

  const pages = await page.locator('#thumbs > *').count();
  // let the queued saves reach device storage before reloading
  const tps = await page.locator('#thumbs .tp').count();
  await expect.poll(() => page.evaluate(() => new Promise((r) => {
    const q = indexedDB.open('inkdesk', 1);
    q.onsuccess = () => { const g = q.result.transaction('docs').objectStore('docs').getAllKeys(); g.onsuccess = () => r(g.result.filter((k) => /\/pages\/[^/]+$/.test(k)).length); };
  })), { timeout: 10000 }).toBe(tps);
  await page.reload();
  await expect(page.locator('#icv')).toBeVisible();
  await expect(page.locator('#thumbs > *')).toHaveCount(pages);
  errors.assert();
});

test('without an API key, the free on-device reader is ready to type up', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#sa-btn')).toHaveText('Reader: On device');
  await expect(page.locator('#iGo')).toBeEnabled();
  await page.locator('#sa-btn').click();
  await expect(page.locator('#sa-prov')).toHaveValue('tesseract');
  await expect(page.locator('#sa-krow')).toBeHidden();
  await expect(page.locator('#sa-del')).toBeHidden();
});

test.describe('typing up', () => {
  // With a service worker in control, Safari's requests bypass the test's stand-in API and reach the real one
  test.use({ serviceWorkers: 'block' });

  test('with a key, a page is typed up and a drawn table comes through', async ({ page }) => {
    const errors = watchErrors(page);
    const calls = await quietNetwork(page, 'Shopping list\n| Item | Qty |\n|---|---|\n| Eggs | 12 |');
    await page.goto('ink-to-text/');
    // let the app finish starting before reloading (Safari cancels a reload that lands mid-startup)
    await expect(page.locator('#icv')).toBeVisible();
    await page.evaluate(() => localStorage.setItem('inkdesk.apiKey', 'sk-ant-test'));
    await page.reload();
    await expect(page.locator('#sa-btn')).toHaveText('Reader: Claude');
    await scribble(page, '#icv');
    await page.click('#iGo');
    await expect(page.locator('#iOut')).toHaveValue(/\| Eggs \| 12 \|/);
    await expect(page.locator('#iMsg')).toContainText('1 table');
    await expect(page.locator('#iStruct table td')).toHaveCount(2);
    expect(calls).toHaveLength(1);
    expect(calls[0].headers['anthropic-dangerous-direct-browser-access']).toBe('true');
    expect(calls[0].headers['x-api-key']).toBe('sk-ant-test');
    expect(calls[0].body.model).toBe('claude-opus-5-5');
    expect(calls[0].body.messages[0].content.some((c) => c.type === 'image')).toBe(true);
    errors.assert();
  });
});

test('opens with no connection once it has been visited', async ({ page, context, browserName }) => {
  // Playwright can only simulate going offline under a service worker in Chromium; the next test covers
  // the other browsers by checking that every app file is saved for offline use.
  test.skip(browserName !== 'chromium', 'Playwright cannot simulate offline with a service worker in this browser');
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page).toHaveTitle(/SparkInk Notes/);
  await page.goto('agenda-desk/');
  await expect(page).toHaveTitle(/SparkInk Agenda/);
  await context.setOffline(false);
});

test('every app file is saved for offline use', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  const missing = await page.evaluate(async () => {
    const need = ['./', 'index.html', 'standalone.js', 'licence.js', 'licence-config.js', 'icon.svg', 'mascot.svg', 'manifest.webmanifest',
      'agenda-desk/index.html', 'agenda-desk/ink.html', 'ink-to-text/index.html'];
    const out = [];
    for (const f of need) if (!(await caches.match(new URL('../' + f, location.href).href))) out.push(f);
    return out;
  });
  expect(missing).toEqual([]);
});
