import { test, expect } from '@playwright/test';
import { quietNetwork, chatStandIn, watchErrors, scribble } from './helpers.js';

// With a service worker in control, Safari's requests bypass the stand-in APIs
test.use({ serviceWorkers: 'block' });

const choose = (page, provider, model) => page.evaluate(([p, m]) => {
  localStorage.setItem('inkdesk.apiKey', 'test-key'); localStorage.setItem('inkdesk.provider', p);
  if (m) localStorage.setItem('inkdesk.model', m); else localStorage.removeItem('inkdesk.model');
}, [provider, model]);

test('Reader settings offers Anthropic, OpenCode and Hermes, and saves the choice', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await page.locator('#sa-btn').click();
  const sel = page.locator('#sa-prov');
  await expect(sel.locator('option')).toHaveText(['On this device (free, no key)', 'Anthropic (Claude)', 'OpenCode Zen', 'Hermes (Nous Research)']);
  await expect(page.locator('#sa-mrow')).toBeHidden();
  await sel.selectOption('nous');
  await expect(page.locator('#sa-model')).toHaveValue('Hermes-4-70B');
  await expect(page.locator('#sa-pinfo')).toContainText('read on this device first');
  await expect(page.locator('#sa-pinfo')).toContainText('never the picture');
  await sel.selectOption('opencode');
  await page.locator('#sa-key').fill('zen-key');
  await page.locator('#sa-save').click();
  await expect(page.locator('#sa-note')).toContainText('model');
  await page.locator('#sa-model').fill('some-vision-model');
  await page.locator('#sa-save').click();
  await expect(page.locator('#sa-btn')).toHaveText('Reader: OpenCode');
  expect(await page.evaluate(() => [localStorage.getItem('inkdesk.provider'), localStorage.getItem('inkdesk.model'), localStorage.getItem('inkdesk.apiKey')]))
    .toEqual(['opencode', 'some-vision-model', 'zen-key']);
});

test('OpenCode Zen types up a page through the OpenAI-style API', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  const calls = await chatStandIn(page, 'opencode.ai', 'Shopping list\n| Item | Qty |\n|---|---|\n| Eggs | 12 |');
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  await choose(page, 'opencode', 'some-vision-model');
  await page.reload();
  await expect(page.locator('#sa-btn')).toHaveText('Reader: OpenCode');
  await scribble(page, '#icv');
  await page.click('#iGo');
  await expect(page.locator('#iOut')).toHaveValue(/\| Eggs \| 12 \|/);
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe('https://opencode.ai/zen/v1/chat/completions');
  expect(calls[0].headers.authorization).toBe('Bearer test-key');
  expect(calls[0].body.model).toBe('some-vision-model');
  expect(calls[0].body.stream).toBe(true);
  expect(calls[0].body.messages[0].content.some((c) => c.type === 'image_url' && c.image_url.url.startsWith('data:image/'))).toBe(true);
  errors.assert();
});

test('Hermes: handwriting is read on this device, then Hermes fixes the text (only text is sent)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await quietNetwork(page);
  const calls = await chatStandIn(page, 'inference-api.nousresearch.com', 'Buy milk and eggs\nCall Sam on Friday');
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  await choose(page, 'nous', '');
  await page.reload();
  await expect(page.locator('#sa-btn')).toHaveText('Reader: Hermes');
  await expect(page.locator('#iGo')).toBeEnabled();
  // a page of writing, as the app sends it
  const text = await page.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 1400; c.height = 360;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#111'; g.font = '64px sans-serif'; g.fillText('Buy milk and eggs', 60, 120); g.fillText('Call Sam on Friday', 60, 230);
    const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
    return (await (await window.claude.use('sample'))('Type up this page. Mark a word as {{best guess|alternative}}.', { images: [blob] })).text;
  });
  expect(text).toBe('Buy milk and eggs\nCall Sam on Friday');
  expect(calls).toHaveLength(1);
  const sent = calls[0].body.messages[0].content;
  expect(typeof sent).toBe('string'); // text only: no picture leaves the device
  expect(sent).toMatch(/milk/i);
  expect(sent).toContain('Type up this page');
  expect(calls[0].body.model).toBe('Hermes-4-70B');
  errors.assert();
});

test('Hermes tidies typed notes into an agenda', async ({ page }) => {
  await quietNetwork(page);
  const calls = await chatStandIn(page, 'inference-api.nousresearch.com', JSON.stringify({ title: 'Tidy sync', goal: '', items: [{ title: 'Budget', minutes: 10, type: 'decide' }], actions: [] }));
  await page.goto('agenda-desk/');
  await choose(page, 'nous', '');
  await page.reload();
  const refine = page.locator('#bRefine');
  await expect(refine).toHaveText('Refine with your reader');
  await refine.click();
  await expect(page.locator('#status')).toContainText('Refined');
  expect(calls[0].url).toBe('https://inference-api.nousresearch.com/v1/chat/completions');
  expect(calls[0].body.model).toBe('Hermes-4-70B');
  expect(typeof calls[0].body.messages[0].content).toBe('string');
});
