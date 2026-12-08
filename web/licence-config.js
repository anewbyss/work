/* Licensing settings. Off until you are ready to sell; see docs/RELEASING.md.
   To turn on: run `npm run licence:keygen`, paste the public key below, set enabled: true,
   choose a trial length and add your store link. Never put the private key here. */
window.INKDESK_LICENSING = {
  enabled: false,
  product: 'inkdesk',
  productName: 'Agenda Desk + Ink to Text',
  publicKey: null,      // { kty: 'EC', crv: 'P-256', x: '…', y: '…' }
  trialDays: 0,         // e.g. 14 for a free trial; 0 = no trial
  graceDays: 7,         // days a subscription keeps working after its key expires
  storeUrl: '',         // where the "Buy a licence" button goes
  refreshUrl: ''        // optional: POST {key} -> {key} to renew subscription keys
};
