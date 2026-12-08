import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ink, agenda } from '../../scripts/build.mjs';

const src = (n) => readFileSync(new URL('../../src/' + n, import.meta.url), 'utf8');

test('SparkInk Notes build loads the standalone runtime and licence check first', () => {
  const out = ink(src('ink-to-text.html'));
  const at = (s) => out.indexOf(s);
  assert.ok(at('../standalone.js') > 0 && at('../standalone.js') < at('<script>'));
  assert.ok(at('../licence.js') > 0 && at('../licence.js') < at('<script>'));
  assert.ok(!out.includes('claude.ai/artifact'), 'no links back to the Claude version');
  assert.ok(!out.includes("'/_blob/'"), 'photo links are relative to the app');
});

test('SparkInk Agenda build loads the runtime and explains the reader', () => {
  const out = agenda(src('agenda-desk.html'));
  assert.ok(out.includes('../standalone.js'));
  assert.ok(out.includes('Reader settings'));
});

test('a source that no longer matches fails the build loudly', () => {
  assert.throws(() => ink('<html><meta charset="utf-8"></html>'), /text not found/);
});
