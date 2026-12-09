#!/usr/bin/env node
// Release checks on the built site (dist/) and the repository. Fails with a list of problems.
//  1. every script parses as ES2020, so older iPads (Safari 14+) can run it
//  2. no syntax or built-ins that crash Safari before 16.4 (one of these once blanked the app)
//  3. no secrets: API keys, private keys, licence signing keys
//  4. pages only reach known hosts
//  5. pages have a language, title and viewport; files stay under a size budget
//  6. licensing settings are safe to ship
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as acorn from 'acorn';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const problems = [];
const bad = (file, msg) => problems.push(`${path.relative(ROOT, file)}: ${msg}`);

if (!existsSync(DIST)) { console.error('dist/ is missing: run `npm run build` first.'); process.exit(1); }
const walk = (d) => readdirSync(d).flatMap((n) => { const p = path.join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; });
// dist/reader/ holds the on-device reader. Transformers.js and ONNX Runtime are third-party, large and built for current
// browsers (the reader needs module workers and WebAssembly SIMD anyway): they are only loaded when a page is read on the
// device. Our own worker and line finder in it are checked as modules below; every file must be served from this site.
const files = walk(DIST).filter((f) => /\.(html|js)$/.test(f) && !f.includes(`${path.sep}reader${path.sep}`));
const READER = path.join(DIST, 'reader');
for (const f of ['transformers.min.js', 'ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm', 'worker.js', 'layout.js', 'read.js', 'NOTICE.txt',
  'models/Xenova/trocr-small-handwritten/onnx/encoder_model_quantized.onnx', 'models/Xenova/trocr-small-handwritten/onnx/decoder_model_merged_quantized.onnx'])
  if (!existsSync(path.join(READER, f))) problems.push(`dist/reader/${f}: missing (on-device reader)`);
for (const f of walk(READER)) if (statSync(f).size > 95e6) bad(f, 'over GitHub Pages\' 100 MB file limit');
for (const f of ['worker.js', 'layout.js', 'read.js']) {
  const p = path.join(READER, f), code = existsSync(p) ? readFileSync(p, 'utf8') : '';
  try { acorn.parse(code, { ecmaVersion: 2020, sourceType: 'module' }); } catch (e) { bad(p, `does not parse as an ES2020 module: ${e.message}`); }
  if (/https?:\/\//.test(code.replace(/\/\*[\s\S]*?\*\//g, ''))) bad(p, 'the on-device reader must not reach other sites');
}
{ const w = existsSync(path.join(READER, 'worker.js')) ? readFileSync(path.join(READER, 'worker.js'), 'utf8') : '';
  for (const k of ['env.allowRemoteModels = false', "env.localModelPath = new URL('models/', HERE)", 'wasmPaths = HERE']) if (!w.includes(k)) problems.push(`dist/reader/worker.js: the reader must load only from this site (${k})`); }

const ALLOWED_HOSTS = new Set([
  'fonts.googleapis.com', 'fonts.gstatic.com',   // fonts
  'cdnjs.cloudflare.com',                         // PDF reader (pdf.js), loaded only when importing a PDF
  'api.anthropic.com',                            // optional reader, with the person's own key
  'opencode.ai', 'inference-api.nousresearch.com', // other readers: OpenCode Zen, Hermes (Nous Research)
  'schemas.openxmlformats.org', 'purl.org', 'www.w3.org' // XML namespaces inside Word files and SVG
]);
const SAFARI = [
  [/\(\?<[=!]/, 'regex lookbehind (Safari 16.4+)'],
  [/\.at\(\s*-?\d/, 'Array/String .at() (Safari 15.4+)'],
  [/\.findLast(Index)?\(/, 'findLast (Safari 15.4+)'],
  [/\bstructuredClone\(/, 'structuredClone (Safari 15.4+)'],
  [/\bObject\.hasOwn\(/, 'Object.hasOwn (Safari 15.4+)'],
  [/\.toSorted\(|\.toReversed\(|\.toSpliced\(/, 'change-array-by-copy (Safari 16+)'],
];
const BUDGET = 400 * 1024;

for (const f of files) {
  const text = readFileSync(f, 'utf8');
  if (Buffer.byteLength(text) > BUDGET) bad(f, `${(Buffer.byteLength(text) / 1024) | 0} KB is over the ${BUDGET / 1024} KB budget`);
  const scripts = f.endsWith('.js') ? [text] : [...text.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  scripts.forEach((code, i) => {
    try { acorn.parse(code, { ecmaVersion: 2020, sourceType: 'script', allowReturnOutsideFunction: false }); }
    catch (e) { bad(f, `script ${i + 1} does not parse as ES2020 (older Safari): ${e.message}`); }
    for (const [re, what] of SAFARI) { const m = code.match(re); if (m) bad(f, `uses ${what}: "${code.slice(Math.max(0, m.index - 30), m.index + 30).replace(/\s+/g, ' ')}"`); }
  });
  for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) if (!ALLOWED_HOSTS.has(m[1].toLowerCase())) bad(f, `reaches an unlisted host: ${m[1]}`);
  if (f.endsWith('.html')) {
    if (!/<html[^>]*\blang="[a-z]/i.test(text)) bad(f, 'missing <html lang>');
    if (!/<title>[^<]+<\/title>/.test(text)) bad(f, 'missing <title>');
    if (!/<meta name="viewport"/.test(text)) bad(f, 'missing viewport meta');
  }
}

// Secrets anywhere in the tracked repository.
let tracked = [];
try { tracked = execSync('git ls-files', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean); } catch (e) { tracked = []; }
for (const rel of tracked.concat(files.map((f) => path.relative(ROOT, f)))) {
  const p = path.join(ROOT, rel);
  if (!existsSync(p) || statSync(p).size > 2e6) continue;
  if (/^keys\//.test(rel)) bad(p, 'signing keys must never be committed');
  const t = readFileSync(p, 'utf8');
  if (/sk-ant-[A-Za-z0-9_-]{16,}/.test(t)) bad(p, 'contains what looks like an Anthropic API key');
  if (/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(t)) bad(p, 'contains a private key');
  if (/"kty"\s*:\s*"EC"[^}]*"d"\s*:/.test(t) || /\bkty:\s*'EC'[^}]*\bd:\s*'/.test(t)) bad(p, 'contains a private signing key (JWK with "d")');
}

// Licensing settings.
const cfgText = readFileSync(path.join(DIST, 'licence-config.js'), 'utf8');
const cfg = (() => { const w = {}; new Function('window', cfgText)(w); return w.INKDESK_LICENSING; })();
if (!cfg || typeof cfg.enabled !== 'boolean') bad(path.join(DIST, 'licence-config.js'), 'INKDESK_LICENSING.enabled must be true or false');
else if (cfg.enabled) {
  if (!cfg.publicKey || cfg.publicKey.kty !== 'EC' || cfg.publicKey.crv !== 'P-256' || !cfg.publicKey.x || !cfg.publicKey.y) bad(path.join(DIST, 'licence-config.js'), 'licensing is on but publicKey is not a P-256 public JWK');
  if (cfg.publicKey && cfg.publicKey.d) bad(path.join(DIST, 'licence-config.js'), 'publicKey contains the private part "d"');
  if (!/^https:\/\//.test(cfg.storeUrl || '')) bad(path.join(DIST, 'licence-config.js'), 'licensing is on but storeUrl is not an https link');
}

if (problems.length) {
  console.error(`✗ ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n  - ` + problems.join('\n  - '));
  process.exit(1);
}
console.log(`✓ checks passed (${files.length} files)`);
