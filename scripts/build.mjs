#!/usr/bin/env node
// Builds the site into dist/ from src/ (the app pages) and web/ (the standalone runtime, start page,
// service worker and licensing). Every replacement must match, so a changed source fails loudly.
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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

export function ink(s) {
  s = sub(s, '<meta charset="utf-8">', HEAD, 'ink');
  s = sub(s, "const bgUrl=b=>b.id?'/_blob/'+b.id:b.src;", "const bgUrl=b=>b.id?(window.__blobUrl?__blobUrl(b.id):'_blob/'+b.id):b.src;", 'ink');
  s = sub(s, "IMG.set('/_blob/'+r.id,e)", 'IMG.set(bgUrl({id:r.id}),e)', 'ink');
  s = sub(s, 'https://claude.ai/artifact/A5GE3nUH9yGUXbMAz9zEqh', '../agenda-desk/', 'ink');
  s = s.replace('Saved to your Claude account, so they follow you to your other devices.', 'Saved on this device, in this browser. Download them (Word, PDF or Markdown) to keep a copy elsewhere.');
  s = s.split('Saved to your Claude account').join('Saved on this device');
  s = sub(s, "'Typing up needs Claude, which this view cannot reach. Your notebooks still work.'",
    "'To type up pages, add your API key in Reader settings. Or write with Apple Pencil in the text box.'", 'ink');
  s = sub(s, "'Typing up needs Claude with image access, which this view does not have.'",
    "'The reader you chose cannot see images, so it cannot type up pages. Choose Anthropic or OpenCode in Reader settings.'", 'ink');
  return s;
}

export function agenda(s) {
  s = sub(s, '<meta charset="utf-8">', HEAD, 'agenda');
  s = sub(s, "'Reading handwriting needs Claude, which this view cannot reach. You can still type your notes.'",
    "'To read handwriting, add your API key in Reader settings (bottom right), or write with Apple Pencil straight into the notes box. Typing works either way.'", 'agenda');
  s = sub(s, '>Refine with Claude</button>', '>Refine with your reader</button>', 'agenda');
  s = sub(s, "'Reading handwriting needs Claude with image access, which this view does not have. You can still type your notes.'",
    "'The reader you chose cannot see images, so it cannot read handwriting. Type your notes, or choose Anthropic or OpenCode in Reader settings.'", 'agenda');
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
  // The offline cache is named after the version and the content, so every release reaches installed apps.
  const hash = createHash('sha256').update(Object.values(out).join('\0')).digest('hex').slice(0, 10);
  write('sw.js', sub(read('web/sw.js'), 'const CACHE = "inkdesk-v2";', `const CACHE = "inkdesk-${pkg.version}-${hash}";`, 'sw'));
  write('version.json', JSON.stringify({ version: pkg.version, build: hash }) + '\n');
  copyFileSync(path.join(ROOT, 'web', '.nojekyll'), path.join(DIST, '.nojekyll'));
  return { version: pkg.version, build: hash };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = build();
  console.log(`Built dist/ (version ${r.version}, build ${r.build})`);
}
