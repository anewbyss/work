import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors } from './helpers.js';

// The free reader runs Tesseract on this device: no key, and nothing leaves the browser.
test.use({ serviceWorkers: 'block' });
test.setTimeout(120_000);

const onDevice = (page) => page.evaluate(() => { localStorage.removeItem('inkdesk.apiKey'); localStorage.setItem('inkdesk.provider', 'tesseract') });

// A picture of handwriting-like print, black on lined paper, as the apps would send it
const readPicture = (page, lines, prompt) => page.evaluate(async ([lines, prompt]) => {
  const c = document.createElement('canvas'); c.width = 1400; c.height = 140 + lines.length * 110;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = '#c9d6ea'; g.lineWidth = 2; for (let y = 120; y < c.height; y += 55) { g.beginPath(); g.moveTo(0, y); g.lineTo(c.width, y); g.stroke() }
  g.fillStyle = '#111'; g.font = '64px sans-serif'; lines.forEach((t, i) => g.fillText(t, 60, 120 + i * 110));
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const sample = await window.claude.use('sample');
  return (await sample(prompt, { images: [blob] })).text;
}, [lines, prompt]);

test('Switching from a key back to the free on-device reader needs no key and sends nothing out', async ({ page }) => {
  await quietNetwork(page);
  const outside = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost' && !/fonts\./.test(u.hostname)) outside.push(r.url()) });
  await page.goto('ink-to-text/');
  // someone who had a key switches back to the free reader
  await page.evaluate(() => { localStorage.setItem('inkdesk.apiKey', 'sk-ant-test'); localStorage.setItem('inkdesk.provider', 'anthropic') });
  await page.reload();
  await expect(page.locator('#sa-btn')).toHaveText('Reader: Claude');
  await page.locator('#sa-btn').click();
  await page.locator('#sa-prov').selectOption('tesseract');
  await expect(page.locator('#sa-krow')).toBeHidden();
  await expect(page.locator('#sa-mrow')).toBeHidden();
  await expect(page.locator('#sa-pinfo')).toContainText('never sent');
  await page.locator('#sa-save').click();
  await expect(page.locator('#sa-btn')).toHaveText('Reader: On device', { timeout: 60_000 });
  await expect.poll(() => page.evaluate(() => [localStorage.getItem('inkdesk.provider'), localStorage.getItem('inkdesk.apiKey')])).toEqual(['tesseract', null]);
  await expect(page.locator('#iGo')).toBeEnabled();
  expect(outside).toEqual([]);
});

test('Tesseract reads a page on this device, marking words it is unsure of', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  const outside = [];
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname !== 'localhost' && !/fonts\./.test(u.hostname)) outside.push(r.url()) });
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  await onDevice(page);
  await page.reload();
  const text = await readPicture(page, ['Buy milk and eggs', 'Call Sam on Friday'], 'Mark a word as {{best guess|alternative}}. NO_TEXT');
  const plain = text.replace(/\{\{|\}\}/g, '');
  expect(plain).toMatch(/milk/i);
  expect(plain).toMatch(/Friday/);
  expect(outside).toEqual([]);
  errors.assert();
});

test('A blank page reads as NO_TEXT, and the agenda hides Refine (Tesseract cannot tidy text)', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('agenda-desk/');
  await expect(page.locator('#sa-btn')).toBeVisible();
  await onDevice(page);
  await page.reload();
  expect(await readPicture(page, [], 'If there is no handwriting, return exactly NO_TEXT')).toBe('NO_TEXT');
  await expect(page.locator('#sa-btn')).toHaveText('Reader: On device');
  await expect(page.locator('#bRefine')).toBeHidden();
});
