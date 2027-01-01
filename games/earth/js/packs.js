// Bundled regional terrain for each survey site, so the headline places keep
// their real shape without a network.
import { inflate, tileMercBounds, PAD } from './field.js';
import { PACKS } from './packindex.js';

export function parsePack(buf) {
  const n = new DataView(buf).getUint32(0, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
  const base = 4 + n;
  const part = (r) => (r ? new Uint8Array(buf, base + r[0], r[1]) : null);
  return meta.map((m) => ({ ...m, d: part(m.d), i: part(m.i), w: part(m.w) }));
}
export function decodeDem(bytes, N, lo, step) {
  const n = N * N, q = new Int32Array(n), out = new Float32Array(n);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, zz = bytes[i] | (bytes[n + i] << 8), r = (zz >>> 1) ^ -(zz & 1);
    const pred = x === 0 ? (y === 0 ? 0 : q[i - N]) : y === 0 ? q[i - 1] : q[i - 1] + q[i - N] - q[i - N - 1];
    q[i] = pred + r; out[i] = lo + q[i] * step;
  }
  return out;
}
async function pixels(bytes, N) {
  const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv = new OffscreenCanvas(N, N), ctx = cv.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0, N, N); bmp.close();
  return ctx.getImageData(0, 0, N, N).data;
}
export async function decodePack(id, buf, decodeImage = pixels) {
  const levels = parsePack(buf), dem = [], img = [];
  for (const m of levels) {
    const geo = (N) => { const scale = N / m.s; return { scale, px: m.x * scale, py: m.y * scale, w: N, h: N, feather: N * 0.14 }; };
    const cres = (m.res * m.n) / m.c;
    const water = m.w ? await inflate(m.w) : new Uint8Array(m.n * m.n);
    dem.push({ ...geo(m.n), res: m.res, floor: m.res, dem: decodeDem(await inflate(m.d), m.n, m.lo, m.st), water, box: m });
    let px = null;
    try { px = await decodeImage(m.i, m.c); } catch {}
    if (px) img.push({ ...geo(m.c), res: cres, floor: cres, img: px, box: m });
  }
  return { id, dem, img, box: levels[0] };
}
const overlaps = (b, m) => {
  if (m.y > b.y1 || m.y + m.s < b.y0) return false;
  const c = (b.x0 + b.x1) / 2, x = m.x + Math.round(c - (m.x + m.s / 2));
  return x < b.x1 && x + m.s > b.x0;
};
export function packLayers(packs, fr, cfg) {
  const out = { dem: [], img: [] };
  if (!packs.length || fr.level < 5) return out;
  const b = tileMercBounds(fr, 0.2);
  const sp = fr.size / cfg.S, csp = fr.size / (cfg.C - 2 * PAD);
  for (const p of packs) {
    if (!overlaps(b, p.box)) continue;
    // A level much finer than this tile would only alias.
    for (const l of p.dem) if (overlaps(b, l.box) && l.res > sp * 0.3) out.dem.push(l);
    for (const l of p.img) if (overlaps(b, l.box) && l.res > csp * 0.3) out.img.push(l);
  }
  if (packs.length > 1) { out.dem.sort((a, c) => c.res - a.res); out.img.sort((a, c) => c.res - a.res); }
  return out;
}

// Loads packs on demand and keeps the few most recent.
export class PackStore {
  constructor(load, keep = 4) { this.load = load; this.keep = keep; this.map = new Map(); this.index = PACKS.map(([id, x, y, s]) => ({ id, x: x - 1e-5, y: y - 1e-5, s: s + 2e-5 })); }
  wanted(fr) {
    if (fr.level < 5) return [];
    const b = tileMercBounds(fr, 0.2);
    return this.index.filter((m) => overlaps(b, m)).map((m) => m.id);
  }
  get(id) {
    let e = this.map.get(id);
    if (e) { this.map.delete(id); this.map.set(id, e); return e; }
    e = { pack: null };
    e.done = Promise.resolve().then(() => this.load(id)).then((buf) => decodePack(id, buf)).then((p) => (e.pack = p), () => { e.failed = true; return null; });
    this.map.set(id, e);
    while (this.map.size > this.keep) this.map.delete(this.map.keys().next().value);
    return e;
  }
}
