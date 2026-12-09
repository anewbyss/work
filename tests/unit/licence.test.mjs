import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { keygen, issue } from '../../scripts/licence.mjs';

// web/licence.js is a plain browser script; load it the way a page would, with a CommonJS-style hook.
const mod = { exports: {} };
new Function('module', readFileSync(new URL('../../web/licence.js', import.meta.url), 'utf8'))(mod);
const L = mod.exports;
const { publicJwk, privateJwk } = keygen();
const cfg = { enabled: true, product: 'inkdesk', publicKey: publicJwk, graceDays: 7 };
const now = Math.floor(Date.now() / 1000);

test('a lifetime key verifies', async () => {
  const r = await L.verify(issue(privateJwk, { plan: 'lifetime' }), cfg);
  assert.equal(r.ok, true);
  assert.equal(r.payload.plan, 'lifetime');
  assert.equal(r.payload.exp, undefined);
});

test('spaces and line breaks pasted into a key are ignored', async () => {
  const k = issue(privateJwk, {});
  assert.equal((await L.verify(k.slice(0, 20) + ' \n ' + k.slice(20), cfg)).ok, true);
});

test('a changed payload fails the signature', async () => {
  const [a, b, c] = issue(privateJwk, { plan: 'trial', days: 1 }).split('.');
  const p = JSON.parse(Buffer.from(b, 'base64url').toString());
  p.plan = 'lifetime'; delete p.exp;
  const forged = [a, Buffer.from(JSON.stringify(p)).toString('base64url'), c].join('.');
  assert.equal((await L.verify(forged, cfg)).reason, 'signature');
});

test('a key signed by someone else fails', async () => {
  const other = keygen();
  assert.equal((await L.verify(issue(other.privateJwk, {}), cfg)).reason, 'signature');
});

test('a key for another product is refused', async () => {
  assert.equal((await L.verify(issue(privateJwk, { product: 'other' }), cfg)).reason, 'product');
});

test('subscriptions work through the grace period, then expire', async () => {
  const k = issue(privateJwk, { plan: 'subscription', days: 30, now: now - 34 * 86400 }); // ended 4 days ago
  const inGrace = await L.verify(k, cfg);
  assert.equal(inGrace.ok, true);
  assert.equal(inGrace.inGrace, true);
  const k2 = issue(privateJwk, { plan: 'subscription', days: 30, now: now - 40 * 86400 }); // ended 10 days ago
  assert.equal((await L.verify(k2, cfg)).reason, 'expired');
});

test('keys dated in the future are refused', async () => {
  assert.equal((await L.verify(issue(privateJwk, { now: now + 86400 }), cfg)).reason, 'not_yet');
});

test('rubbish and missing settings are handled', async () => {
  assert.equal((await L.verify('hello', cfg)).reason, 'format');
  assert.equal((await L.verify('IDK1.e30.AAAA', cfg)).reason, 'format');
  assert.equal((await L.verify(issue(privateJwk, {}), { ...cfg, publicKey: null })).reason, 'no_public_key');
});

test('with licensing off, everything is allowed', async () => {
  assert.deepEqual(await L.status({ enabled: false }), { allowed: true, licensed: false, reason: 'disabled' });
});

test('status: trial, then locked, then unlocked by a key', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  try {
    const trial = await L.status({ ...cfg, trialDays: 14 });
    assert.equal(trial.allowed, true);
    assert.equal(trial.trialDaysLeft, 14);
    store.set('inkdesk.firstRun', String(Date.now() - 15 * 86400000));
    const locked = await L.status({ ...cfg, trialDays: 14 });
    assert.equal(locked.allowed, false);
    assert.equal(locked.reason, 'missing');
    assert.equal((await L.activate('nope', cfg)).ok, false);
    assert.equal((await L.activate(issue(privateJwk, {}), cfg)).ok, true);
    const open = await L.status({ ...cfg, trialDays: 14 });
    assert.equal(open.allowed, true);
    assert.equal(open.licensed, true);
    L.deactivate();
    assert.equal((await L.status({ ...cfg, trialDays: 14 })).allowed, false);
  } finally { delete globalThis.localStorage; }
});
