/* Licence check for SparkInk Agenda and SparkInk Notes. Switched off until licence-config.js sets enabled: true.

   A licence key is a signed token, checked on the device with a public key, so it works offline and needs
   no server:   IDK1.<base64url(JSON payload)>.<base64url(ECDSA P-256 / SHA-256 signature, IEEE P1363)>
   Payload: { v: 1, product, plan: "lifetime" | "subscription" | "trial", id, iat, exp? }   (times in seconds)

   Any store can be plugged in later: a webhook signs a key with scripts/licence.mjs's logic and emails it.
   Subscriptions get keys with an `exp`; renewals issue a fresh key, or `refreshUrl` swaps an old key for a
   new one. This is a client-side check: it keeps honest people honest, it is not copy protection.

   Works in browsers and in Node (for tests): exports InkDeskLicence. */
(function (root) {
  'use strict';
  var PREFIX = 'IDK1';
  var STORE = 'inkdesk.licence', FIRST = 'inkdesk.firstRun';
  var subtle = (root.crypto && root.crypto.subtle) || null;

  function b64uToBytes(s) {
    s = String(s).replace(/-/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    var bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  var enc = new TextEncoder(), dec = new TextDecoder();

  function parse(key) {
    var parts = String(key || '').trim().replace(/\s+/g, '').split('.');
    if (parts.length !== 3 || parts[0] !== PREFIX) return null;
    try { return { body: parts[0] + '.' + parts[1], payload: JSON.parse(dec.decode(b64uToBytes(parts[1]))), sig: b64uToBytes(parts[2]) }; }
    catch (e) { return null; }
  }

  /* -> { ok, reason, payload }   reason: format | signature | product | expired | not_yet | no_public_key | no_crypto */
  async function verify(key, cfg, now) {
    cfg = cfg || {};
    now = now == null ? Math.floor(Date.now() / 1000) : now;
    var t = parse(key);
    if (!t || !t.payload || t.payload.v !== 1) return { ok: false, reason: 'format' };
    if (!cfg.publicKey) return { ok: false, reason: 'no_public_key' };
    if (!subtle) return { ok: false, reason: 'no_crypto' };
    var good = false;
    try {
      var pk = await subtle.importKey('jwk', cfg.publicKey, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      good = await subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pk, t.sig, enc.encode(t.body));
    } catch (e) { good = false; }
    if (!good) return { ok: false, reason: 'signature' };
    var p = t.payload;
    if (cfg.product && p.product !== cfg.product) return { ok: false, reason: 'product', payload: p };
    if (p.iat && p.iat > now + 300) return { ok: false, reason: 'not_yet', payload: p };
    if (p.exp && now > p.exp + (cfg.graceDays || 0) * 86400) return { ok: false, reason: 'expired', payload: p };
    return { ok: true, reason: null, payload: p, inGrace: !!(p.exp && now > p.exp) };
  }

  function ls() { try { return root.localStorage || null; } catch (e) { return null; } }

  /* Trial: counted from the first time the app is opened on this device. */
  function trialLeft(cfg, nowMs) {
    if (!cfg.trialDays) return 0;
    var s = ls(); nowMs = nowMs || Date.now();
    var first = s && +s.getItem(FIRST);
    if (!first) { first = nowMs; if (s) s.setItem(FIRST, String(first)); }
    return Math.max(0, Math.ceil((first + cfg.trialDays * 86400000 - nowMs) / 86400000));
  }

  /* -> { allowed, licensed, reason, payload, trialDaysLeft } */
  async function status(cfg) {
    cfg = cfg || {};
    if (!cfg.enabled) return { allowed: true, licensed: false, reason: 'disabled' };
    var s = ls(), key = s && s.getItem(STORE);
    if (key) {
      var r = await verify(key, cfg);
      if (!r.ok && r.reason === 'expired' && cfg.refreshUrl) {
        var fresh = await refresh(key, cfg);
        if (fresh) { s.setItem(STORE, fresh); r = await verify(fresh, cfg); }
      }
      if (r.ok) return { allowed: true, licensed: true, reason: null, payload: r.payload, inGrace: r.inGrace };
      var left0 = trialLeft(cfg);
      return { allowed: left0 > 0, licensed: false, reason: r.reason, payload: r.payload, trialDaysLeft: left0 };
    }
    var left = trialLeft(cfg);
    return { allowed: left > 0, licensed: false, reason: left > 0 ? 'trial' : 'missing', trialDaysLeft: left };
  }

  async function refresh(key, cfg) {
    try {
      var r = await fetch(cfg.refreshUrl, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: key }) });
      if (!r.ok) return null;
      var j = await r.json();
      return j && typeof j.key === 'string' ? j.key : null;
    } catch (e) { return null; }
  }

  async function activate(key, cfg) {
    var r = await verify(key, cfg);
    if (r.ok) { var s = ls(); if (s) s.setItem(STORE, String(key).trim().replace(/\s+/g, '')); }
    return r;
  }
  function deactivate() { var s = ls(); if (s) s.removeItem(STORE); }

  /* ---- the unlock screen (browser only) ---- */
  var WHY = { format: 'That is not a licence key. It starts with IDK1.', signature: 'That key is not valid.', product: 'That key is for a different product.', expired: 'That licence has ended. Renew it, then enter the new key.', not_yet: 'That key is not active yet.', no_public_key: 'Licensing is not set up on this site yet.', no_crypto: 'This browser cannot check licence keys. Update it and try again.', missing: '' };
  function screen(cfg, st) {
    var d = root.document, el = d.createElement('div');
    el.id = 'lic';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'lic-h');
    el.innerHTML = '<style>#lic{position:fixed;inset:0;z-index:10000;background:#0B1020;color:#EEF2FF;display:grid;place-items:center;padding:24px;font:17px/1.55 Fredoka,Archivo,system-ui,sans-serif}' +
      '#lic .b{max-width:520px;width:100%}#lic h2{font-size:34px;line-height:1;margin:0 0 12px;font-weight:900}#lic p{margin:0 0 14px;color:#A6B1CC}' +
      '#lic input{width:100%;min-height:50px;padding:8px 12px;border:2px solid #3DDCF5;border-radius:14px;background:#141C35;color:#EEF2FF;font:15px ui-monospace,monospace;box-sizing:border-box}' +
      '#lic .r{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}#lic button,#lic a.buy{min-height:50px;padding:0 20px;border:2px solid #EEF2FF;border-radius:999px;font:800 16px system-ui,sans-serif;cursor:pointer;text-decoration:none;display:inline-flex;align-items:center}' +
      '#lic button{background:#FFD23F;border-color:#FFD23F;color:#14213D}#lic a.buy{background:transparent;color:#EEF2FF}#lic .e{color:#FF8FA3;font-weight:700;min-height:1.5em}</style>' +
      '<div class="b"><h2 id="lic-h">Unlock ' + (cfg.productName || 'the app') + '</h2>' +
      '<p>' + (st.reason === 'expired' ? WHY.expired : 'Enter the licence key from your purchase email.') + ' Your notes stay on this device either way.</p>' +
      '<label for="lic-k" style="font-weight:700">Licence key</label><input id="lic-k" autocomplete="off" spellcheck="false" placeholder="IDK1.…">' +
      '<p class="e" id="lic-e" aria-live="polite"></p><div class="r"><button type="button" id="lic-go">Unlock</button>' +
      (cfg.storeUrl ? '<a class="buy" href="' + cfg.storeUrl + '" target="_blank" rel="noopener">Buy a licence</a>' : '') + '</div></div>';
    d.body.appendChild(el);
    var k = d.getElementById('lic-k'), e = d.getElementById('lic-e');
    k.focus();
    d.getElementById('lic-go').onclick = async function () {
      var r = await activate(k.value, cfg);
      if (r.ok) { el.remove(); root.location.reload(); } else e.textContent = WHY[r.reason] || 'That key did not work.';
    };
    k.onkeydown = function (ev) { if (ev.key === 'Enter') d.getElementById('lic-go').click(); };
  }

  async function gate() {
    var cfg = root.INKDESK_LICENSING || { enabled: false };
    if (!cfg.enabled || root.top !== root) return { allowed: true }; // inside SparkInk Agenda: the outer page is checked
    var st = await status(cfg);
    if (!st.allowed) {
      var show = function () { screen(cfg, st); };
      if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', show); else show();
    }
    return st;
  }

  var api = { verify: verify, status: status, activate: activate, deactivate: deactivate, trialLeft: trialLeft, parse: parse, gate: gate, PREFIX: PREFIX };
  root.InkDeskLicence = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root.document) root.InkDeskLicence.ready = gate();
})(typeof window !== 'undefined' ? window : globalThis);
