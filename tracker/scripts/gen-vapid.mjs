// Generates the VAPID key pair used for web push.
// Public key goes in wrangler.toml (VAPID_PUBLIC). Private JWK goes in a secret.
import { generateKeyPairSync } from 'node:crypto';
const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pubJwk = publicKey.export({ format: 'jwk' });
const privJwk = privateKey.export({ format: 'jwk' });
const b64u = (b) => Buffer.from(b).toString('base64url');
const raw = Buffer.concat([Buffer.from([4]), Buffer.from(pubJwk.x, 'base64url'), Buffer.from(pubJwk.y, 'base64url')]);
console.log('VAPID_PUBLIC (put in wrangler.toml [vars]):\n' + b64u(raw) + '\n');
console.log('VAPID_PRIVATE_JWK (store with: npx wrangler secret put VAPID_PRIVATE_JWK):\n' + JSON.stringify(privJwk) + '\n');
