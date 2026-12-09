import { expect } from '@playwright/test';

// Network that tests must not depend on: fonts load as empty, the Claude API is answered by a stand-in.
export async function quietNetwork(page, reply = 'Typed text') {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, body: '' }));
  const calls = [];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, x-api-key, anthropic-version, anthropic-beta, anthropic-dangerous-direct-browser-access' };
  await page.route('https://api.anthropic.com/**', async (r) => {
    const q = r.request();
    // Safari and Firefox ask first (CORS preflight); the real API answers this, so the stand-in must too
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    calls.push({ headers: q.headers(), body: JSON.parse(q.postData() || '{}') });
    const ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
    const text = typeof reply === 'function' ? reply(calls.at(-1)) : reply;
    await r.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream', ...cors },
      body: ev({ type: 'message_start', message: { id: 'm', type: 'message' } }) +
        ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }) +
        ev({ type: 'message_delta', delta: { stop_reason: 'end_turn' } }) + ev({ type: 'message_stop' }),
    });
  });
  return calls;
}

// Stands in for an OpenAI-style chat completions API (OpenCode Zen, Nous Research), recording each request.
export async function chatStandIn(page, host, reply = 'Typed text') {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type, authorization' };
  const calls = [];
  await page.route(`https://${host}/**`, async (r) => {
    const q = r.request();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    calls.push({ url: q.url(), headers: q.headers(), body: JSON.parse(q.postData() || '{}') });
    const chunk = (o) => `data: ${JSON.stringify(o)}\n\n`;
    await r.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', ...cors },
      body: chunk({ choices: [{ index: 0, delta: { content: reply } }] }) + chunk({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }) + 'data: [DONE]\n\n' });
  });
  return calls;
}

// Collects page errors; call .assert() at the end of a test.
export function watchErrors(page) {
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  if (process.env.CI) page.on('console', (m) => console.log(`[${m.type()}] ${m.text()}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts|favicon|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  return { errs, assert: () => expect(errs, errs.join('\n')).toEqual([]) };
}

export async function scribble(page, canvas, lines = [200, 260]) {
  const bx = await page.locator(canvas).boundingBox();
  for (const y of lines) {
    await page.mouse.move(bx.x + 150, bx.y + y);
    await page.mouse.down();
    for (let i = 0; i < 20; i++) await page.mouse.move(bx.x + 150 + i * 14, bx.y + y + Math.sin(i) * 10);
    await page.mouse.up();
  }
}

export const jpeg = async (page, label = 'Photo page') => Buffer.from((await page.evaluate((t) => {
  const c = document.createElement('canvas'); c.width = 800; c.height = 600;
  const g = c.getContext('2d'); g.fillStyle = '#eadfcf'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#222'; g.font = '60px serif'; g.fillText(t, 80, 200);
  return c.toDataURL('image/jpeg', 0.9);
}, label)).split(',')[1], 'base64');
