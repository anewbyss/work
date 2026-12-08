import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors } from './helpers.js';

const meeting = async (page, notes) => {
  await page.locator('#bClear').click();
  await page.locator('#notes').fill(notes);
  await page.locator('#notes').press('Control+Enter');
};

test('handwritten-style dates are read for due dates', async ({ page }) => {
  await quietNetwork(page);
  await page.goto('agenda-desk/');
  const r = await page.evaluate(() => {
    const b = new Date(2026, 11, 10); // Thu Dec 10 2026
    const f = (s) => { const d = dateIn(s, b); return d && d.toISOString().slice(0, 10); };
    return [f('Fri'), f('next Tue'), f('Dec 18'), f('3 Jan'), f('12/14'), f('2027-02-01'), f('tomorrow'), f('end of month'), f('end of week'), f('soon')];
  });
  // toISOString is UTC, so compare local dates built the same way
  const want = await page.evaluate(() => [[2026, 11, 11], [2026, 11, 22], [2026, 11, 18], [2027, 0, 3], [2026, 11, 14], [2027, 1, 1], [2026, 11, 11], [2026, 11, 31], [2026, 11, 11]]
    .map(([y, m, d]) => new Date(y, m, d).toISOString().slice(0, 10)).concat([null]));
  expect(r).toEqual(want);
});

test('action items from every meeting are tracked, carried into the next agenda, and kept', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('agenda-desk/#tracker');
  // the built-in sample meeting is not tracked
  await expect(page.locator('#trCount')).toHaveText('Nothing tracked yet');

  await page.goto('agenda-desk/#agenda');
  await meeting(page, 'Design review\nattendees: Ana, Ben\n- pick the logo\nAna to send the brief by Fri\nBen will book the room tomorrow');
  await expect(page.locator('#status')).toContainText('2 action items');

  await page.goto('agenda-desk/#tracker');
  const rows = page.locator('#trBody tr');
  await expect(rows).toHaveCount(2);
  await expect(page.locator('#trCount')).toHaveText('2 open · 0 overdue · 0 done');
  await expect(rows.first().locator('.mt')).toContainText('Design review');

  // a date in the past shows as overdue
  const ana = rows.filter({ has: page.locator('input[value="Ana"]') });
  await ana.locator('[data-k="due"]').fill('2020-01-10');
  await ana.locator('[data-k="due"]').blur();
  await expect(page.locator('#trCount')).toHaveText('2 open · 1 overdue · 0 done');
  await expect(rows.first().locator('.due')).toHaveClass(/over/);
  await expect(rows.first().locator('.due')).toContainText('Overdue');

  // ticking an item off in the tracker ticks it off in the meeting too
  await rows.filter({ has: page.locator('input[value="Ben"]') }).locator('[data-k="done"]').click();
  await expect(page.locator('#trCount')).toHaveText('1 open · 1 overdue · 1 done');
  await page.goto('agenda-desk/#actions');
  await expect(page.locator('#actBody tr.done')).toHaveCount(1);

  // the next meeting opens with a review of what is still open
  await page.goto('agenda-desk/#agenda');
  await meeting(page, 'Weekly sync\n- budget\nCara to draft the memo by Dec 30');
  await expect(page.locator('#status')).toContainText('1 open item from earlier meetings');
  await expect(page.locator('.it .ti').nth(1)).toHaveValue('Review open action items (1)');

  await page.goto('agenda-desk/#tracker');
  await expect(page.locator('#trCount')).toHaveText('2 open · 1 overdue · 1 done');
  await page.locator('#trOwner').selectOption('Ana');
  await expect(rows).toHaveCount(1);
  await page.locator('#trOwner').selectOption('');
  await page.locator('#trShow').selectOption('done');
  await expect(rows).toHaveCount(1);

  // kept after reload, and copied grouped by owner
  await page.reload();
  await page.locator('#trShow').selectOption('all');
  await expect(rows).toHaveCount(3);
  await page.locator('#bTrClean').click();
  await expect(rows).toHaveCount(2);
  errors.assert();
});
