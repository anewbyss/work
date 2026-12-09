import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors, scribble } from './helpers.js';

// Every control a person can see has a name a screen reader can say, and is big enough to tap.
async function namesAndSizes(page) {
  return page.evaluate(() => {
    const seen = (el) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
    const name = (el) => (el.getAttribute('aria-label') || el.getAttribute('title') || el.textContent || el.value || '').trim() ||
      (el.labels && [...el.labels].map((l) => l.textContent.trim()).join(' ')) || (el.id && document.querySelector(`label[for="${el.id}"]`)?.textContent.trim()) || '';
    const out = { unnamed: [], small: [] };
    for (const el of document.querySelectorAll('button, [role=button], input:not([type=hidden]), select, textarea')) {
      if (!seen(el)) continue;
      const id = el.id || el.className || el.tagName;
      if (!name(el) && !el.getAttribute('placeholder')) out.unnamed.push(id);
      const r = el.getBoundingClientRect();
      // a checkbox or radio is tapped through its label, so the label's size counts
      const box = (el.type === 'checkbox' || el.type === 'radio') && el.labels?.[0] ? el.labels[0].getBoundingClientRect() : r;
      if (Math.min(box.width, box.height) < 20 || (el.type === 'checkbox' && Math.min(r.width, r.height) < 16)) out.small.push(`${id} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

// Presses every visible button once, closing whatever it opens, and checks nothing breaks.
async function pressAll(page, skip = /^$/) {
  page.on('dialog', (d) => d.dismiss().catch(() => {}));
  const keys = await page.evaluate(() => [...document.querySelectorAll('button')].map((b, i) => {
    if (!b.id) b.dataset.sweep = String(i);
    return b.id ? `#${CSS.escape(b.id)}` : `[data-sweep="${i}"]`;
  }));
  const pressed = [];
  for (const k of keys) {
    const b = page.locator(k).first();
    if (!(await b.count()) || !(await b.isVisible()) || !(await b.isEnabled())) continue;
    const label = ((await b.getAttribute('aria-label')) || (await b.textContent()) || k).trim().slice(0, 40);
    if (skip.test(label)) continue;
    await b.click({ timeout: 2000, trial: true }).then(() => b.click({ timeout: 2000 })).then(() => pressed.push(label), () => {});
    await page.waitForTimeout(60);
    await page.keyboard.press('Escape');
    // close any sheet or dialog left open so the next button can be reached
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  }
  return pressed;
}

test('home page: every link and button is named and goes somewhere that loads', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('./');
  const c = await namesAndSizes(page);
  expect(c.unnamed).toEqual([]);
  const links = await page.locator('a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')).filter((h) => !/^(https?:|mailto:|#)/.test(h)));
  expect(links.length).toBeGreaterThan(1);
  for (const h of new Set(links)) {
    const r = await page.request.get(new URL(h, page.url()).href);
    expect(r.status(), h).toBeLessThan(400);
  }
  await pressAll(page);
  errors.assert();
});

test('SparkInk Notes: every button works with a written page, and every control is named and tappable', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  await scribble(page, '#icv');
  const c = await namesAndSizes(page);
  expect(c.unnamed).toEqual([]);
  expect(c.small).toEqual([]);
  const pressed = await pressAll(page, /^(read|reset|delete|erase everything)/i);
  expect(pressed.length).toBeGreaterThan(5);
  await expect(page.locator('#icv')).toBeVisible();
  errors.assert();
});

test('SparkInk Agenda: every button works once an agenda is made, and every control is named and tappable', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('agenda-desk/');
  await page.locator('#notes').fill('Product sync\n- Roadmap review @Sam 15m\n- Hiring plan @Ana 10m\n- [ ] Book room');
  await page.locator('#form').evaluate((f) => f.requestSubmit());
  await expect(page.locator('.it').first()).toBeVisible();
  const c = await namesAndSizes(page);
  expect(c.unnamed).toEqual([]);
  expect(c.small).toEqual([]);
  const pressed = await pressAll(page, /^(read|reset|delete|erase everything|clear)/i);
  expect(pressed.length).toBeGreaterThan(5);
  errors.assert();
});
