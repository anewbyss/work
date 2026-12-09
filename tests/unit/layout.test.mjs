// The line finder for the on-device reader: lines of writing come out one box each, in reading order,
// while ruled lines, boxes and long arrows on the page are left out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = {};
new Function('self', readFileSync(new URL('../../web/hwr-layout.js', import.meta.url), 'utf8'))(root);
const { findLines } = root.sparkinkLayout;

function page(W, H) {
  const g = new Uint8Array(W * H).fill(250);
  const rect = (x, y, w, h, v = 20) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j * W + i] = v; };
  return { g, W, H, rect };
}
// a "word": letters 22 px tall, 14 px wide, 6 px apart
const word = (p, x, y, n) => { for (let i = 0; i < n; i++) p.rect(x + i * 20, y, 14, 22); };

test('two lines of words are found in reading order', () => {
  const p = page(800, 400);
  word(p, 60, 60, 5); word(p, 175, 60, 4);
  word(p, 60, 200, 6);
  const L = findLines(p.g, p.W, p.H);
  assert.equal(L.length, 2);
  assert.ok(L[0].y < L[1].y);
  assert.ok(L[0].x <= 62 && L[0].x + L[0].w >= 245, 'the two words on the first line are joined');
});

test('faint ruled lines, a drawn box and a long arrow are not read as writing', () => {
  const p = page(900, 500);
  for (let y = 40; y < 500; y += 50) p.rect(0, y, 900, 2, 200); // faint rules
  p.rect(500, 100, 300, 3); p.rect(500, 300, 300, 3); p.rect(500, 100, 3, 203); p.rect(797, 100, 3, 203); // a box
  p.rect(60, 400, 400, 3); // an arrow shaft
  word(p, 60, 150, 6);
  const L = findLines(p.g, p.W, p.H);
  assert.equal(L.length, 1);
  assert.ok(Math.abs(L[0].y - 150) < 4);
});

test('a blank page has no lines', () => {
  const p = page(600, 400);
  assert.deepEqual(findLines(p.g, p.W, p.H), []);
});

test('a line is cut from the page with only its letters: an arrow through it is left out', () => {
  const p = page(900, 300);
  word(p, 100, 100, 6);
  p.rect(20, 110, 800, 3); // an arrow shaft running through the writing and beyond
  const letters = {}, L = findLines(p.g, p.W, p.H, { letters });
  assert.equal(L.length, 1);
  const dark = (c) => { let n = 0; for (let i = 0; i < c.px.length; i += 3) if (c.px[i] < 128) n++; return n; };
  const plain = root.sparkinkLayout.linePixels(p.g, p.W, p.H, L[0], 1), clean = root.sparkinkLayout.linePixels(p.g, p.W, p.H, L[0], 1, letters);
  assert.ok(dark(clean) >= 6 * 14 * 22 * 0.9, 'the letters stay');
  assert.ok(dark(clean) < dark(plain), 'the shaft beside the letters goes');
});

test('a tall letter from the line below that reaches into a line is left out of it', () => {
  const p = page(900, 400);
  word(p, 100, 100, 6); // line one: y 100 to 122
  word(p, 100, 160, 6); // line two
  p.rect(250, 116, 6, 66); // a tall letter of line two (an l or a k), reaching up into line one
  const letters = {}, L = findLines(p.g, p.W, p.H, { letters });
  assert.equal(L.length, 2);
  const dark = (c) => { let n = 0; for (let i = 0; i < c.px.length; i += 3) if (c.px[i] < 128) n++; return n; };
  assert.equal(dark(root.sparkinkLayout.linePixels(p.g, p.W, p.H, L[0], 1, letters)), 6 * 14 * 22, 'line one keeps exactly its own letters');
});
