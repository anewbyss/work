import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors } from './helpers.js';

const parse = (page, notes) => page.evaluate((n) => {
  const x = parse(n);
  return { title: x.title, items: x.items.map((i) => [i.title, i.owner, i.min, i.detail]), actions: x.actions.map((a) => [a.task, a.owner, a.due, a.done]) };
}, notes);

test('notes become a timed agenda, with tables turned into topics and actions', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('agenda-desk/');
  await expect(page).toHaveTitle(/SparkInk Agenda/);

  const a = await parse(page, 'Product sync\n| Topic | Owner | Time |\n|---|---|---|\n| Roadmap review | Sam Lee | 15 |\n| Hiring plan | Ana | 10m |\n- [x] Send last notes @Ana\n- [ ] Book room');
  expect(a.title).toBe('Product sync');
  expect(a.items).toEqual([['Roadmap review', 'Sam', 15, ''], ['Hiring plan', 'Ana', 10, '']]);
  expect(a.actions).toEqual([['Send last notes', 'Ana', '', true], ['Book room', '', '', false]]);

  const t = await parse(page, 'Weekly\n- Budget\n| Task | Owner | Due | Done |\n|---|---|---|---|\n| Draft memo | Priya | Friday | |\n| Call vendor | Sam | | ✓ |');
  expect(t.actions).toEqual([['Draft memo', 'Priya', 'Friday', false], ['Call vendor', 'Sam', '', true]]);

  const d = await parse(page, 'Q3 numbers\n- Sales update\n| Region | Q2 |\n|---|---|\n| North | 40 |\n    - [diagram: funnel]\n    - Visit → Cart\n- Next topic 5m');
  expect(d.items[0][3]).toContain('Region: North · Q2: 40');
  expect(d.items[0][3]).toContain('Diagram: funnel; Visit → Cart');
  expect(d.items[1]).toEqual(['Next topic', '', 5, '']);
  errors.assert();
});

test('the SparkInk Notes tab works inside SparkInk Agenda and sends pages to the agenda', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('agenda-desk/#ink');
  const ink = page.frameLocator('#inkFrame');
  await expect(ink.locator('#iToAg')).toBeVisible();
  await expect(ink.locator('#sa-btn')).toHaveCount(0); // one Reader button, on the outer page
  await expect(page.locator('#sa-btn')).toHaveCount(1);
  await page.evaluate(() => window.AgendaDeskInk.send('# Plan\n| Topic | Owner | Time |\n|---|---|---|\n| Launch | Sam | 20 |\n- [ ] Order cake', 'Plan'));
  await expect(page).toHaveURL(/#agenda$/);
  await expect(page.locator('#notes')).toHaveValue(/Launch \| Sam \| 20/);
  errors.assert();
});
