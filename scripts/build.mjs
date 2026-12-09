#!/usr/bin/env node
// Builds the site into dist/ from src/ (the app pages) and web/ (the standalone runtime, start page,
// service worker and licensing). Every replacement must match, so a changed source fails loudly.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { MODEL, MODEL_DIR, MODEL_FILES, REVISION } from './fetch-model.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const DIST = path.join(ROOT, 'dist');
const read = (p) => readFileSync(path.join(ROOT, p), 'utf8');
const pkg = JSON.parse(read('package.json'));

function sub(s, a, b, name) {
  if (!s.includes(a)) throw new Error(`build: ${name}: text not found: ${a.slice(0, 70)}`);
  return s.split(a).join(b);
}
const ICONS = '<link rel="icon" href="../icon.svg" type="image/svg+xml">\n<link rel="apple-touch-icon" href="../icon-180.png">\n<link rel="manifest" href="../manifest.webmanifest">';
const HEAD = '<meta charset="utf-8">\n' + ICONS + '\n<script src="../standalone.js"></script>\n<script src="../licence-config.js"></script>\n<script src="../licence.js"></script>';

// The on-device reader: Transformers.js (with ONNX Runtime inside), ONNX Runtime's WebAssembly engine, our worker and
// line finder, and the handwriting model (downloaded into vendor/ by scripts/fetch-model.mjs, pinned and checked)
export const READER_FILES = [
  ['node_modules/@huggingface/transformers/dist/transformers.min.js', 'transformers.min.js'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.mjs'],
  ['node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.asyncify.wasm'],
  ['node_modules/@huggingface/transformers/LICENSE', 'LICENSE-transformers.js.txt'],
  ['web/hwr-worker.js', 'worker.js'], ['web/hwr-layout.js', 'layout.js'], ['web/hwr-read.js', 'read.js'],
  ...Object.keys(MODEL_FILES).map((f) => [path.relative(ROOT, path.join(MODEL_DIR, f)), `models/${MODEL}/${f}`]),
];
const READER_NOTICE = `The handwriting model is TrOCR small (handwritten) by Microsoft, MIT licence
(https://github.com/microsoft/unilm/tree/master/trocr), as converted to ONNX by Xenova
(https://huggingface.co/${MODEL}, revision ${REVISION}).
Transformers.js by Hugging Face: Apache License 2.0 (LICENSE-transformers.js.txt).
ONNX Runtime Web by Microsoft (https://github.com/microsoft/onnxruntime): MIT licence.

TrOCR and ONNX Runtime are each released under the MIT licence:

Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
documentation files (the "Software"), to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit
persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the
Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR
COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR
OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
`;

export function ink(s) {
  s = sub(s, '<meta charset="utf-8">', HEAD, 'ink');
  s = sub(s, "const bgUrl=b=>b.id?'/_blob/'+b.id:b.src;", "const bgUrl=b=>b.id?(window.__blobUrl?__blobUrl(b.id):'_blob/'+b.id):b.src;", 'ink');
  s = sub(s, "IMG.set('/_blob/'+r.id,e)", 'IMG.set(bgUrl({id:r.id}),e)', 'ink');
  s = sub(s, 'https://claude.ai/artifact/A5GE3nUH9yGUXbMAz9zEqh', '../agenda-desk/', 'ink');
  s = s.replace('Saved to your Claude account, so they follow you to your other devices.', 'Saved on this device, in this browser. Download them (Word, PDF or Markdown) to keep a copy elsewhere.');
  s = s.split('Saved to your Claude account').join('Saved on this device');
  s = sub(s, "'Typing up needs Claude, which this view cannot reach. Your notebooks still work.'",
    "'To type up pages, choose a reader in Reader settings: free on this device, or your own API key.'", 'ink');
  s = sub(s, 'const online=()=>navigator.onLine!==false;', 'const online=()=>navigator.onLine!==false||!!(window.claude&&window.claude.onDevice&&window.claude.onDevice());', 'ink');
  s = sub(s, "'Typing up needs Claude with image access, which this view does not have.'",
    "'The reader you chose cannot see images, so it cannot type up pages. Choose another reader in Reader settings.'", 'ink');
  return s;
}

export function agenda(s) {
  s = sub(s, '<meta charset="utf-8">', HEAD, 'agenda');
  s = sub(s, "'Reading handwriting needs Claude, which this view cannot reach. You can still type your notes.'",
    "'To read handwriting, choose a reader in Reader settings (bottom right): free on this device, or your own API key. Typing works either way.'", 'agenda');
  s = sub(s, '>Refine with Claude</button>', '>Refine with your reader</button>', 'agenda');
  s = sub(s, "if(s)$('#bRefine').hidden=false;", "if(s&&!s.imagesOnly)$('#bRefine').hidden=false;", 'agenda');
  // The on-device reader works offline
  s = sub(s, "if(!navigator.onLine){S.hwWait=true;save();", "if(!navigator.onLine&&!onDev()){S.hwWait=true;save();", 'agenda');
  s = sub(s, "if(!navigator.onLine){hwMsg('You are offline. Check your handwriting", "if(!navigator.onLine&&!onDev()){hwMsg('You are offline. Check your handwriting", 'agenda');
  s = sub(s, "if(!navigator.onLine&&!hwCtl&&hwReady&&!S.hwWait)", "if(!navigator.onLine&&!onDev()&&!hwCtl&&hwReady&&!S.hwWait)", 'agenda');
  s = sub(s, "/* ---------- capabilities: downloads + Claude ---------- */", "/* ---------- capabilities: downloads + Claude ---------- */\nconst onDev=()=>!!(window.claude&&window.claude.onDevice&&window.claude.onDevice());", 'agenda');
  s = sub(s, "'Reading handwriting needs Claude with image access, which this view does not have. You can still type your notes.'",
    "'The reader you chose cannot see images, so it cannot read handwriting. Type your notes, or choose another reader in Reader settings.'", 'agenda');
  return s;
}

function write(rel, text) {
  const p = path.join(DIST, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  writeFileSync(p, text);
  return text;
}

export function build() {
  rmSync(DIST, { recursive: true, force: true });
  const out = {};
  out['ink-to-text/index.html'] = write('ink-to-text/index.html', ink(read('src/ink-to-text.html')));
  out['agenda-desk/ink.html'] = write('agenda-desk/ink.html', out['ink-to-text/index.html']);
  out['agenda-desk/index.html'] = write('agenda-desk/index.html', agenda(read('src/agenda-desk.html')));
  for (const f of ['index.html', 'standalone.js', 'licence.js', 'licence-config.js', 'icon.svg', 'mascot.svg', 'manifest.webmanifest']) out[f] = write(f, read('web/' + f));
  for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png']) copyFileSync(path.join(ROOT, 'web', f), path.join(DIST, f));
  // The free on-device reader, served from this site so nothing is fetched from elsewhere
  for (const [from, to] of READER_FILES) {
    if (!existsSync(path.join(ROOT, from))) throw new Error(`build: ${from} is missing (run npm ci, then npm run fetch-model)`);
    mkdirSync(path.dirname(path.join(DIST, 'reader', to)), { recursive: true });
    copyFileSync(path.join(ROOT, from), path.join(DIST, 'reader', to));
  }
  write('reader/NOTICE.txt', READER_NOTICE);
  // The reader's offline cache is named after what is in it, so it is kept across app updates until the reader changes
  const rh = createHash('sha256');
  for (const [f] of READER_FILES) rh.update(readFileSync(path.join(ROOT, f)));
  const readerId = rh.digest('hex').slice(0, 10);
  // The offline cache is named after the version and the content, so every release reaches installed apps.
  const hash = createHash('sha256').update(Object.values(out).join('\0')).digest('hex').slice(0, 10);
  write('sw.js', sub(sub(read('web/sw.js'), 'const CACHE = "inkdesk-v2";', `const CACHE = "inkdesk-${pkg.version}-${hash}";`, 'sw'), 'const READER_CACHE = "sparkink-reader-dev";', `const READER_CACHE = "sparkink-reader-${readerId}";`, 'sw'));
  write('version.json', JSON.stringify({ version: pkg.version, build: hash }) + '\n');
  copyFileSync(path.join(ROOT, 'web', '.nojekyll'), path.join(DIST, '.nojekyll'));
  return { version: pkg.version, build: hash };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = build();
  console.log(`Built dist/ (version ${r.version}, build ${r.build})`);
}
