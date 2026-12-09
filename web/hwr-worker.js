/* The on-device handwriting reader, run in a worker so the page stays responsive.
   Finds the lines of writing on a page (layout.js), then reads each line with TrOCR (a neural network trained on
   handwriting) through Transformers.js and ONNX Runtime (WebAssembly). Every file is served from this site:
   nothing is fetched from elsewhere and nothing leaves the device. */
import { pipeline, env, RawImage } from './transformers.min.js';
import './layout.js';

const HERE = new URL('./', import.meta.url).href;
env.allowRemoteModels = false;
env.allowLocalModels = true;
// a path on this site, not a full URL: Transformers.js 4.3 skips the tokenizer and image settings for full URLs
env.localModelPath = new URL('models/', HERE).pathname;
env.useBrowserCache = false; // the app's service worker keeps these files offline
env.backends.onnx.wasm.wasmPaths = HERE;
env.backends.onnx.wasm.numThreads = 1; // threads need cross-origin isolation, which static hosting cannot set

let reader = null;
const load = () => reader || (reader = pipeline('image-to-text', 'Xenova/trocr-small-handwritten', {
  device: 'wasm', dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' }
}).catch((e) => { reader = null; throw e }));
const cancelled = new Set();

// Page shrunk to about 1400 px wide (box average) for finding lines; the lines are read from the full-size page
function shrink(g, W, H) {
  const k = W > 1400 ? W / 1400 : 1;
  if (k === 1) return { s: g, w: W, h: H, k };
  const w = Math.round(W / k), h = Math.round(H / k), s = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * k), y1 = Math.max(y0 + 1, Math.min(H, Math.floor((y + 1) * k)));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * k), x1 = Math.max(x0 + 1, Math.min(W, Math.floor((x + 1) * k)));
      let t = 0; for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) t += g[yy * W + xx];
      s[y * w + x] = t / ((y1 - y0) * (x1 - x0));
    }
  }
  return { s, w, h, k };
}

// One line, cut from the full-size page: dark ink only (black on white), with a white margin as TrOCR expects
function crop(g, W, H, l, k) {
  const m = Math.round(l.h * 0.08), x0 = Math.max(0, Math.round((l.x - m) * k)), y0 = Math.max(0, Math.round((l.y - m) * k));
  const w = Math.min(W - x0, Math.round((l.w + m * 2) * k)), h = Math.min(H - y0, Math.round((l.h + m * 2) * k)), pad = Math.round(h * 0.12);
  const ww = w + pad * 2, hh = h + pad * 2, px = new Uint8ClampedArray(ww * hh * 3).fill(255);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (g[(y0 + y) * W + x0 + x] >= 120) continue;
    const o = ((y + pad) * ww + x + pad) * 3; px[o] = px[o + 1] = px[o + 2] = 0;
  }
  return new RawImage(px, ww, hh, 3);
}

self.onmessage = async ({ data: m }) => {
  const say = (x) => self.postMessage(Object.assign({ id: m.id }, x));
  if (m.type === 'cancel') { cancelled.add(m.of); return }
  try {
    const ocr = await load();
    if (m.type === 'load') return say({ done: true });
    const { g, W, H } = m, { s, w, h, k } = shrink(g, W, H);
    const lines = self.sparkinkLayout.findLines(s, w, h);
    say({ lines: lines.length });
    for (let i = 0; i < lines.length; i++) {
      if (cancelled.has(m.id)) { cancelled.delete(m.id); return say({ error: 'cancelled' }) }
      const r = await ocr(crop(g, W, H, lines[i], k), { max_new_tokens: 48 });
      say({ line: i, box: lines[i], text: ((r[0] && r[0].generated_text) || '').trim() });
    }
    say({ done: true });
  } catch (e) { say({ error: String((e && e.message) || e) }) }
};
