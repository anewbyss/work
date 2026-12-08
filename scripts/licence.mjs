#!/usr/bin/env node
// Licence keys for Agenda Desk + Ink to Text.
//   npm run licence:keygen                      make a signing key pair (once). Private key -> keys/ (git-ignored)
//   npm run licence:issue -- --plan lifetime    print a licence key
//   npm run licence:issue -- --plan subscription --days 31 --id order_123
// Keep keys/licence-private.jwk secret (a password manager or your store's secret settings).
// Anyone with it can make keys. The public key goes in web/licence-config.js.
import { generateKeyPairSync, createPrivateKey, sign, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PRIV = path.join(ROOT, 'keys', 'licence-private.jwk');
const b64u = (b) => Buffer.from(b).toString('base64url');

export function issue(privateJwk, { product = 'inkdesk', plan = 'lifetime', days, id = randomUUID(), now = Math.floor(Date.now() / 1000) } = {}) {
  const payload = { v: 1, product, plan, id, iat: now, ...(days ? { exp: now + Math.round(days * 86400) } : {}) };
  const body = 'IDK1.' + b64u(JSON.stringify(payload));
  const key = createPrivateKey({ key: privateJwk, format: 'jwk' });
  const sig = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' });
  return body + '.' + b64u(sig);
}

export function keygen() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const pub = publicKey.export({ format: 'jwk' });
  return { publicJwk: { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, privateJwk: privateKey.export({ format: 'jwk' }) };
}

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; }

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const cmd = process.argv[2];
  if (cmd === 'keygen') {
    if (existsSync(PRIV) && !process.argv.includes('--force')) { console.error('keys/licence-private.jwk already exists. Use --force to replace it (old keys stop working).'); process.exit(1); }
    const { publicJwk, privateJwk } = keygen();
    mkdirSync(path.dirname(PRIV), { recursive: true });
    writeFileSync(PRIV, JSON.stringify(privateJwk, null, 2), { mode: 0o600 });
    console.log('Private key saved to keys/licence-private.jwk (not committed). Back it up somewhere safe.');
    console.log('Paste this into web/licence-config.js as publicKey:\n' + JSON.stringify(publicJwk));
  } else if (cmd === 'issue') {
    if (!existsSync(PRIV)) { console.error('Run `npm run licence:keygen` first.'); process.exit(1); }
    const plan = arg('plan', 'lifetime');
    if (!['lifetime', 'subscription', 'trial'].includes(plan)) { console.error('plan must be lifetime, subscription or trial'); process.exit(1); }
    const days = arg('days') ? Number(arg('days')) : (plan === 'lifetime' ? undefined : 31);
    console.log(issue(JSON.parse(readFileSync(PRIV, 'utf8')), { plan, days, id: arg('id'), product: arg('product', 'inkdesk') }));
  } else {
    console.log('Usage: node scripts/licence.mjs keygen | issue [--plan lifetime|subscription|trial] [--days N] [--id ORDER]');
  }
}
