// Open elevation and imagery tiles, fetched on demand inside terrain workers.
import { classifyWater, tileMercBounds } from './field.js';
import { clamp } from './geo.js';

export const SOURCES = {
  dem: { url: (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`, maxZ: 12, minZ: 3 },
  img: { url: (z, x, y) => `https://tiles.mapterhorn.com/imagery/${z}/${x}/${y}.webp`, maxZ: 12, minZ: 4 },
};
const TS = 512;
const CIRC = 40075016.686;

export const floorFor = (kind, lat) => Math.max(4, (CIRC * Math.cos(lat)) / (TS * 2 ** SOURCES[kind].maxZ));

// Pick the source tiles covering a cube tile.
export function plan(kind, fr, texels) {
  const S = SOURCES[kind];
  const b = tileMercBounds(fr, 0.12);
  if (Math.abs(b.lat) > 1.45 || fr.level < 4) return null;
  const want = fr.size / texels;
  const c = Math.max(0.15, Math.cos(b.lat));
  let z = Math.round(Math.log2((CIRC * c) / (TS * want)) + 0.15);
  if (z < S.minZ) return null;
  z = Math.min(z, S.maxZ);
  for (; z >= 2; z--) {
    const n = 2 ** z;
    const x0 = Math.floor(b.x0 * n), x1 = Math.floor(b.x1 * n);
    const y0 = clamp(Math.floor(b.y0 * n), 0, n - 1), y1 = clamp(Math.floor(b.y1 * n), 0, n - 1);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 9 || z === 2) {
      if ((x1 - x0 + 1) * (y1 - y0 + 1) > 16) return null;
      return { kind, z, x0, x1, y0, y1, b };
    }
  }
  return null;
}

async function decode(blob) {
  const bmp = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const cv = (decode.cv ??= new OffscreenCanvas(TS, TS));
  const ctx = (decode.ctx ??= cv.getContext('2d', { willReadFrequently: true }));
  ctx.drawImage(bmp, 0, 0, TS, TS);
  bmp.close();
  return ctx.getImageData(0, 0, TS, TS).data;
}

export class SourceStore {
  constructor({ limit = 72, fetcher, parallel = 6 } = {}) {
    this.cache = new Map();
    this.limit = limit;
    this.fetcher = fetcher || ((url, signal) => fetch(url, { signal, mode: 'cors', credentials: 'omit' }));
    this.decode = decode;
    this.parallel = parallel;
    this.active = 0;
    this.queue = [];
    this.failures = 0;
    this.downUntil = 0;
    this.loaded = 0;
  }
  get available() { return Date.now() >= this.downUntil; }
  key(kind, z, x, y) { const n = 2 ** z; return `${kind}/${z}/${((x % n) + n) % n}/${y}`; }
  peek(kind, z, x, y) {
    const k = this.key(kind, z, x, y), e = this.cache.get(k);
    if (e) { this.cache.delete(k); this.cache.set(k, e); }
    return e;
  }
  request(kind, z, x, y, prio = 0) {
    let e = this.peek(kind, z, x, y);
    if (e && !(e.state === 'error' && Date.now() - e.t > 15000)) { e.prio = Math.min(e.prio, prio); return e; }
    const n = 2 ** z;
    e = { kind, z, x: ((x % n) + n) % n, y, state: 'wait', prio, t: Date.now() };
    e.key = this.key(kind, z, x, y);
    e.done = new Promise((r) => (e.resolve = r));
    this.cache.set(e.key, e);
    this.queue.push(e);
    this.pump();
    this.evict();
    return e;
  }
  evict() {
    let over = this.cache.size - this.limit;
    for (const [k, e] of this.cache) {
      if (over <= 0) break;
      if (e.state === 'wait' || e.state === 'load') continue;
      this.cache.delete(k); over--;
    }
  }
  pump() {
    while (this.active < this.parallel && this.queue.length) {
      let bi = 0;
      for (let i = 1; i < this.queue.length; i++) if (this.queue[i].prio < this.queue[bi].prio) bi = i;
      const e = this.queue.splice(bi, 1)[0];
      this.active++;
      e.state = 'load';
      this.load(e).finally(() => { this.active--; e.t = Date.now(); e.resolve(e); this.pump(); });
    }
  }
  async load(e) {
    if (!this.available) { e.state = 'error'; return; }
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 12000);
    try {
      const res = await this.fetcher(SOURCES[e.kind].url(e.z, e.x, e.y), ac.signal);
      if (res.status === 404 || res.status === 204) { e.state = 'empty'; this.failures = 0; return; }
      if (!res.ok) throw new Error(String(res.status));
      const px = await this.decode(await res.blob());
      if (e.kind === 'dem') {
        const h = new Float32Array(TS * TS);
        let any = false;
        for (let i = 0; i < h.length; i++) {
          const v = px[i * 4] * 256 + px[i * 4 + 1] + px[i * 4 + 2] / 256 - 32768;
          h[i] = v; if (v !== 0) any = true;
        }
        if (any) { e.data = h; Object.assign(e, classifyWater(h, TS, TS)); } else { e.state = 'empty'; this.ok(); return; }
      } else e.data = new Uint8ClampedArray(px);
      e.state = 'ok';
      this.ok();
    } catch {
      e.state = 'error';
      if (++this.failures >= 4) { this.downUntil = Date.now() + Math.min(60000, 5000 * 2 ** Math.min(4, this.failures - 4)); }
    } finally { clearTimeout(timer); }
  }
  ok() { this.failures = 0; this.downUntil = 0; this.loaded++; }

  entries(p, prio) {
    const out = [];
    for (let y = p.y0; y <= p.y1; y++) for (let x = p.x0; x <= p.x1; x++) out.push(this.request(p.kind, p.z, x, y, prio));
    return out;
  }
  // Best fully cached ancestor plan, used when the wanted level is late.
  cachedPlan(p) {
    for (let z = p.z; z >= Math.max(2, p.z - 5); z--) {
      const s = 2 ** (p.z - z);
      const q = { ...p, z, x0: Math.floor(p.x0 / s), x1: Math.floor(p.x1 / s), y0: Math.floor(p.y0 / s), y1: Math.floor(p.y1 / s) };
      let ok = true;
      for (let y = q.y0; y <= q.y1 && ok; y++) for (let x = q.x0; x <= q.x1; x++) {
        const e = this.cache.get(this.key(p.kind, z, x, y));
        if (!e || (e.state !== 'ok' && e.state !== 'empty')) { ok = false; break; }
      }
      if (ok) return q;
    }
    return null;
  }
  // Assemble the pixels under the plan's bounds into one layer.
  mosaic(p) {
    const scale = TS * 2 ** p.z, b = p.b, pad = 8;
    const px0 = Math.max(p.x0 * TS, Math.floor(b.x0 * scale) - pad), px1 = Math.min((p.x1 + 1) * TS, Math.ceil(b.x1 * scale) + pad);
    const py0 = Math.max(p.y0 * TS, Math.floor(b.y0 * scale) - pad), py1 = Math.min((p.y1 + 1) * TS, Math.ceil(b.y1 * scale) + pad);
    const w = Math.max(4, px1 - px0), h = Math.max(4, py1 - py0);
    const isDem = p.kind === 'dem';
    const out = isDem ? new Float32Array(w * h) : new Uint8ClampedArray(w * h * 4);
    const wat = isDem ? new Uint8Array(w * h).fill(255) : null, lake = isDem ? new Uint8Array(w * h) : null;
    let missing = 0, total = 0;
    for (let ty = p.y0; ty <= p.y1; ty++) for (let tx = p.x0; tx <= p.x1; tx++) {
      const e = this.cache.get(this.key(p.kind, p.z, tx, ty));
      total++;
      if (!e || e.state !== 'ok') { missing++; if (!isDem) return null; continue; }
      const ax = Math.max(px0, tx * TS), bx = Math.min(px0 + w, tx * TS + TS);
      const ay = Math.max(py0, ty * TS), by = Math.min(py0 + h, ty * TS + TS);
      if (bx <= ax) continue;
      const c = isDem ? 1 : 4;
      for (let yy = ay; yy < by; yy++) {
        const s = ((yy - ty * TS) * TS + (ax - tx * TS)) * c;
        const o = ((yy - py0) * w + (ax - px0)) * c, len = (bx - ax) * c;
        out.set(e.data.subarray(s, s + len), o);
        if (isDem) { wat.set(e.water.subarray(s, s + len), o); lake.set(e.lake.subarray(s, s + len), o); }
      }
    }
    const res = (CIRC * Math.max(0.05, Math.cos(b.lat))) / scale;
    const m = { scale, px: px0, py: py0, w, h, res, floor: Math.min(res, floorFor(p.kind, b.lat)), feather: 0, z: p.z };
    if (isDem) {
      m.dem = out;
      m.water = wat;
      if (missing < total) m.lake = lake;
    } else m.img = out;
    return m;
  }
}
