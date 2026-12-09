import { test, expect } from '@playwright/test';
import { quietNetwork, watchErrors } from './helpers.js';

// Sends pointer events the way an iPad does: pointerType 'pen' for Apple Pencil, 'touch' for a hand.
async function contact(page, sel, { type, id, from, to, size = 10, steps = 8, lift = true, buttons = 1 }) {
  await page.evaluate(({ sel, type, id, from, to, size, steps, lift, buttons }) => {
    const el = document.querySelector(sel), r = el.getBoundingClientRect();
    const at = (f) => ({ clientX: r.left + r.width * f[0], clientY: r.top + r.height * f[1] });
    const send = (name, f) => el.dispatchEvent(new PointerEvent(name, { bubbles: true, cancelable: true, pointerId: id, pointerType: type,
      isPrimary: true, pressure: name === 'pointerup' ? 0 : 0.5, width: size, height: size, buttons: name === 'pointerup' ? 0 : buttons, ...at(f) }));
    send('pointerdown', from);
    for (let i = 1; i <= steps; i++) send('pointermove', [from[0] + (to[0] - from[0]) * i / steps, from[1] + (to[1] - from[1]) * i / steps]);
    if (lift) send('pointerup', to);
  }, { sel, type, id, from, to, size, steps, lift, buttons });
}
const lift = (page, sel, type, id, f) => page.evaluate(({ sel, type, id, f }) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect();
  el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: id, pointerType: type, clientX: r.left + r.width * f[0], clientY: r.top + r.height * f[1] }));
}, { sel, type, id, f });
const picture = (page, sel) => page.evaluate((sel) => document.querySelector(sel).toDataURL(), sel);

test('SparkInk Notes: a resting hand never draws, scrolls or undoes once a Pencil is used', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  const blank = await picture(page, '#icv');

  // a palm lands first and starts a stroke, then the Pencil touches down: the palm's mark goes, the pen's stays
  await contact(page, '#icv', { type: 'touch', id: 11, from: [0.7, 0.7], to: [0.8, 0.75], lift: false });
  await contact(page, '#icv', { type: 'pen', id: 2, from: [0.2, 0.2], to: [0.4, 0.25] });
  await lift(page, '#icv', 'touch', 11, [0.8, 0.75]);
  await page.waitForTimeout(150);
  const penOnly = await picture(page, '#icv');
  expect(penOnly).not.toBe(blank);

  // while writing, a palm resting and sliding does nothing: no mark, no scroll
  await contact(page, '#icv', { type: 'pen', id: 3, from: [0.2, 0.35], to: [0.4, 0.4], lift: false });
  await contact(page, '#icv', { type: 'touch', id: 12, from: [0.6, 0.6], to: [0.65, 0.9], size: 60 });
  await lift(page, '#icv', 'pen', 3, [0.4, 0.4]);
  await page.waitForTimeout(150);
  const twoPen = await picture(page, '#icv');
  expect(twoPen).not.toBe(penOnly);

  // after a reload the device is still known to have a Pencil: a palm alone still does nothing
  await page.waitForTimeout(1200);
  await page.reload();
  await expect(page.locator('#icv')).toBeVisible();
  await page.waitForTimeout(300);
  const reloaded = await picture(page, '#icv');
  await contact(page, '#icv', { type: 'touch', id: 13, from: [0.55, 0.3], to: [0.75, 0.32], size: 60 });
  await page.waitForTimeout(150);
  expect(await picture(page, '#icv')).toBe(reloaded);
  // a fingertip still scrolls the page, as it should
  await contact(page, '#icv', { type: 'touch', id: 14, from: [0.5, 0.6], to: [0.5, 0.3] });
  await page.waitForTimeout(150);
  expect(await picture(page, '#icv')).not.toBe(reloaded);
  errors.assert();
});

test('SparkInk Agenda handwriting pad: the pen wins over the hand', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('agenda-desk/');
  await page.locator('[data-m="draw"]').click();
  await expect(page.locator('#cv')).toBeVisible();
  const blank = await picture(page, '#cv');

  // fingers draw on a device that has never shown a Pencil
  await contact(page, '#cv', { type: 'touch', id: 21, from: [0.1, 0.2], to: [0.3, 0.3] });
  const finger = await picture(page, '#cv');
  expect(finger).not.toBe(blank);
  await page.locator('#hwClear').click();

  // a palm stroke in progress is dropped when the Pencil lands, and the palm's movement is not added to the pen's line
  await contact(page, '#cv', { type: 'touch', id: 22, from: [0.6, 0.6], to: [0.7, 0.7], lift: false });
  await contact(page, '#cv', { type: 'pen', id: 4, from: [0.1, 0.2], to: [0.3, 0.3], lift: false });
  await contact(page, '#cv', { type: 'touch', id: 22, from: [0.7, 0.7], to: [0.9, 0.9], lift: false });
  await lift(page, '#cv', 'touch', 22, [0.9, 0.9]);
  await lift(page, '#cv', 'pen', 4, [0.3, 0.3]);
  const pen = await picture(page, '#cv');
  // the same pen stroke drawn alone gives the same picture
  await page.locator('#hwClear').click();
  await contact(page, '#cv', { type: 'pen', id: 5, from: [0.1, 0.2], to: [0.3, 0.3] });
  expect(await picture(page, '#cv')).toBe(pen);

  // from now on a hand does not draw
  await contact(page, '#cv', { type: 'touch', id: 23, from: [0.5, 0.5], to: [0.8, 0.6] });
  expect(await picture(page, '#cv')).toBe(pen);
  errors.assert();
});

// Pens other than Apple Pencil: Wacom, Surface and many Android pens have an eraser end (buttons 32);
// Samsung's S Pen has a side button (buttons 2). Both erase, in both apps.
for (const [pen, buttons] of [['eraser end (Wacom, Surface)', 32], ['side button (S Pen)', 2]]) {
  test(`A pen's ${pen} erases`, async ({ page }) => {
    const errors = watchErrors(page);
    await quietNetwork(page);
    await page.goto('agenda-desk/');
    await page.locator('[data-m="draw"]').click();
    await expect(page.locator('#cv')).toBeVisible();
    // count dark-on-light or light-on-dark ink by alpha (the pad is transparent where empty); the eraser's own ring
    // in Notes is drawn on the page too, so whole pictures are not compared
    const ink = (sel) => page.evaluate((sel) => { const el = document.querySelector(sel), d = el.getContext('2d').getImageData(0, 0, el.width, el.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (sel === '#cv' ? d[i + 3] > 0 : d[i] < 100 && d[i + 3] > 0) n++; return n }, sel);
    await expect.poll(() => page.evaluate(() => document.querySelector('#cv').width)).not.toBe(300);
    await contact(page, '#cv', { type: 'pen', id: 31, from: [0.2, 0.4], to: [0.6, 0.4] });
    expect(await ink('#cv')).toBeGreaterThan(0);
    await contact(page, '#cv', { type: 'pen', id: 32, from: [0.4, 0.2], to: [0.4, 0.6], steps: 30, buttons });
    expect(await ink('#cv')).toBe(0);

    await page.goto('ink-to-text/');
    await expect(page.locator('#icv')).toBeVisible();
    await page.waitForTimeout(300);
    const empty = await ink('#icv');
    await contact(page, '#icv', { type: 'pen', id: 33, from: [0.2, 0.3], to: [0.6, 0.3] });
    await page.waitForTimeout(150);
    const drawn = await ink('#icv');
    expect(drawn - empty).toBeGreaterThan(100);
    await contact(page, '#icv', { type: 'pen', id: 34, from: [0.4, 0.15], to: [0.4, 0.45], steps: 30, buttons });
    await page.waitForTimeout(150);
    // the stroke is gone: what is left is the empty page, give or take the eraser's ring over the ruled lines
    expect(Math.abs(await ink('#icv') - empty)).toBeLessThan((drawn - empty) / 4);
    errors.assert();
  });
}

// Apple Pencil double-tap and squeeze never reach web pages, so one tap on a button (or a key) swaps pen and eraser
test('Pencil stand-ins: the corner button, X and holding Space swap pen and eraser', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  const swap = page.locator('#qSwap');
  await expect(swap).toHaveText('Eraser');
  await swap.click();
  await expect(swap).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#tools [data-t="erase"]')).toHaveClass(/on/);
  await swap.click();
  await expect(page.locator('#tools [data-t="pen"]')).toHaveClass(/on/);
  await page.locator('#tools [data-t="hl"]').click();
  await page.keyboard.press('x');
  await expect(swap).toHaveText('Marker');
  await page.keyboard.press('x');
  await expect(page.locator('#tools [data-t="hl"]')).toHaveClass(/on/);
  await page.keyboard.down(' ');
  await expect(page.locator('#tools [data-t="erase"]')).toHaveClass(/on/);
  await page.keyboard.up(' ');
  await expect(page.locator('#tools [data-t="hl"]')).toHaveClass(/on/);

  // on the Agenda pad, the Eraser button turns any pen into an eraser
  await page.goto('agenda-desk/');
  await page.locator('[data-m="draw"]').click();
  await expect.poll(() => page.evaluate(() => document.querySelector('#cv').width)).not.toBe(300);
  const ink = () => page.evaluate(() => { const el = document.querySelector('#cv'), d = el.getContext('2d').getImageData(0, 0, el.width, el.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n });
  await contact(page, '#cv', { type: 'pen', id: 41, from: [0.2, 0.4], to: [0.6, 0.4] });
  expect(await ink()).toBeGreaterThan(0);
  await page.locator('#hwErase').click();
  await expect(page.locator('#hwErase')).toHaveAttribute('aria-pressed', 'true');
  await contact(page, '#cv', { type: 'pen', id: 42, from: [0.4, 0.2], to: [0.4, 0.6], steps: 30 });
  expect(await ink()).toBe(0);
  await page.keyboard.press('x');
  await expect(page.locator('#hwErase')).toHaveAttribute('aria-pressed', 'false');
  errors.assert();
});

// A hand touch on a button, as an iPad sends it: pointerdown, pointerup, then the click the browser makes
const tapWithHand = (page, sel, { id, size = 10 }) => page.evaluate(({ sel, id, size }) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect();
  const o = { bubbles: true, cancelable: true, composed: true, pointerId: id, pointerType: 'touch', isPrimary: false, width: size, height: size, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
  el.dispatchEvent(new PointerEvent('pointerdown', { ...o, buttons: 1 }));
  el.dispatchEvent(new PointerEvent('pointerup', o));
  el.dispatchEvent(new PointerEvent('click', o));
}, { sel, id, size });

test('The hand resting beside the pen never presses buttons; a fingertip still can', async ({ page }) => {
  const errors = watchErrors(page);
  await quietNetwork(page);
  await page.goto('ink-to-text/');
  await expect(page.locator('#icv')).toBeVisible();
  const swap = page.locator('#qSwap');
  // writing: the pen is down on the page and the side of the hand lands on the corner button
  await contact(page, '#icv', { type: 'pen', id: 51, from: [0.2, 0.3], to: [0.4, 0.32], lift: false });
  await tapWithHand(page, '#qSwap', { id: 61 });
  await expect(swap).toHaveAttribute('aria-pressed', 'false');
  await lift(page, '#icv', 'pen', 51, [0.4, 0.32]);
  // a palm (a broad contact) is ignored even with the pen lifted
  await page.waitForTimeout(400);
  await tapWithHand(page, '#qSwap', { id: 62, size: 60 });
  await expect(swap).toHaveAttribute('aria-pressed', 'false');
  // a fingertip a moment after writing works as usual
  await page.waitForTimeout(400);
  await tapWithHand(page, '#qSwap', { id: 63 });
  await expect(swap).toHaveAttribute('aria-pressed', 'true');

  // the Agenda pad: the same while writing there
  await page.goto('agenda-desk/');
  await page.locator('[data-m="draw"]').click();
  await expect.poll(() => page.evaluate(() => document.querySelector('#cv').width)).not.toBe(300);
  await contact(page, '#cv', { type: 'pen', id: 52, from: [0.2, 0.4], to: [0.5, 0.4], lift: false });
  await tapWithHand(page, '#hwErase', { id: 64 });
  await expect(page.locator('#hwErase')).toHaveAttribute('aria-pressed', 'false');
  await lift(page, '#cv', 'pen', 52, [0.5, 0.4]);
  await page.waitForTimeout(400);
  await tapWithHand(page, '#hwErase', { id: 65 });
  await expect(page.locator('#hwErase')).toHaveAttribute('aria-pressed', 'true');
  errors.assert();
});
