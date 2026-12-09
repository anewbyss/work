/* Standalone runtime for SparkInk Agenda and SparkInk Notes, so they work as ordinary web apps:
   - notebooks, settings and imported photos are kept on this device (IndexedDB), shared by both apps on this site;
   - downloads are saved by the browser;
   - the apps keep working offline once opened (service worker);
   - reading handwriting is optional: free on this device with a handwriting model (no key, nothing sent), or with the person's own
     API key for Anthropic, OpenCode Zen or Hermes, kept only on this device.
   It provides the small window.claude interface the apps were written against. */
(function () {
  if (window.claude) return;
  const BASE = (document.currentScript && document.currentScript.src) || location.href;
  const KEY = 'inkdesk.apiKey', PKEY = 'inkdesk.provider', MKEY = 'inkdesk.model';
  // Who reads the handwriting, with the person's own key. OpenCode Zen and Nous Research speak the OpenAI chat format.
  const PROVIDERS = {
    device: { name: 'On this device (free, no key)', short: 'On device', vision: true, local: true },
    anthropic: { name: 'Anthropic (Claude)', short: 'Claude', vision: true, keyHint: 'sk-ant-…', where: 'console.anthropic.com' },
    opencode: { name: 'OpenCode Zen', short: 'OpenCode', vision: true, url: 'https://opencode.ai/zen/v1/chat/completions', keyHint: 'OpenCode Zen API key', where: 'opencode.ai/zen', model: '',
      modelHint: 'Model ID from opencode.ai/zen. Pick one that can read images.' },
    // Hermes reads text only: handwriting is read on this device first, then Hermes fixes what was misread
    nous: { name: 'Hermes (Nous Research)', short: 'Hermes', vision: true, viaDevice: true, url: 'https://inference-api.nousresearch.com/v1/chat/completions', keyHint: 'Nous Portal API key', where: 'portal.nousresearch.com', model: 'Hermes-4-70B',
      modelHint: 'Hermes model ID, for example Hermes-4-70B or Hermes-4-405B.' }
  };
  // With no choice saved, the free on-device reader is used; a key saved before readers could be chosen is Anthropic's
  const provider = () => PROVIDERS[localStorage.getItem(PKEY)] ? localStorage.getItem(PKEY) : localStorage.getItem(KEY) ? 'anthropic' : 'device';
  const modelFor = id => (id === 'anthropic' ? '' : (localStorage.getItem(MKEY) || PROVIDERS[id].model || '')).trim();
  const DB_NAME = 'inkdesk', STORES = ['docs', 'blobs'];
  let dbp;
  const idb = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => STORES.forEach(s => r.result.objectStoreNames.contains(s) || r.result.createObjectStore(s));
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (store, mode, fn) => { const d = await idb(); return new Promise((res, rej) => { const t = d.transaction(store, mode), p = Promise.resolve(fn(t.objectStore(store))); p.catch(() => { }); t.oncomplete = () => res(p); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error) }) };
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) });

  /* ---- documents: the same shape as the Claude data API the apps use ---- */
  const clone = v => JSON.parse(JSON.stringify(v));
  function docRef(path) {
    return {
      id: path.split('/').pop(), path,
      get: async () => { const v = await tx('docs', 'readonly', s => req(s.get(path))); return { id: path.split('/').pop(), exists: v !== undefined, data: () => clone(v) } },
      set: async d => { await tx('docs', 'readwrite', s => req(s.put(clone(d), path))) },
      delete: async () => { await tx('docs', 'readwrite', s => req(s.delete(path))) },
      collection: sub => colRef(path + '/' + sub)
    };
  }
  function colRef(path, filter) {
    return {
      path,
      doc: id => docRef(path + '/' + id),
      where: (f, op, v) => colRef(path, [f, v]),
      get: async () => {
        const pre = path + '/', range = IDBKeyRange.bound(pre, pre + '￿');
        const [keys, vals] = await tx('docs', 'readonly', s => Promise.all([req(s.getAllKeys(range)), req(s.getAll(range))]));
        const docs = keys.map((k, i) => [k, vals[i]]).filter(([k]) => !k.slice(pre.length).includes('/'))
          .filter(([, d]) => !filter || (d && d[filter[0]] === filter[1]))
          .map(([k, d]) => ({ id: k.split('/').pop(), exists: true, data: () => clone(d) }));
        return { docs, size: docs.length, empty: !docs.length };
      }
    };
  }
  const db = { doc: docRef, collection: colRef };
  const user = { id: async () => 'device' };

  /* ---- imported photos: kept as blobs, shown through object URLs ---- */
  const urls = new Map();
  window.__blobUrl = id => urls.get(id) || ('_blob/' + id);
  // Photos are stored as bytes, not Blobs: Safari in Private Browsing cannot put Blobs in IndexedDB.
  const asBlob = v => v instanceof Blob ? v : new Blob([v.data], { type: v.type || 'application/octet-stream' });
  const ready = (async () => {
    try {
      const [keys, vals] = await tx('blobs', 'readonly', s => Promise.all([req(s.getAllKeys()), req(s.getAll())]));
      keys.forEach((k, i) => urls.set(k, URL.createObjectURL(asBlob(vals[i]))));
    } catch (e) { console.warn('Storage is not available here', e) }
  })();
  const rid = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
  const assets = {
    upload: async (blob, o) => { const id = rid(), b = new Blob([blob], { type: (o && o.type) || blob.type || 'application/octet-stream' }), data = await b.arrayBuffer(); await tx('blobs', 'readwrite', s => req(s.put({ type: b.type, data }, id))); const url = URL.createObjectURL(b); urls.set(id, url); return { id, url, sizeBytes: b.size, contentType: b.type } },
    list: async () => [...urls.keys()].map(id => ({ id })),
    delete: async r => { const id = r && r.id || r; await tx('blobs', 'readwrite', s => req(s.delete(id))); const u = urls.get(id); if (u) URL.revokeObjectURL(u); urls.delete(id) }
  };

  /* ---- downloads ---- */
  const downloads = {
    save: async ({ filename, data }) => {
      const b = data instanceof Blob ? data : new Blob([data], { type: 'text/plain;charset=utf-8' });
      const u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = filename || 'download'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    }
  };

  /* ---- reading on this device: free, offline once downloaded, nothing leaves the device ----
     A handwriting model (TrOCR) runs in a worker from reader/ on this site: it finds each line of writing on the page and
     reads it. The files (about 95 MB) are fetched the first time and then kept offline. */
  const READER = new URL('reader/', BASE).href, LOCAL = 'device';
  let hw = null, hwReady = null, hwSeq = 0;
  const hwWaits = {};
  const hwDown = () => ({ code: 'unavailable', message: 'The on-device reader could not start. Open the app once while online so it can download (about 95 MB), or use a browser from the last few years.' });
  function hwCall(msg, onPart) {
    const id = ++hwSeq;
    return new Promise((res, rej) => {
      hwWaits[id] = d => {
        if (d.error) { delete hwWaits[id]; if (d.error !== 'cancelled') console.warn('On-device reader:', d.error); rej(d.error === 'cancelled' ? { code: 'cancelled' } : hwDown()) }
        else if (d.done) { delete hwWaits[id]; res() }
        else onPart && onPart(d);
      };
      hw.postMessage(Object.assign({ id }, msg), msg.rgba ? [msg.rgba.buffer] : []);
    });
  }
  function hwReader() {
    return hwReady || (hwReady = new Promise((res, rej) => {
      try { hw = new Worker(READER + 'worker.js', { type: 'module' }) } catch (e) { rej(hwDown()); return }
      hw.onmessage = e => { const f = hwWaits[e.data.id]; f && f(e.data) };
      // a worker that fails to start (no module workers, files missing offline) ends every wait
      hw.onerror = e => { e.preventDefault && e.preventDefault(); Object.keys(hwWaits).forEach(k => hwWaits[k]({ error: 'start' })) };
      hwCall({ type: 'load' }).then(res, rej);
    }).catch(e => { hwReady = null; if (hw) hw.terminate(); hw = null; throw e }));
  }
  // A page's pixels, at most 2400 px on its longer side; the worker makes them grey and blanks out hands
  async function pagePixels(blob) {
    const bm = await createImageBitmap(blob), k = Math.min(1, 2400 / Math.max(bm.width, bm.height)), W = Math.max(1, Math.round(bm.width * k)), H = Math.max(1, Math.round(bm.height * k));
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.drawImage(bm, 0, 0, W, H);
    return { rgba: x.getImageData(0, 0, W, H).data, W, H };
  }
  async function sampleLocal(prompt, o) {
    const imgs = o.images || [];
    if (!imgs.length) throw { code: 'invalid_argument', message: 'The on-device reader only reads handwriting. Choose a reader with a key to tidy text.' };
    // The handwriting test asks for a profile of the writer: this reader cannot learn one, so it says so and the test still scores it
    if (/Write a short profile/.test(prompt)) return { text: '- Read on this device by a handwriting model that reads every writer the same way and cannot learn letter shapes.', truncated: false };
    await hwReader();
    // unsure words are marked {{like this}} when the app asks, so they can be checked
    const paged = imgs.length > 1 && /=== Page/.test(prompt), marks = o.marks || /\{\{best guess/.test(prompt), out = [];
    for (let n = 0; n < imgs.length; n++) {
      if (o.signal && o.signal.aborted) throw { code: 'cancelled' };
      const page = await pagePixels(imgs[n]), lines = [];
      let last = null;
      const show = () => { const t = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(); o.onText && o.onText({ text: out.concat(paged ? '=== Page ' + (n + 1) + ' ===\n' + t : t).join('\n\n') }); return t };
      const runId = hwSeq + 1, run = hwCall({ type: 'page', rgba: page.rgba, W: page.W, H: page.H }, d => {
        // the model was unsure of the whole line: a scribble, a drawing or a mark, not writing
        if (d.text == null || d.p < 0.3 || !/[\p{L}\p{N}]/u.test(d.text)) return;
        // a wide gap above a line starts a new paragraph
        if (last && d.box.y - (last.y + last.h) > last.h * 1.2) lines.push('');
        last = d.box; lines.push(marks ? d.words.map(w => w.p < 0.5 ? '{{' + w.text + '}}' : w.text).join(' ') : d.text); show();
      });
      const stop = () => hw && hw.postMessage({ type: 'cancel', of: runId });
      if (o.signal) o.signal.addEventListener('abort', stop, { once: true });
      try { await run } finally { if (o.signal) o.signal.removeEventListener('abort', stop) }
      const t = show();
      out.push(paged ? '=== Page ' + (n + 1) + ' ===\n' + t : t);
    }
    const text = out.join('\n\n').trim();
    return { text: text.replace(/=== Page \d+ ===\s*/g, '').trim() ? text : (/NO_TEXT/.test(prompt) ? 'NO_TEXT' : ''), truncated: false };
  }

  /* ---- reading with Claude, through the person's own API key (optional) ---- */
  const MODEL = 'claude-opus-5-5', EFFORT = { quick: 'low', default: 'medium', complex: 'high' };
  const b64 = blob => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(String(f.result).split(',')[1]); f.onerror = () => rej(f.error); f.readAsDataURL(blob) });
  async function toImage(blob) {
    let type = blob.type;
    if (!/^image\/(png|jpeg|gif|webp)$/.test(type)) { // re-encode anything else as JPEG
      const bm = await createImageBitmap(blob), c = document.createElement('canvas'); c.width = bm.width; c.height = bm.height; c.getContext('2d').drawImage(bm, 0, 0);
      blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .9)); type = 'image/jpeg';
    }
    return { type: 'image', source: { type: 'base64', media_type: type, data: await b64(blob) } };
  }
  const fail = r => r.json().catch(() => ({})).then(j => {
    const m = (j && j.error && (j.error.message || j.error)) || '';
    const code = r.status === 401 || r.status === 403 ? 'permission_denied' : r.status === 429 ? 'resource_exhausted' : r.status === 529 || r.status >= 500 ? 'unavailable' : 'invalid_argument';
    if (r.status === 401) notice('Your API key was not accepted. Check it in Reader settings.');
    throw { code, message: String(m || ('Error ' + r.status)) };
  });
  // Reads Server-Sent Events, calling each(data) for every JSON payload
  async function sse(r, each) {
    const rd = r.body.getReader(), dec = new TextDecoder();
    let buf = '';
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, i); buf = buf.slice(i + 2);
        const line = ev.split('\n').find(l => l.startsWith('data:')); if (!line) continue;
        const raw = line.slice(5).trim(); if (raw === '[DONE]') continue;
        let d; try { d = JSON.parse(raw) } catch (e) { continue }
        each(d);
      }
    }
  }
  // OpenCode Zen and Nous Research: OpenAI-style chat completions
  /* ---- Hermes and handwriting: read on this device, then Hermes fixes the text. Only text is sent, never the picture. ---- */
  const FIX = 'The handwriting below was read line by line by a handwriting reader on the device, which makes mistakes: ' +
    'misread or swapped letters, words run together, stray marks read as punctuation, and now and then a garbled line. ' +
    'Words it was unsure of are marked {{like this}}. Work out what the writer most likely wrote, using the other lines as context, ' +
    'and keep the lines, their order and any "=== Page N ===" headings. Do not add anything that is not in the writing. ' +
    'A line that is only noise can be left out.\n\nThen give the final text as these instructions ask:\n---\n';
  async function sampleFixed(id, key, prompt, o) {
    if (/Write a short profile/.test(prompt)) return sampleLocal(prompt, o);
    const read = await sampleLocal(prompt, Object.assign({}, o, { marks: true }));
    const raw = read.text.trim();
    if (!raw || raw === 'NO_TEXT') return { text: /NO_TEXT/.test(prompt) ? 'NO_TEXT' : '', truncated: false };
    return sampleChat(id, key, FIX + prompt + '\n---\n\nWhat the reader read:\n' + raw, Object.assign({}, o, { images: [] }));
  }
  async function sampleChat(id, key, prompt, o) {
    const P = PROVIDERS[id], model = modelFor(id);
    if (!model) throw { code: 'invalid_argument', message: 'Choose a model in Reader settings.' };
    if ((o.images || []).length && P.viaDevice) return sampleFixed(id, key, prompt, o);
    if ((o.images || []).length && !P.vision) throw { code: 'invalid_argument', message: P.short + ' cannot see images. Choose another reader in Reader settings.' };
    const content = [];
    for (const im of o.images || []) { const x = await toImage(im); content.push({ type: 'image_url', image_url: { url: 'data:' + x.source.media_type + ';base64,' + x.source.data } }) }
    content.push({ type: 'text', text: prompt });
    let r;
    try {
      r = await fetch(P.url, {
        method: 'POST', signal: o.signal,
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + key },
        body: JSON.stringify({ model, stream: true, max_tokens: 16000, messages: [{ role: 'user', content: content.length === 1 ? prompt : content }] })
      });
    } catch (e) { if (e && e.name === 'AbortError') throw { code: 'cancelled' }; throw { code: 'unavailable', message: 'Could not reach ' + P.name + '. It may not accept requests straight from a browser.' } }
    if (!r.ok) await fail(r);
    let text = '', stop = null;
    try {
      await sse(r, d => {
        if (d.error) throw { code: 'unavailable', message: d.error.message || String(d.error) };
        const c = d.choices && d.choices[0]; if (!c) return;
        const t = c.delta && c.delta.content; if (t) { text += t; o.onText && o.onText({ text }) }
        if (c.finish_reason) stop = c.finish_reason;
      });
    } catch (e) { if (e && e.name === 'AbortError') throw { code: 'cancelled' }; throw e }
    return { text, truncated: stop === 'length' };
  }
  async function sample(prompt, o = {}) {
    const id = provider();
    if (id === LOCAL) return sampleLocal(prompt, o);
    const key = localStorage.getItem(KEY);
    if (!key) throw { code: 'unavailable', message: 'No API key' };
    if (id !== 'anthropic') return sampleChat(id, key, prompt, o);
    const content = [];
    for (const im of o.images || []) content.push(await toImage(im));
    content.push({ type: 'text', text: prompt });
    const body = {
      model: MODEL, max_tokens: 64000, stream: true,
      output_config: { effort: EFFORT[o.modelTier] || 'medium' },
      fallbacks: 'default',
      messages: [{ role: 'user', content }]
    };
    let r;
    try {
      r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: o.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-beta': 'server-side-fallback-2026-07-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify(body)
      });
    } catch (e) { if (e && e.name === 'AbortError') throw { code: 'cancelled' }; throw { code: 'unavailable', message: 'Could not reach Claude' } }
    if (!r.ok) await fail(r);
    let text = '', stop = null;
    try {
      await sse(r, d => {
        if (d.type === 'content_block_delta' && d.delta && d.delta.type === 'text_delta') { text += d.delta.text; o.onText && o.onText({ text }) }
        else if (d.type === 'message_delta' && d.delta) stop = d.delta.stop_reason || stop;
        else if (d.type === 'error') throw { code: 'unavailable', message: d.error && d.error.message };
      });
    } catch (e) { if (e && e.name === 'AbortError') throw { code: 'cancelled' }; throw e }
    if (stop === 'refusal') throw { code: 'invalid_argument', message: 'Claude declined to read this.' };
    return { text, truncated: stop === 'max_tokens' };
  }
  // A reader that cannot see images turns off typing up handwriting; typed notes can still be tidied
  sample.limits = async () => ({ images: PROVIDERS[provider()].vision ? { maxCount: 20 } : null });
  sample.imagesOnly = provider() === LOCAL;
  sample.json = async (p, o) => { const r = await sample(p, o); return JSON.parse((r.text.match(/\{[\s\S]*\}/) || ['{}'])[0]) };

  window.claude = {
    standalone: true,
    onDevice: () => provider() === LOCAL,
    use: async n => {
      if (n === 'db') { await ready; return db }
      if (n === 'user') return user;
      if (n === 'assets') { await ready; return assets }
      if (n === 'downloads') return downloads;
      if (n === 'sample') return provider() === LOCAL || localStorage.getItem(KEY) ? sample : null;
      return null;
    }
  };

  /* ---- Reader settings: a small button and panel ---- */
  function notice(t) { const n = document.getElementById('sa-note'); if (n) { n.textContent = t; n.hidden = false } }
  function ui() {
    if (window.top !== window) return; // inside SparkInk Agenda: the outer page has the button
    const css = document.createElement('style');
    css.textContent = `#sa-btn{position:fixed;right:14px;bottom:14px;z-index:9999;min-height:44px;padding:0 14px;border:2px solid #14213D;border-radius:999px;background:#FFD23F;color:#14213D;font:700 14px system-ui,sans-serif;cursor:pointer;box-shadow:3px 3px 0 #111}
#sa-dlg{max-width:520px;width:calc(100% - 32px);border:0;border-radius:22px;padding:22px;font:15px/1.5 system-ui,sans-serif;color:#14213D;background:#FFFBF0}
#sa-dlg::backdrop{background:rgba(11,16,32,.55)}#sa-dlg h2{margin:0 0 8px;font-size:20px}#sa-dlg p{margin:0 0 10px}
#sa-dlg .f{display:grid;gap:4px;font-weight:700;font-size:13px;margin:10px 0 0}#sa-dlg .h{font-size:13px;color:#56607A;margin:6px 0 0}
#sa-dlg select{width:100%;min-height:44px;padding:6px 10px;border:2px solid #14213D;border-radius:12px;font:15px system-ui,sans-serif;background:#fff;color:#14213D}
#sa-dlg input{width:100%;min-height:44px;padding:6px 12px;border:2px solid #14213D;border-radius:12px;font:15px ui-monospace,monospace;box-sizing:border-box}
#sa-dlg .r{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#sa-dlg button{min-height:44px;padding:0 18px;border:2px solid #14213D;border-radius:999px;background:#fff;color:#14213D;font:700 15px system-ui,sans-serif;cursor:pointer}
#sa-dlg button.p{background:#FFD23F;border-color:#FFD23F}#sa-note{color:#C2255C;font-weight:600}@media print{#sa-btn{display:none}}`;
    document.head.appendChild(css);
    const cur = provider();
    const b = document.createElement('button'); b.id = 'sa-btn'; b.type = 'button'; b.textContent = 'Reader: ' + PROVIDERS[cur].short;
    const d = document.createElement('dialog'); d.id = 'sa-dlg';
    d.innerHTML = `<h2>Reading handwriting</h2>
<p>Everything else works on its own, on this device: notebooks, notes, agendas, imports and downloads. Nothing is sent anywhere.</p>
<p><b>Free, on this device (the default):</b> a handwriting model that reads pages here, line by line. It works offline after a one-time download and sends nothing anywhere. It reads clear writing well; messy or crowded pages come out rougher. On iPad you can also write with Apple Pencil straight into any text box (Scribble).</p>
<p><b>Better reading of messy writing, photos and PDFs:</b> add your own API key from one of the services. Pages you convert are sent to that service with your key and billed to your account there. The key is kept only in this browser.</p>
<label class="f">Reader<select id="sa-prov">${Object.keys(PROVIDERS).map(id => `<option value="${id}"${id === cur ? ' selected' : ''}>${PROVIDERS[id].name}</option>`).join('')}</select></label>
<p class="h" id="sa-pinfo"></p>
<label class="f" id="sa-krow">API key<input id="sa-key" type="password" autocomplete="off" aria-label="API key"></label>
<label class="f" id="sa-mrow">Model<input id="sa-model" type="text" autocomplete="off" spellcheck="false" aria-label="Model"></label>
<p id="sa-note" hidden></p>
<div class="r"><button class="p" type="button" id="sa-save">Save</button><button type="button" id="sa-del"${localStorage.getItem(KEY) ? '' : ' hidden'}>Remove key</button><button type="button" id="sa-close">Close</button></div>`;
    // A page can keep its own button for this (data-no-reader); the panel is still available.
    if (document.documentElement.hasAttribute('data-no-reader')) document.body.append(d); else document.body.append(b, d);
    const k = d.querySelector('#sa-key'), sel = d.querySelector('#sa-prov'), m = d.querySelector('#sa-model'), mrow = d.querySelector('#sa-mrow'), krow = d.querySelector('#sa-krow'), info = d.querySelector('#sa-pinfo');
    k.value = localStorage.getItem(KEY) ? '••••••••••••' : '';
    const show = () => {
      const P = PROVIDERS[sel.value]; k.placeholder = P.keyHint || ''; mrow.hidden = sel.value === 'anthropic' || !!P.local; krow.hidden = !!P.local;
      if (P.local) { info.textContent = 'Free and private: pages are read on this device and never sent. The first use downloads the reader (about 95 MB, best on Wi-Fi); after that it works offline. Reads clear handwriting line by line; check names and crowded parts.'; return }
      m.value = sel.value === cur ? modelFor(sel.value) : (P.model || ''); m.placeholder = sel.value === 'nous' ? 'Hermes-4-70B' : 'Model ID';
      info.textContent = (P.viaDevice ? 'Handwriting is read on this device first (a one-time download of about 95 MB), then Hermes fixes misread words and tidies the text. Only the text goes to Nous Research, never the picture. Hermes also tidies typed notes into an agenda.' : 'Reads handwriting, photos and PDFs.') + ' Get a key at ' + P.where + '.' +
        (sel.value === 'anthropic' ? '' : ' ' + (P.modelHint || ''));
      if (sel.value !== cur && /^•+$/.test(k.value)) k.value = '';
    };
    sel.onchange = show; show();
    b.onclick = () => d.showModal ? d.showModal() : d.setAttribute('open', '');
    d.querySelector('#sa-close').onclick = () => d.close();
    d.querySelector('#sa-save').onclick = async () => {
      const id = sel.value, v = k.value.trim(), keep = /^•+$/.test(v) && id === cur;
      if (PROVIDERS[id].local) {
        const btn = d.querySelector('#sa-save'); btn.disabled = true; notice('Downloading the on-device reader (about 95 MB)…');
        try { await hwReader() } catch (e) { btn.disabled = false; notice(e.message); return }
        localStorage.removeItem(KEY); localStorage.removeItem(MKEY); localStorage.setItem(PKEY, id); location.reload(); return;
      }
      if (!v || (/^•+$/.test(v) && !keep)) { notice('Paste your ' + PROVIDERS[id].name + ' API key.'); return }
      if (id === 'anthropic' && !keep && !/^sk-ant-/.test(v)) { notice('That does not look like an Anthropic API key (it starts with sk-ant-).'); return }
      if (id !== 'anthropic' && !m.value.trim()) { notice('Enter a model ID.'); return }
      if (!keep) localStorage.setItem(KEY, v);
      localStorage.setItem(PKEY, id);
      if (id === 'anthropic') localStorage.removeItem(MKEY); else localStorage.setItem(MKEY, m.value.trim());
      location.reload();
    };
    d.querySelector('#sa-del').onclick = () => { localStorage.removeItem(KEY); localStorage.removeItem(MKEY); localStorage.removeItem(PKEY); location.reload() };
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui); else ui();

  /* ---- offline ---- */
  if ('serviceWorker' in navigator && window.top === window) {
    const me = document.currentScript && document.currentScript.src;
    if (me) navigator.serviceWorker.register(new URL('sw.js', me).href, { scope: new URL('./', me).href }).catch(() => { });
  }
})();
