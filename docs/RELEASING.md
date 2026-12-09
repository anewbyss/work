# Releasing

## A normal release

1. Bump `version` in `package.json` (for example 1.0.1) and merge to `main`.
2. Tag it: `git tag v1.0.1 && git push origin v1.0.1`.
3. The **Release** workflow runs every check and test, then publishes a GitHub release with `inkdesk-v1.0.1.zip` (the built site) and its SHA-256.
4. The site on GitHub Pages updates by itself whenever `main` passes its checks. For another host, upload the zip's contents.

Installed copies pick up the new version on their next visit: the offline cache is named after the version and build, and `version.json` says which build is live.

## Before selling: checklist

Pricing and the store are not decided. The licence check is built, tested and switched off, so none of this is needed until then.

### Decide

- [ ] **Hosting.** A public domain with https (needed for the offline app and for installing to the home screen).
- [ ] **Model.** One-off (`lifetime`), subscription, or free trial then pay.
- [ ] **Store.** Any store that can run a webhook after payment (for example Lemon Squeezy, Paddle, Gumroad or Stripe). It must handle tax and refunds.

### Set up keys

- [ ] On a trusted machine: `npm run licence:keygen`. This writes `keys/licence-private.jwk` and prints the public key.
- [ ] Keep the private key in a password manager and in the store webhook's secret settings. It is never committed: `keys/` is ignored by git and `npm run check` fails if a private key appears anywhere.
- [ ] Losing the private key means existing licence keys still work, but no new ones can be made with it. Rotating means shipping a new public key, which stops old keys working.

### Switch on

In `web/licence-config.js`:

```js
window.INKDESK_LICENSING = {
  enabled: true,
  product: 'inkdesk',
  productName: 'SparkInk',
  publicKey: { /* the public JWK keygen printed */ },
  trialDays: 14,          // 0 for no trial
  graceDays: 7,           // days a subscription keeps working after it ends
  storeUrl: 'https://…',  // where the Buy button goes
  refreshUrl: ''          // optional: endpoint that returns a renewed key
};
```

`npm run check` refuses an enabled config without a valid public key and an https `storeUrl`.

### Issue keys

- [ ] Test by hand: `npm run licence:issue -- --plan lifetime --id test-1`, then paste the key into the app.
- [ ] Store webhook: on payment, sign a key with the same format (`scripts/licence.mjs` exports `issue()`) and email it to the buyer. Use the order number as `--id`.
- [ ] Subscriptions: issue keys with `--days` matching the billing period, and renew them on each payment (by email, or with `refreshUrl`).

### Legal and support

- [ ] Privacy policy: data stays on the device; handwriting is sent to Anthropic only when the person types a page up with their own API key.
- [ ] Terms of sale and refund policy.
- [ ] Make clear that typing up needs the buyer's own Anthropic API key, billed by Anthropic.
- [ ] A support email, and a way to resend lost keys.

## What the licence check is, and is not

Keys are signed (ECDSA P-256) and checked in the browser against the public key, so the app works offline and needs no server. It stops casual sharing and makes buying the easy path. It is not copy protection: the code runs on the buyer's device and someone determined can remove the check. Anything that must be enforced needs a server.

The check is skipped when an app is opened inside another (SparkInk Notes inside SparkInk Agenda), so a buyer is asked once.
