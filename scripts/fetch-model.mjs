// Downloads the handwriting model for the on-device reader into vendor/ (once; kept between builds and cached in CI).
// TrOCR small, trained on handwriting (Microsoft, MIT licence), converted to ONNX and quantised by Xenova.
// Pinned to one revision and checked byte for byte, so a build always ships the same model.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const MODEL = 'Xenova/trocr-small-handwritten';
export const REVISION = '02bea33ca09a70e2e2d91140a7e6e1a729606a5b';
export const MODEL_DIR = path.join(ROOT, 'vendor', 'models', MODEL);
export const MODEL_FILES = {
  'config.json': 'ab388d889bdead2a554fc77ae4899caabdb279318e660b457afd29394e8ee43d',
  'generation_config.json': 'cce308da91e0d656e07404c70d4b9c9f5839d426f679eff6fda6dcc0e727e3b6',
  'preprocessor_config.json': '70da3434c33eedb3b56caf4067851741dfeed02f67576dcc3c6407c2533bfaf0',
  'tokenizer.json': '68bcb5468c854362a615f3d2ff6a5e4091a85f4c8198993ed9a30afe0b143737',
  'tokenizer_config.json': 'ce50304582ca15b925982e96dfe56548ddbaba89b584e73176d6bb3a5a0b4713',
  'special_tokens_map.json': 'd5469a60db23249c7f8945013d78df30b44b6bf686c6bb4740f4223f77b1b535',
  'onnx/encoder_model_quantized.onnx': '2f29edbd925f8a49c9c7d1349895f960cf09d2efdc76fe23f957048d476e0d03',
  'onnx/decoder_model_merged_quantized.onnx': '51076aa396ab5939c4668db9de901ad51765094b4c05c4c8c1f8ae2012ba1e08',
};
const sha = (b) => createHash('sha256').update(b).digest('hex');

export async function fetchModel(log = console.log) {
  for (const [f, want] of Object.entries(MODEL_FILES)) {
    const p = path.join(MODEL_DIR, f);
    if (existsSync(p) && sha(readFileSync(p)) === want) continue;
    const url = `https://huggingface.co/${MODEL}/resolve/${REVISION}/${f}`;
    let buf, err;
    for (let i = 0; i < 4 && !buf; i++) {
      try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); buf = Buffer.from(await r.arrayBuffer()) }
      catch (e) { err = e; await new Promise((res) => setTimeout(res, 2000 * 2 ** i)) }
    }
    if (!buf) throw new Error(`Could not download ${url}: ${err && err.message}`);
    if (sha(buf) !== want) throw new Error(`${f}: downloaded file does not match the pinned model`);
    mkdirSync(path.dirname(p), { recursive: true });
    writeFileSync(p, buf);
    log(`Downloaded ${f} (${(buf.length / 1e6).toFixed(1)} MB)`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) await fetchModel();
