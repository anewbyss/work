// Work Tracker backend: Cloudflare Worker + D1.
// - Password login (single user), signed session cookie
// - State sync (the client state is stored as one JSON document)
// - Web push reminders sent by a cron trigger, so they arrive when the app is closed
// - Forwarded-email intake. Only sender, subject and timestamps are kept, never the body.

const enc = new TextEncoder();
const DAY = 86400000;
const SESSION_DAYS = 30;
const DAILY_IDS = ['inbox', 'overdue', 'cal'];

// ---------- small helpers ----------
const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

const b64u = (buf) => {
  let s = '';
  new Uint8Array(buf).forEach((c) => (s += String.fromCharCode(c)));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromB64u = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}
// Constant-time string comparison via fixed-length digests
async function safeEqual(a, b) {
  const [x, y] = await Promise.all([hmac('cmp', String(a)), hmac('cmp', String(b))]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return d === 0 && x.length === y.length;
}

function getCookie(req, name) {
  const m = (req.headers.get('cookie') || '').match(new RegExp('(?:^|; )' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
}

async function makeSession(env) {
  const exp = Date.now() + SESSION_DAYS * DAY;
  return exp + '.' + (await hmac(env.SESSION_SECRET, 'sess:' + exp));
}
async function validSession(req, env) {
  if (!env.SESSION_SECRET) return false;
  const tok = getCookie(req, 'tk');
  const [exp, sig] = tok.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmac(env.SESSION_SECRET, 'sess:' + exp));
}

function localParts(tz, ms) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', weekday: 'short', hour: '2-digit', minute: '2-digit',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
  const dow = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${p.hour}:${p.minute}`, dow, mins: Number(p.hour) * 60 + Number(p.minute) };
}
// Whole weekdays elapsed after the receipt date, up to and including today
function businessDaysSince(tz, receivedMs, nowMs) {
  const start = localParts(tz, receivedMs).date;
  const end = localParts(tz, nowMs).date;
  let n = 0;
  let d = new Date(start + 'T12:00:00Z');
  const last = new Date(end + 'T12:00:00Z');
  while (d < last) {
    d = new Date(d.getTime() + DAY);
    const w = d.getUTCDay();
    if (w !== 0 && w !== 6) n++;
  }
  return n;
}

// ---------- web push (VAPID, no payload) ----------
let vapidKeyCache = null;
async function vapidJwt(env, audience) {
  if (!vapidKeyCache) {
    vapidKeyCache = await crypto.subtle.importKey('jwk', JSON.parse(env.VAPID_PRIVATE_JWK), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  }
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapidKeyCache, enc.encode(head + '.' + body));
  return head + '.' + body + '.' + b64u(sig);
}
async function pushOne(env, sub) {
  const endpoint = JSON.parse(sub.json).endpoint;
  const jwt = await vapidJwt(env, new URL(endpoint).origin);
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `vapid t=${jwt}, k=${env.VAPID_PUBLIC}`, TTL: '3600', Urgency: 'normal' },
  });
  if (res.status === 404 || res.status === 410) {
    await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(sub.endpoint).run();
  }
  return res.status;
}
async function notify(env, title, body, tab = 'today') {
  await env.DB.prepare('INSERT INTO outbox (title, body, tab, created_at) VALUES (?,?,?,?)').bind(title, body, tab, Date.now()).run();
  if (!env.VAPID_PRIVATE_JWK || !env.VAPID_PUBLIC) return 0;
  const { results } = await env.DB.prepare('SELECT endpoint, json FROM subscriptions').all();
  const codes = await Promise.all((results || []).map((s) => pushOne(env, s).catch(() => 0)));
  return codes.filter((c) => c >= 200 && c < 300).length;
}

// ---------- scheduled reminders ----------
async function once(env, key) {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO sent (key, sent_at) VALUES (?, ?)').bind(key, Date.now()).run();
  return (r.meta?.changes || 0) > 0;
}
async function runSchedule(env) {
  const row = await env.DB.prepare('SELECT json FROM state WHERE id = 1').first();
  const state = row ? JSON.parse(row.json) : null;
  const tz = state?.settings?.tz || env.TIMEZONE || 'America/Los_Angeles';
  const now = Date.now();
  const t = localParts(tz, now);
  const weekday = t.dow >= 1 && t.dow <= 5;

  // 1. The user's own reminders, matched to the exact minute
  for (const r of state?.reminders || []) {
    if (!r.on || !Array.isArray(r.days) || !r.days.includes(t.dow) || r.time !== t.hm) continue;
    if (await once(env, `${t.date}|${r.id}`)) await notify(env, 'Reminder', r.label, 'today');
  }

  if (!state || !weekday) return maintenance(env, t);

  // 2. Late-afternoon nudge if today's daily items were never recorded
  if (t.hm === '15:30') {
    const rec = state.counts?.['d:' + t.date] || {};
    const left = DAILY_IDS.filter((id) => rec[id] === undefined).length;
    if (left > 0 && (await once(env, `${t.date}|nudge-daily`))) {
      await notify(env, 'Record today', `${left} daily checklist item${left === 1 ? '' : 's'} not recorded yet.`, 'check');
    }
  }

  // 3. Overdue tasks and unanswered emails, morning and mid-afternoon
  if (t.hm === '09:00' || t.hm === '15:00') {
    const overdueTasks = (state.tasks || []).filter((x) => !x.done && x.due && x.due < t.date).length;
    if (t.hm === '09:00' && overdueTasks > 0 && (await once(env, `${t.date}|nudge-tasks`))) {
      await notify(env, 'Overdue tasks', `${overdueTasks} task${overdueTasks === 1 ? ' is' : 's are'} past due.`, 'tasks');
    }
    const { results } = await env.DB.prepare('SELECT received_at FROM emails WHERE replied_at IS NULL').all();
    const late = (results || []).filter((e) => businessDaysSince(tz, e.received_at, now) > 2).length;
    if (late > 0 && (await once(env, `${t.date}|${t.hm}|nudge-mail`))) {
      await notify(env, 'Emails waiting', `${late} forwarded email${late === 1 ? ' has' : 's have'} waited more than 2 business days.`, 'mail');
    }
  }
  return maintenance(env, t);
}
async function maintenance(env, t) {
  if (t.hm !== '03:00') return;
  const cutoff = Date.now() - 14 * DAY;
  await env.DB.prepare('DELETE FROM sent WHERE sent_at < ?').bind(cutoff).run();
  await env.DB.prepare('DELETE FROM outbox WHERE created_at < ?').bind(cutoff).run();
}

// ---------- email intake (metadata only) ----------
function parseAddress(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim(), addr: m[2].trim().toLowerCase() };
  return { name: '', addr: s.toLowerCase() };
}
const slug = (s, max) => (/^[a-z_]*$/.test(String(s || '')) ? String(s || '').slice(0, max) : '');
const isoDay = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) ? String(s) : '');
async function storeEmail(env, { from, name, subject, date, messageId, category, item, due }) {
  const a = parseAddress(from);
  const received = date && !isNaN(Date.parse(date)) ? Date.parse(date) : Date.now();
  const id = messageId ? String(messageId).slice(0, 300) : null;
  const res = await env.DB.prepare(
    'INSERT OR IGNORE INTO emails (message_id, from_addr, from_name, subject, received_at, category, item, due, created_at) VALUES (?,?,?,?,?,?,?,?,?)'
  ).bind(id, (a.addr || 'unknown').slice(0, 200), String(name || a.name || '').slice(0, 200), String(subject || '').slice(0, 300), received, slug(category, 20), slug(item, 20), isoDay(due), Date.now()).run();
  return (res.meta?.changes || 0) > 0;
}
// Providers name the fields differently; accept the common shapes. Body fields are ignored on purpose.
function normalizeInbound(p) {
  if (!p || typeof p !== 'object') return null;
  const hdr = (n) => (Array.isArray(p.Headers) ? (p.Headers.find((h) => h.Name?.toLowerCase() === n) || {}).Value : undefined);
  const from = p.FromFull?.Email ? `${p.FromFull.Name || ''} <${p.FromFull.Email}>` : p.From || p.from || p.sender || p.envelope?.from;
  if (!from) return null;
  return {
    from,
    name: p.FromName || p.FromFull?.Name || '',
    subject: p.Subject || p.subject || '',
    date: p.Date || p.date || p.timestamp,
    messageId: p.MessageID || p.messageId || p['Message-Id'] || p['message-id'] || hdr('message-id'),
  };
}

// ---------- routes ----------
async function handleApi(req, env, url) {
  const path = url.pathname;
  const method = req.method;

  if (path === '/api/health') return json({ ok: true });

  if (path === '/api/login' && method === 'POST') {
    if (!env.APP_PASSWORD || !env.SESSION_SECRET) return json({ error: 'Server is not configured. Set APP_PASSWORD and SESSION_SECRET.' }, 500);
    const body = await req.json().catch(() => ({}));
    if (!(await safeEqual(body.password || '', env.APP_PASSWORD))) {
      await new Promise((r) => setTimeout(r, 600));
      return json({ error: 'Wrong password.' }, 401);
    }
    const secure = url.protocol === 'https:' ? '; Secure' : '';
    return json({ ok: true }, 200, { 'set-cookie': `tk=${await makeSession(env)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}${secure}` });
  }
  if (path === '/api/logout' && method === 'POST') {
    return json({ ok: true }, 200, { 'set-cookie': 'tk=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' });
  }

  // Inbound email webhook: its own token, no browser session
  if (path === '/api/inbound' && method === 'POST') {
    const tok = req.headers.get('x-inbound-token') || url.searchParams.get('token') || '';
    if (!env.INBOUND_TOKEN || !(await safeEqual(tok, env.INBOUND_TOKEN))) return json({ error: 'Unauthorized' }, 401);
    const msg = normalizeInbound(await req.json().catch(() => null));
    if (!msg) return json({ error: 'Could not read sender' }, 400);
    return json({ stored: await storeEmail(env, msg) });
  }

  if (!(await validSession(req, env))) return json({ error: 'Not signed in' }, 401);

  if (path === '/api/session') return json({ ok: true, tz: env.TIMEZONE });

  if (path === '/api/state') {
    if (method === 'GET') {
      const row = await env.DB.prepare('SELECT json, updated_at FROM state WHERE id = 1').first();
      return json(row ? { state: JSON.parse(row.json), updatedAt: row.updated_at } : { state: null, updatedAt: 0 });
    }
    if (method === 'PUT') {
      const text = await req.text();
      if (text.length > 900000) return json({ error: 'State too large' }, 413);
      const { state, base } = JSON.parse(text);
      if (!state || typeof state !== 'object') return json({ error: 'Bad state' }, 400);
      const cur = await env.DB.prepare('SELECT json, updated_at FROM state WHERE id = 1').first();
      if (cur && Number(base) < cur.updated_at) return json({ conflict: true, state: JSON.parse(cur.json), updatedAt: cur.updated_at }, 409);
      const at = Date.now();
      await env.DB.prepare('INSERT INTO state (id, json, updated_at) VALUES (1, ?, ?) ON CONFLICT(id) DO UPDATE SET json = excluded.json, updated_at = excluded.updated_at')
        .bind(JSON.stringify(state), at).run();
      return json({ ok: true, updatedAt: at });
    }
  }

  if (path === '/api/push/key') return json({ key: env.VAPID_PUBLIC || '' });
  if (path === '/api/push/subscribe' && method === 'POST') {
    const { subscription } = await req.json().catch(() => ({}));
    if (!subscription?.endpoint) return json({ error: 'Bad subscription' }, 400);
    await env.DB.prepare('INSERT INTO subscriptions (endpoint, json, created_at) VALUES (?,?,?) ON CONFLICT(endpoint) DO UPDATE SET json = excluded.json')
      .bind(subscription.endpoint, JSON.stringify(subscription), Date.now()).run();
    return json({ ok: true });
  }
  if (path === '/api/push/unsubscribe' && method === 'POST') {
    const { endpoint } = await req.json().catch(() => ({}));
    if (endpoint) await env.DB.prepare('DELETE FROM subscriptions WHERE endpoint = ?').bind(endpoint).run();
    return json({ ok: true });
  }
  if (path === '/api/push/test' && method === 'POST') {
    const sent = await notify(env, 'Test notification', 'Push is working on this device.', 'rem');
    return json({ sent });
  }
  if (path === '/api/outbox/recent') {
    const row = await env.DB.prepare('SELECT title, body, tab FROM outbox WHERE created_at > ? ORDER BY id DESC LIMIT 1').bind(Date.now() - 3 * 60000).first();
    return json(row || {});
  }

  if (path === '/api/emails') {
    if (method === 'GET') {
      const { results } = await env.DB.prepare('SELECT id, from_addr, from_name, subject, received_at, replied_at, note, category, item, due FROM emails ORDER BY (replied_at IS NULL) DESC, received_at DESC LIMIT 300').all();
      return json({ emails: results || [] });
    }
    if (method === 'POST') {
      const b = await req.json().catch(() => ({}));
      if (!b.from) return json({ error: 'Sender required' }, 400);
      const stored = await storeEmail(env, { from: b.from, name: b.name, subject: b.subject, date: b.date, messageId: b.messageId, category: b.category, item: b.item, due: b.due });
      return json({ ok: true, stored });
    }
  }
  const m = path.match(/^\/api\/emails\/(\d+)(?:\/(replied|reopen))?$/);
  if (m) {
    const id = Number(m[1]);
    if (m[2] === 'replied' && method === 'POST') {
      await env.DB.prepare('UPDATE emails SET replied_at = ? WHERE id = ?').bind(Date.now(), id).run();
      return json({ ok: true });
    }
    if (m[2] === 'reopen' && method === 'POST') {
      await env.DB.prepare('UPDATE emails SET replied_at = NULL WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    if (!m[2] && method === 'PATCH') {
      const b = await req.json().catch(() => ({}));
      const sets = [], vals = [];
      if ('note' in b) { sets.push('note = ?'); vals.push(String(b.note || '').slice(0, 500)); }
      if ('category' in b) { sets.push('category = ?'); vals.push(slug(b.category, 20)); }
      if ('item' in b) { sets.push('item = ?'); vals.push(slug(b.item, 20)); }
      if ('due' in b) { sets.push('due = ?'); vals.push(isoDay(b.due)); }
      if (sets.length) await env.DB.prepare(`UPDATE emails SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, id).run();
      return json({ ok: true });
    }
    if (!m[2] && method === 'DELETE') {
      await env.DB.prepare('DELETE FROM emails WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
  }
  return json({ error: 'Not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(req, env, url);
      } catch (e) {
        return json({ error: 'Server error' }, 500);
      }
    }
    return env.ASSETS.fetch(req);
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runSchedule(env).catch(() => {}));
  },
  // Used if the account has a domain on Cloudflare Email Routing: route an address to this Worker.
  async email(message, env) {
    const allowed = (env.ALLOWED_FORWARDERS || '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
    if (allowed.length && !allowed.includes(String(message.from).toLowerCase())) return;
    // Forwarded messages usually keep the original sender in headers.
    const hdr = (n) => message.headers.get(n) || '';
    await storeEmail(env, {
      from: hdr('from') || message.from,
      subject: hdr('subject'),
      date: hdr('date'),
      messageId: hdr('message-id'),
    });
  },
};
