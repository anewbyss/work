/* The on-device handwriting reader, run in a worker so the page stays responsive.
   Finds the lines of writing on a page (layout.js), then reads each line with TrOCR (a neural network trained on
   handwriting) through Transformers.js and ONNX Runtime (WebAssembly). Every file is served from this site:
   nothing is fetched from elsewhere and nothing leaves the device. */
import { pipeline, env, RawImage } from './transformers.min.js';
import './layout.js';
import { readLine } from './read.js';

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

self.onmessage = async ({ data: m }) => {
  const say = (x) => self.postMessage(Object.assign({ id: m.id }, x));
  if (m.type === 'cancel') { cancelled.add(m.of); return }
  try {
    const ocr = await load();
    if (m.type === 'load') return say({ done: true });
    const L = self.sparkinkLayout, { W, H } = m, { g } = L.pageGrey(m.rgba, W, H), { s, w, h, k } = L.shrink(g, W, H);
    const letters = {}, lines = L.findLines(s, w, h, { letters });
    say({ lines: lines.length });
    for (let i = 0; i < lines.length; i++) {
      if (cancelled.has(m.id)) { cancelled.delete(m.id); return say({ error: 'cancelled' }) }
      const c = L.linePixels(g, W, H, lines[i], k, letters), b = lines[i];
      // about three pieces per letter-width at most: stops the model running on over a scribble
      const r = await readLine(ocr, new RawImage(c.px, c.w, c.h, 3), Math.max(8, Math.min(48, Math.round(b.w / Math.max(8, b.h) * 4) + 6)));
      say({ line: i, box: b, text: r.text, words: r.words, p: r.p });
    }
    say({ done: true });
  } catch (e) { say({ error: String((e && e.message) || e) }) }
};
