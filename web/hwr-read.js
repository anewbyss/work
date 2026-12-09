/* Reads one line of handwriting with the model, keeping how sure it was of each word.
   ocr is the image-to-text pipeline (processor, model, tokenizer); image is a RawImage of one line.
   Returns { text, words: [{ text, p }], p }: p is the model's probability for a word (its least sure piece)
   and, for the line, the geometric mean over its pieces. */
export async function readLine(ocr, image, maxTokens = 48) {
  const { pixel_values } = await ocr.processor(image);
  const steps = [];
  // runs after the model's own logits processors, on the scores the next piece is picked from (greedy: the top one)
  const track = (ids, logits) => {
    const d = logits.data, V = logits.dims[logits.dims.length - 1];
    let top = 0, mx = -Infinity;
    for (let i = 0; i < V; i++) if (d[i] > mx) { mx = d[i]; top = i }
    let sum = 0; for (let i = 0; i < V; i++) sum += Math.exp(d[i] - mx);
    steps.push({ id: top, p: 1 / sum });
    return logits;
  };
  await ocr.model.generate({ inputs: pixel_values, max_new_tokens: maxTokens, logits_processor: [track] });
  const special = new Set(ocr.tokenizer.all_special_ids || []), words = [], ids = [];
  let logp = 0, n = 0, prev = '';
  for (const s of steps) {
    logp += Math.log(Math.max(s.p, 1e-9)); n++;
    if (special.has(s.id)) continue;
    // decode the line so far and take what this piece added, so the spaces between words survive
    ids.push(s.id);
    const so = ocr.tokenizer.decode(ids, { skip_special_tokens: true }), piece = so.slice(prev.length); prev = so;
    if (!piece) continue;
    const last = words[words.length - 1];
    if (!last || /^\s/.test(piece)) words.push({ text: piece.trim(), p: s.p });
    else { last.text += piece; last.p = Math.min(last.p, s.p) }
  }
  const ws = words.filter((w) => w.text);
  return { text: ws.map((w) => w.text).join(' '), words: ws, p: n ? Math.exp(logp / n) : 0 };
}
