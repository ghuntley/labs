// Loads flipbooks and assembles them into one shared atlas, so every sprite draws in one call.
// GPU layout, written by py/fx/fxlib.py:
//   A (full)  r alpha | g emission | b light from top | a light from front
//   B (half)  r right | g left | b bottom | a back
//   F (1/4)   rg motion to the next frame
// Mask sprites keep (mask, core, extra) in A.rgb.

export const MODE = { lit: 0, fire: 1, blast: 2, mask: 3 };
export const STRIDE = 8; // per frame: u, v, du, dv, cx, cy, hw, hh

let canvas = null;
export async function decode(bytes, w, h) {
  const blob = new Blob([bytes], { type: 'image/webp' });
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const img = await createImageBitmap(blob, o);
  w ||= img.width; h ||= img.height;
  if (!canvas) canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
  if (canvas.width < w) canvas.width = w;
  if (canvas.height < h) canvas.height = h;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(img, 0, 0, w, h); img.close?.();
  const d = g.getImageData(0, 0, w, h).data; d.w = w; d.h = h; return d;
}

const r4 = v => Math.max(4, Math.round(v / 4) * 4);

// Decodes one flipbook pack into the GPU layout at `scale`.
export async function decodeFlipbook(pack, scale = 1) {
  const m = pack.meta, [W0, H0] = m.size, W = r4(W0 * scale), H = r4(H0 * scale), w2 = W / 2, h2 = H / 2;
  const lit = m.layout === 'lit' || m.layout === 'blast', blast = m.layout === 'blast';
  const [a, b, c, f] = await Promise.all([
    decode(pack.arrays.a, W, H),
    lit ? decode(pack.arrays.b, w2, h2) : null,
    lit ? decode(pack.arrays.c, blast ? W : w2, h2) : null,
    pack.arrays.flow ? decode(pack.arrays.flow, W / 4, H / 4) : null,
  ]);
  const A = new Uint8Array(W * H * 4); let B = null, F = null;
  const n = W * H;
  if (m.layout === 'fire') for (let i = 0; i < n * 4; i += 4) A[i + 1] = a[i + 1];
  else if (m.layout === 'mask') for (let i = 0; i < n * 4; i += 4) { A[i] = a[i]; A[i + 1] = a[i + 1]; A[i + 2] = a[i + 2]; }
  else if (blast) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4; A[i] = a[i]; A[i + 1] = a[i + 1]; A[i + 2] = a[i + 2]; A[i + 3] = c[((y >> 1) * W + w2 + (x >> 1)) * 4 + 1];
  }
  else for (let i = 0; i < n * 4; i += 4) { A[i] = a[i]; A[i + 2] = a[i + 2]; A[i + 3] = a[i + 1]; }
  if (lit) {
    B = new Uint8Array(w2 * h2 * 4); const cw = blast ? W : w2;
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      const i = (y * w2 + x) * 4; B[i] = b[i]; B[i + 1] = b[i + 1]; B[i + 2] = c[(y * cw + x) * 4 + 1]; B[i + 3] = b[i + 2];
    }
  }
  if (f) { F = new Uint8Array(W * H / 4); for (let i = 0; i < F.length; i += 4) { F[i] = f[i]; F[i + 1] = f[i + 1]; F[i + 3] = 255; } }
  return { meta: m, table: pack.arrays.table, W, H, A, B, F, bytes: pack.buf?.byteLength || 0, scale };
}

// Describes frames for the runtime. `place` maps sheet texels to atlas uv.
export function describe(meta, table, place = (x, y) => [x / meta.size[0], y / meta.size[1]]) {
  const n = meta.frames, fr = new Float32Array(n * STRIDE), time = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i * 9, [u0, v0] = place(table[t], table[t + 1]), [u1, v1] = place(table[t] + table[t + 2], table[t + 1] + table[t + 3]);
    fr.set([u0, v0, u1 - u0, v1 - v0, table[t + 4], table[t + 5], table[t + 6], table[t + 7]], i * STRIDE); time[i] = table[t + 8];
  }
  // lookup from normalised time to fractional frame
  const lut = new Float32Array(65);
  for (let k = 0, i = 0; k <= 64; k++) {
    const t = k / 64; while (i < n - 2 && time[i + 1] < t) i++;
    lut[k] = n < 2 ? 0 : Math.min(n - 1, i + Math.min(1, Math.max(0, (t - time[i]) / Math.max(1e-6, time[i + 1] - time[i]))));
  }
  return { id: meta.id, mode: MODE[meta.layout] ?? 3, layout: meta.layout, n, fps: meta.fps || 0, loop: !!meta.loop, still: !!meta.still || n === 1,
    anchor: !!meta.anchor, flow: meta.flow || 0, cover: meta.cover || 0, sizeM: meta.sizeM || 1, ext: meta.ext || [1, 1, -1], burn: meta.burn ?? 0.5, fr, lut, meta };
}
export function frameAt(fb, t) {
  const f = Math.min(1, Math.max(0, t)) * 64, i = Math.min(63, f | 0);
  return fb.lut[i] + (fb.lut[i + 1] - fb.lut[i]) * (f - i);
}

// Places rectangles on shelves. Returns { pos, H } or null when they do not fit.
export function shelves(rects, W, maxH) {
  const list = rects.map((r, i) => ({ ...r, i })).sort((a, b) => b.H - a.H || a.i - b.i);
  let x = 0, y = 0, row = 0; const pos = [];
  for (const s of list) {
    if (s.W > W) return null;
    if (x + s.W > W) { x = 0; y += row; row = 0; }
    if (y + s.H > maxH) return null;
    pos[s.i] = [x, y]; x += s.W; row = Math.max(row, s.H);
  }
  return { pos, H: y + row };
}

// Largest share of each sheet's wanted scale that lets all of them share one atlas.
// items: [{ w, h, scale, keep }]
export function fitScale(items, W, maxH = W) {
  const rects = k => items.map(i => { const s = i.keep ? i.scale : i.scale * k; return { W: r4(i.w * s), H: r4(i.h * s) }; });
  if (shelves(rects(1), W, maxH)) return 1;
  let lo = 0.1, hi = 1;
  for (let n = 0; n < 10; n++) { const m = (lo + hi) / 2; if (shelves(rects(m), W, maxH)) lo = m; else hi = m; }
  return lo;
}

// Shelf packing of decoded sheets. Returns the assembled images and a description per id.
export function assemble(sheets, width, maxH = 4096) {
  const list = [...sheets].sort((a, b) => b.H - a.H || (a.meta.id < b.meta.id ? -1 : 1));
  let W = width; for (const s of list) while (s.W > W) W *= 2;
  let x = 0, y = 0, row = 0; const pos = new Map(), dropped = [];
  for (const s of list) {
    if (x + s.W > W) { x = 0; y += row; row = 0; }
    if (y + s.H > maxH) { dropped.push(s.meta.id); continue; }
    pos.set(s, [x, y]); x += s.W; row = Math.max(row, s.H);
  }
  const H = Math.min(maxH, Math.max(64, Math.ceil((y + row) / 64) * 64));
  const A = new Uint8Array(W * H * 4), B = new Uint8Array(W * H).fill(128), F = new Uint8Array(W * H / 4).fill(128);
  const blit = (dst, dw, src, sw, sh, ox, oy) => { for (let j = 0; j < sh; j++) dst.set(src.subarray(j * sw * 4, (j + 1) * sw * 4), ((oy + j) * dw + ox) * 4); };
  const books = {};
  for (const [s, [ox, oy]] of pos) {
    blit(A, W, s.A, s.W, s.H, ox, oy);
    if (s.B) blit(B, W / 2, s.B, s.W / 2, s.H / 2, ox / 2, oy / 2);
    if (s.F) blit(F, W / 4, s.F, s.W / 4, s.H / 4, ox / 4, oy / 4);
    const kx = s.W / s.meta.size[0], ky = s.H / s.meta.size[1];
    books[s.meta.id] = describe(s.meta, s.table, (px, py) => [(ox + px * kx) / W, (oy + py * ky) / H]);
  }
  return { W, H, A, B, F, books, dropped, bytes: A.length + B.length + F.length };
}

// Splits a sheet of named stills (meta.names) into one single-frame book each.
export function split(book) {
  const names = book.meta.names; if (!names) return { [book.id]: book };
  const out = { [book.id]: book };
  names.forEach((n, i) => { out[n] = { ...book, id: n, n: 1, still: true, loop: false, fr: book.fr.subarray(i * STRIDE, i * STRIDE + STRIDE), lut: new Float32Array(65) }; });
  return out;
}

// Stand-ins drawn in code, used before assets arrive and when they are missing.
export const FALLBACK = ['glow', 'dot', 'spark', 'ring', 'flare', 'streak', 'smoke'];
export function fallbackSheet() {
  const S = 64, n = FALLBACK.length, W = S * n, H = S, A = new Uint8Array(W * H * 4), table = new Float32Array(n * 9);
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const fns = [
    r => Math.max(0, 1 - r) ** 2.2,
    r => sm(1, 0.55, r),
    r => Math.max(0, 1 - r) ** 1.5,
    r => Math.exp(-(((r - 0.8) / 0.08) ** 2)),
    (r, x, y) => Math.max(Math.max(0, 1 - r) ** 3, Math.exp(-Math.abs(y) * 30) * Math.max(0, 1 - Math.abs(x)) * 0.8),
    (r, x, y) => Math.exp(-y * y * 8) * Math.max(0, 1 - x * x),
    (r, x, y) => sm(1, 0.2, r + 0.12 * Math.sin(x * 9 + y * 5) * Math.sin(y * 8 - x * 3)) * 0.8,
  ];
  fns.forEach((fn, k) => {
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = ((i + 0.5) / S) * 2.1 - 1.05, y = ((j + 0.5) / S) * 2.1 - 1.05, v = Math.min(1, Math.max(0, fn(Math.hypot(x, y), x, y)));
      const o = (j * W + k * S + i) * 4; A[o] = v * 255; A[o + 1] = v * v * 255; A[o + 2] = 128;
    }
    table.set([k * S + 1, 1, S - 2, S - 2, 0, 0, 1, 1, k / n], k * 9);
  });
  return { meta: { id: '_fallback', layout: 'mask', frames: n, size: [W, H], still: true, names: FALLBACK.map(s => '_' + s) }, table, W, H, A, B: null, F: null, bytes: 0 };
}
