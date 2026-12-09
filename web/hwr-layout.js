/* Finds the lines of handwriting on a page, for the on-device reader.
   Input: a greyscale page (0 = black, 255 = white), already scaled so the page is about 1400 px wide.
   Output: boxes [{x, y, w, h}] in reading order, each one line of writing.
   Steps: keep only dark ink (faint ruled lines drop out); label connected pieces of ink; drop pieces that are
   lines, boxes and arrows rather than letters (long and thin, or large and mostly empty); join the letters
   that sit side by side at the same height into lines. Works in browsers and in Node (for tests). */
(function (root) {
  function findLines(g, W, H, opt) {
    opt = opt || {};
    // ink is dark, and darker than the paper around it, on surroundings that are mostly light (a local average over
    // ~60 px): dark toolbars and panels in a screenshot, their edges, shadows and faint ruled lines are not ink
    const ink = new Uint8Array(W * H), S = new Float64Array((W + 1) * (H + 1)), R = opt.radius || 30, gap = opt.contrast || 40, dark = opt.dark || 128, paper = opt.paper || 175;
    for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += g[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + row } }
    for (let y = 0; y < H; y++) {
      const y0 = Math.max(0, y - R), y1 = Math.min(H, y + R + 1);
      for (let x = 0; x < W; x++) {
        const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R + 1);
        const mean = (S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0]) / ((y1 - y0) * (x1 - x0));
        const v = g[y * W + x]; ink[y * W + x] = v < dark && v < mean - gap && mean > paper ? 1 : 0;
      }
    }

    // connected components (8-neighbour), iterative flood fill
    const stack = new Int32Array(W * H);
    let lab;
    function components() {
    lab = new Int32Array(W * H); const comps = [];
    let n = 0;
    for (let p = 0; p < ink.length; p++) {
      if (!ink[p] || lab[p]) continue;
      n++; let sp = 0, x0 = W, y0 = H, x1 = 0, y1 = 0, area = 0;
      stack[sp++] = p; lab[p] = n;
      while (sp) {
        const q = stack[--sp], x = q % W, y = (q / W) | 0; area++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
          const r = ny * W + nx; if (ink[r] && !lab[r]) { lab[r] = n; stack[sp++] = r }
        }
      }
      comps.push({ id: n, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
    }
    return comps.filter(c => c.area >= 6 && (c.w > 2 || c.h > 2)); // without specks
    }
    let parts = components();
    if (!parts.length) return [];
    // typical letter height: median height of the pieces
    const hs = parts.map(c => c.h).sort((a, b) => a - b), med = hs[(hs.length / 2) | 0] || 20;
    const xh = Math.max(8, med);
    // rub out long straight strokes (box sides, underlines, arrow shafts, ruled lines) where they run more than
    // three letters long, allowing a pixel of wobble; then find the pieces again
    const L = Math.round(xh * 2.2), rub = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      let run = 0;
      for (let x = 0; x <= W; x++) {
        const on = x < W && (ink[y * W + x] || (y > 0 && ink[(y - 1) * W + x]) || (y < H - 1 && ink[(y + 1) * W + x]));
        if (on) run++; else { if (run >= L) for (let k = x - run; k < x; k++) { rub[y * W + k] = 1 } run = 0 }
      }
    }
    for (let x = 0; x < W; x++) {
      let run = 0;
      for (let y = 0; y <= H; y++) {
        const on = y < H && (ink[y * W + x] || (x > 0 && ink[y * W + x - 1]) || (x < W - 1 && ink[y * W + x + 1]));
        if (on) run++; else { if (run >= L) for (let k = y - run; k < y; k++) rub[k * W + x] = 1; run = 0 }
      }
    }
    if (opt.debug) opt.debug.raw = ink.slice();
    // only the pixels of the stroke itself go (a letter crossing the stroke keeps its other pixels)
    let rubbed = 0;
    for (let i = 0; i < ink.length; i++) if (rub[i] && ink[i]) { ink[i] = 0; rubbed++ }
    if (rubbed) parts = components();
    // drop non-letters: very long thin strokes (ruled lines, box sides, arrow shafts) and big sparse shapes (boxes, connectors)
    const isRule = c => (c.w > xh * 6 && c.h < xh * 0.9) || (c.h > xh * 4 && c.w < xh * 0.6);
    const sparse = c => c.w * c.h > xh * xh * 20 && c.area / (c.w * c.h) < 0.04;
    const isFrame = c => c.w > xh * 5 && c.h > xh * 2.2 && c.area / (c.w * c.h) < 0.08;
    // solid shapes (toolbars, buttons in a screenshot) and anything as wide as the page
    const solid = c => c.area > xh * xh * 6 && c.area / (c.w * c.h) > 0.45;
    // what is left of a box side or a connector: a thin tall piece, or a big piece that is mostly empty
    const post = c => (c.h > xh * 2.6 && c.w < xh * 1.5) || (c.area / (c.w * c.h) < 0.07 && (c.h > xh * 2.2 || c.w > xh * 5));
    parts = parts.filter(c => !isRule(c) && !sparse(c) && !isFrame(c) && !solid(c) && !post(c) && c.w < W * 0.85);
    if (opt.debug) { opt.debug.xh = xh; opt.debug.ink = ink }
    // the letters only (what is left once lines, boxes and arrows are gone): reading uses this to leave them out
    // the letters only (what is left once lines, boxes and arrows are gone), each with its piece number: reading a
    // line keeps just the pieces that belong to it, so arrows, box sides and bits of the lines above and below go
    if (opt.letters) { const keep = new Uint8Array(Math.max(0, ...parts.map(c => c.id)) + 1); parts.forEach(c => { keep[c.id] = 1 }); const mk = opt.letters.mask = new Int32Array(W * H); for (let i = 0; i < mk.length; i++) if (lab[i] && keep[lab[i]]) mk[i] = lab[i]; opt.letters.w = W }
    if (!parts.length) return [];

    // join pieces into lines: same height band, close side by side
    const par = parts.map((_, i) => i), find = i => { while (par[i] !== i) i = par[i] = par[par[i]]; return i };
    const order = parts.map((_, i) => i).sort((a, b) => parts[a].x - parts[b].x);
    for (let a = 0; a < order.length; a++) {
      const A = parts[order[a]], ac = A.y + A.h / 2;
      for (let b = a + 1; b < order.length; b++) {
        const B = parts[order[b]];
        if (B.x - (A.x + A.w) > xh * 1.6) break; // sorted by x: everything after is further right
        const ov = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y), bc = B.y + B.h / 2;
        if (ov > Math.min(A.h, B.h) * 0.35 || Math.abs(ac - bc) < xh * 0.7) par[find(order[a])] = find(order[b]);
      }
    }
    const groups = new Map();
    parts.forEach((c, i) => { const r = find(i); const g2 = groups.get(r) || []; g2.push(c); groups.set(r, g2) });
    let lines = [...groups.values()].map(cs => {
      const x0 = Math.min(...cs.map(c => c.x)), y0 = Math.min(...cs.map(c => c.y));
      const x1 = Math.max(...cs.map(c => c.x + c.w)), y1 = Math.max(...cs.map(c => c.y + c.h));
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0, ink: cs.reduce((s, c) => s + c.area, 0), n: cs.length };
    }).filter(l => l.ink > xh * 3 && l.w > xh * 0.6)
      // a lone thin stroke (a connector or arrow) is not writing
      .filter(l => !(l.n <= 2 && l.ink / (l.w * l.h) < (l.n === 1 ? 0.1 : 0.06) && Math.max(l.w, l.h) > xh * 1.2))
      // flat scraps left from a rubbed-out stroke
      .filter(l => l.h >= xh * 0.55);

    // a block two or more letters tall is several lines touching (descenders reaching the next line):
    // cut it where the fewest ink pixels cross a row
    const split = l => {
      if (l.h < xh * 2.3) return [l];
      const prof = new Float64Array(l.h);
      for (let y = 0; y < l.h; y++) { let c = 0; const row = (l.y + y) * W; for (let x = l.x; x < l.x + l.w; x++) c += ink[row + x]; prof[y] = c }
      const sm = prof.map((_, y) => { let s = 0, k = 0; for (let d = -3; d <= 3; d++) if (prof[y + d] !== undefined) { s += prof[y + d]; k++ } return s / k });
      let best = -1, bv = 1e9; const lo = Math.round(xh * 0.8), hi = l.h - Math.round(xh * 0.8);
      for (let y = lo; y < hi; y++) if (sm[y] < bv) { bv = sm[y]; best = y }
      const peak = Math.max(...sm);
      if (best < 0 || bv > peak * 0.35) return [l];
      // both parts must look like lines of writing: wide, and each holding a fair share of the ink
      let inkTop = 0, inkAll = 0; for (let y = 0; y < l.h; y++) { inkAll += prof[y]; if (y < best) inkTop += prof[y] }
      if (inkTop < inkAll * 0.2 || inkTop > inkAll * 0.8) return [l];
      const top = { x: l.x, y: l.y, w: l.w, h: best, ink: l.ink / 2, n: l.n }, bot = { x: l.x, y: l.y + best, w: l.w, h: l.h - best, ink: l.ink / 2, n: l.n };
      const tight = b => { let x0 = b.x + b.w, x1 = b.x, y0 = b.y + b.h, y1 = b.y; for (let y = b.y; y < b.y + b.h; y++) for (let x = b.x; x < b.x + b.w; x++) if (ink[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y } return x1 < x0 ? null : { ...b, x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 } };
      const parts2 = [tight(top), tight(bot)].filter(Boolean);
      if (parts2.length < 2 || parts2.some(b => b.w < l.w * 0.35 || b.h < xh * 0.7)) return [l];
      return parts2.flatMap(split);
    };
    lines = lines.flatMap(split);

    // a short piece floating just above or below a line (an i-dot, a t-bar, a descender cut off) joins it
    lines.sort((a, b) => b.ink - a.ink);
    const kept = [];
    for (const l of lines) {
      const host = kept.find(k => l.w < k.w * 0.5 && l.x >= k.x - xh && l.x + l.w <= k.x + k.w + xh && l.y + l.h > k.y - xh * 0.8 && l.y < k.y + k.h + xh * 0.8 && l.h < xh * 1.2);
      if (host) { const x1 = Math.max(host.x + host.w, l.x + l.w), y1 = Math.max(host.y + host.h, l.y + l.h); host.x = Math.min(host.x, l.x); host.y = Math.min(host.y, l.y); host.w = x1 - host.x; host.h = y1 - host.y; host.ink += l.ink }
      else kept.push(l);
    }
    // reading order: rows top to bottom (lines whose middles are within a letter height share a row), then left to right
    kept.sort((a, b) => (a.y + a.h / 2) - (b.y + b.h / 2));
    const rows = [];
    for (const l of kept) { const r = rows.find(r => Math.abs(r.c - (l.y + l.h / 2)) < xh * 0.8); if (r) r.ls.push(l); else rows.push({ c: l.y + l.h / 2, ls: [l] }) }
    const out = [];
    rows.forEach(r => r.ls.sort((a, b) => a.x - b.x).forEach(l => out.push({ x: l.x, y: l.y, w: l.w, h: l.h })));
    // each letter piece belongs to the line its outline overlaps most (a tall y or a big capital reaches past its
    // line's box, and a descender can touch the line below)
    if (opt.letters) {
      const lineOf = opt.letters.lineOf = new Int32Array(Math.max(0, ...parts.map(c => c.id)) + 1).fill(-1);
      for (const c of parts) {
        // a piece set aside as a lone stroke (a big looped y) still goes with a line it reaches within a letter height
        let best = -1, ba = 0;
        for (const e of [0, xh]) {
          out.forEach((l, i) => { const a = Math.max(0, Math.min(c.x + c.w, l.x + l.w) - Math.max(c.x, l.x)) * Math.max(0, Math.min(c.y + c.h, l.y + l.h + e) - Math.max(c.y, l.y - e)); if (a > ba) { ba = a; best = i } });
          if (best >= 0) break;
        }
        lineOf[c.id] = best;
      }
      opt.letters.lines = out;
    }
    return out;
  }
  // A page shrunk to about 1400 px wide (box average) for finding lines; lines are then read from the full-size page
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
  // One line (a box from findLines on the shrunk page, k = shrink factor) cut from the full-size page as RGB, as the
  // handwriting model expects: dark ink on white, with its grey edges, and a white margin. With letters (from
  // findLines' letters option), only ink near the letters is kept: arrows, box sides and lines through the writing go.
  function linePixels(g, W, H, l, k, letters) {
    const mk = letters && letters.mask, sw = mk ? letters.w : 0, sh = mk ? mk.length / sw : 0, R = 2;
    // this line's own pieces (see lineOf in findLines). The cut stays the line's box: taking in every piece's full
    // outline brings in more clutter than it recovers
    const own = new Set(), li = mk ? letters.lines.indexOf(l) : -1;
    if (mk) letters.lineOf.forEach((n, id) => { if (n === li) own.add(id) });
    const m = Math.round(l.h * 0.08), x0 = Math.max(0, Math.round((l.x - m) * k)), y0 = Math.max(0, Math.round((l.y - m) * k));
    const w = Math.min(W - x0, Math.round((l.w + m * 2) * k)), h = Math.min(H - y0, Math.round((l.h + m * 2) * k)), pad = Math.round(h * 0.12);
    const ww = w + pad * 2, hh = h + pad * 2, px = new Uint8ClampedArray(ww * hh * 3).fill(255);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = g[(y0 + y) * W + x0 + x];
      if (v >= 160) continue;
      if (mk) {
        const sx = Math.min(sw - 1, ((x0 + x) / k) | 0), sy = Math.min(sh - 1, ((y0 + y) / k) | 0);
        let on = 0;
        for (let dy = -R; dy <= R && !on; dy++) for (let dx = -R; dx <= R; dx++) {
          const yy = sy + dy, xx = sx + dx;
          if (yy >= 0 && xx >= 0 && yy < sh && xx < sw && own.has(mk[yy * sw + xx])) { on = 1; break }
        }
        if (!on) continue;
      }
      const o = ((y + pad) * ww + x + pad) * 3; px[o] = px[o + 1] = px[o + 2] = v;
    }
    return { px, w: ww, h: hh };
  }
  // A photo or screenshot (RGBA) as greyscale for reading: dark pages are flipped to light paper with dark ink, and
  // hands in the picture (holding the page, resting on it) are blanked out, so their outline, creases and nails are
  // not read as writing. Returns { g, hands }: hands = how many hands were blanked.
  function pageGrey(rgba, W, H) {
    const g = new Uint8Array(W * H);
    let sum = 0;
    for (let i = 0, j = 0; j < g.length; i += 4, j++) { g[j] = .299 * rgba[i] + .587 * rgba[i + 1] + .114 * rgba[i + 2]; sum += g[j] }
    if (sum / g.length < 110) for (let j = 0; j < g.length; j++) g[j] = 255 - g[j];
    return { g, hands: removeHands(rgba, W, H, g) };
  }
  // Skin: the usual colour rules (warm, R above G above B, chroma in the skin band), counted in cells of a coarse grid.
  // A hand is a large solid patch of skin cells; it is blanked with a margin for its outline and shadow. Thin strokes
  // (red or brown ink) are far too small to count, and a patch covering a third of the picture is taken to be the paper
  // itself (kraft or manila), not a hand, and kept.
  function removeHands(rgba, W, H, g) {
    const c = Math.max(4, Math.ceil(Math.max(W, H) / 300)), cw = Math.ceil(W / c), ch = Math.ceil(H / c);
    const skin = new Uint8Array(cw * ch);
    for (let cy = 0; cy < ch; cy++) for (let cx = 0; cx < cw; cx++) {
      let n = 0, s = 0;
      for (let y = cy * c; y < Math.min(H, cy * c + c); y += 2) for (let x = cx * c; x < Math.min(W, cx * c + c); x += 2) {
        const i = (y * W + x) * 4, r = rgba[i], gg = rgba[i + 1], b = rgba[i + 2]; n++;
        const cb = 128 - .169 * r - .331 * gg + .5 * b, cr = 128 + .5 * r - .419 * gg - .081 * b;
        if (r > 60 && gg > 30 && b > 15 && r > gg && r > b && r - Math.min(gg, b) > 15 && cr > 133 && cr < 180 && cb > 85 && cb < 135) s++;
      }
      skin[cy * cw + cx] = s > n * 0.6 ? 1 : 0;
    }
    // patches of skin cells (4-neighbour)
    const lab = new Int32Array(cw * ch), st = [], hands = [];
    let id = 0;
    for (let p = 0; p < skin.length; p++) {
      if (!skin[p] || lab[p]) continue;
      id++; let n = 0; st.push(p); lab[p] = id;
      while (st.length) {
        const q = st.pop(), x = q % cw, y = (q / cw) | 0; n++;
        for (const r of [x > 0 ? q - 1 : -1, x < cw - 1 ? q + 1 : -1, y > 0 ? q - cw : -1, y < ch - 1 ? q + cw : -1]) if (r >= 0 && skin[r] && !lab[r]) { lab[r] = id; st.push(r) }
      }
      if (n >= cw * ch * 0.004 && n < cw * ch * 0.33) hands.push(id);
    }
    if (!hands.length) return 0;
    const isHand = new Uint8Array(id + 1); hands.forEach(h => { isHand[h] = 1 });
    // blank each hand cell and a margin of about 1.5% of the picture around it
    const R = Math.max(2, Math.round(Math.max(cw, ch) * 0.015)), out = new Uint8Array(cw * ch);
    for (let p = 0; p < lab.length; p++) {
      if (!isHand[lab[p]]) continue;
      const x = p % cw, y = (p / cw) | 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < cw && yy < ch) out[yy * cw + xx] = 1 }
    }
    for (let y = 0; y < H; y++) { const row = ((y / c) | 0) * cw; for (let x = 0; x < W; x++) if (out[row + ((x / c) | 0)]) g[y * W + x] = 255 }
    return hands.length;
  }
  const api = { findLines, shrink, linePixels, pageGrey };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.sparkinkLayout = api;
})(typeof self !== 'undefined' ? self : this);
