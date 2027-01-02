// Texture loading with immediate placeholders, and texture arrays for cloth.
import * as THREE from '../../gfx/three.js';

const ROOT = 'assets/cast/';

function solid(r, g, b, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t;
}
const pack = f => ((f[3] << 24) | (f[2] << 16) | (f[1] << 8) | f[0]) >>> 0;

function canvas2d(w, h) {
  if (typeof document === 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}
const freeCanvas = c => { if (c) { c.width = c.height = 1; } };

export class Textures {
  constructor(assets, q = {}, renderer = null) {
    this.assets = assets; this.q = q; this.cache = new Map(); this.pending = new Set(); this.arrays = []; this.epoch = 0;
    this.flat = { white: solid(255, 255, 255), black: solid(0, 0, 0), normal: solid(128, 128, 255), grey: solid(128, 128, 128), mask: solid(255, 128, 128), clear: solid(0, 0, 0, 0), surf: solid(140, 0, 230), hand: solid(128, 128, 64), half: solid(188, 188, 188) };
    this.hasDOM = typeof document !== 'undefined' || typeof createImageBitmap !== 'undefined';
    this.own = this.hasDOM && typeof fetch !== 'undefined' && typeof Image !== 'undefined' && typeof assets?.url === 'function';
    this.gl = renderer?.isWebGLRenderer && renderer.copyTextureToTexture ? renderer : null;
    if (this.gl && renderer.domElement?.addEventListener) {
      this.onRestore = () => {
        for (const a of this.arrays) a.restore();
        for (const e of this.cache.values()) if (e.cv) { e.tex.dispose(); e.tex = null; e.u.value = e.fill; this.track(this.load(e, e.o).catch(() => {})); }
      };
      renderer.domElement.addEventListener('webglcontextrestored', this.onRestore);
    }
  }
  /** Slot for a cast texture at the size this tier allows. */
  get(path, lead = true) { return this.slot(path, texOpts(path, this.q.detail ?? 3, lead)); }
  /** Bring a texture up to full size for a close-up, within this tier's allowance. */
  sharpen(u) {
    const e = u.e; if (!e || !e.hi) return;
    const now = performance.now();
    if (e.sharp) { e.sharp = now; return; }
    if (now < (e.wait || 0)) return;
    const most = SHARP[this.q.detail ?? 3] || 0, live = [...this.cache.values()].filter(x => x.sharp && x.hi);
    if (live.length >= most) {
      const old = live.reduce((a, b) => (a.sharp < b.sharp ? a : b));
      if (now - old.sharp < 1500) { e.wait = now + 500; return; } // everything sharp is on screen
      this.resize(old, 0);
    }
    this.resize(e, now);
  }
  /** A face near the camera asks for its full maps. Only the nearest few get them. */
  near(face, dist) {
    const F = this.faces ||= new Map(), now = performance.now();
    F.set(face, { dist, t: now });
    if (now - (this.ranked || 0) < 250 && F.get(face).seen) return;
    this.rank(now);
  }
  rank(now = performance.now()) {
    const F = this.faces; if (!F) return; this.ranked = now;
    for (const [f, s] of F) { if (now - s.t > 1500 || f.disposed) F.delete(f); else s.seen = true; }
    const most = (OWN[this.q.detail ?? 3] || OWN[4])[2];
    // a face already sharp is favoured a little, so that two at one distance do not trade places
    const order = [...F].sort((a, b) => a[1].dist * (a[0].sharp ? 0.8 : 1) - b[1].dist * (b[0].sharp ? 0.8 : 1));
    const want = new Set();
    order.forEach(([f], i) => { f.sharp = i < most; if (f.sharp) for (const e of f.maps) if (e.near) want.add(e); });
    for (const e of this.cache.values()) {
      if (!e.near) continue;
      if (want.has(e)) { if (!e.sharp) this.resize(e, now); } else if (e.sharp) this.resize(e, 0);
    }
  }
  resize(e, sharp) {
    e.sharp = sharp; const want = sharp ? e.hi || e.near : e.lo;
    if (want === e.max) return; e.max = want;
    if (this.hasDOM && this.assets) e.p = this.track(this.load(e, e.o).catch(err => console.warn('cast texture', e.path, err)));
  }
  key(path, o) { return path + (o.srgb ? ':s' : '') + (o.repeat ? ':r' : '') + (o.max ? ':' + o.max : ''); }
  /** Decode an image without leaving it in the shared asset cache. */
  async image(path) {
    if (!this.own) return (await this.assets.texture(ROOT + path, {})).image;
    const im = new Image(); im.decoding = 'async'; im.src = this.assets.url(ROOT + path);
    await im.decode(); return im;
  }
  /**
   * Returns a uniform whose value is replaced once the texture arrives.
   * o.max caps the longer side; o.keep holds it across chapters.
   */
  slot(path, o = {}) {
    const key = this.key(path, o);
    let e = this.cache.get(key);
    if (!e) {
      e = { path, o, max: o.max || 0, lo: o.max || 0, hi: o.hi || 0, near: o.near || 0, sharp: 0, keep: !!o.keep, refs: 0, fill: this.flat[o.fill || 'white'] }; e.u = { value: e.fill, e };
      e.p = this.hasDOM && this.assets ? this.load(e, o).catch(err => { console.warn('cast texture', path, err); }) : Promise.resolve();
      this.cache.set(key, e); this.track(e.p);
    }
    e.epoch = this.epoch; if (o.keep) e.keep = true;
    if (this.owner) this.hold(e, this.owner);
    return e.u;
  }
  async load(e, o) {
    let t; const max = e.max;
    if (this.own) {
      let im = await this.image(o.big && max > 1024 ? o.big : e.path);
      if (e.dead || max !== e.max) return;
      const s = max ? max / Math.max(im.width, im.height) : 1;
      if (e.tex && e.side === Math.round(Math.max(im.width, im.height) * Math.min(1, s))) return;
      e.side = Math.round(Math.max(im.width, im.height) * Math.min(1, s));
      let cv = null;
      if (s < 0.99) {
        cv = canvas2d(Math.round(im.width * s), Math.round(im.height * s));
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height); im = cv;
      }
      t = new THREE.Texture(im); t.needsUpdate = true;
      if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
      if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.anisotropy = Math.min(o.aniso ?? 4, this.q.aniso ?? 4);
      e.cv = !!(cv && this.gl);
      if (e.cv) { this.gl.initTexture(t); freeCanvas(cv); }
    } else {
      t = await this.assets.texture(ROOT + e.path, { srgb: !!o.srgb, repeat: !!o.repeat, aniso: o.aniso ?? 4 });
      if (e.dead) return;
    }
    if (e.tex && e.tex !== t) e.tex.dispose();
    e.u.value = e.tex = t;
  }
  hold(e, owner) { if (owner.tex.has(e)) return; owner.tex.add(e); e.refs++; }
  /** Run fn, charging every texture it asks for to `owner`. */
  owned(owner, fn) { const prev = this.owner; this.owner = owner; try { return fn(); } finally { this.owner = prev; } }
  unhold(owner) { for (const e of owner.tex) { e.refs--; e.epoch = this.epoch; } owner.tex.clear(); }
  /** Free textures nobody holds and that were not asked for in the last `keep` chapters. */
  trim(keep = 0) {
    this.epoch++;
    for (const [k, e] of this.cache) {
      if (e.keep || e.refs > 0 || this.epoch - e.epoch <= keep) continue;
      e.dead = true; e.tex?.dispose(); e.u.value = e.fill; e.tex = null; this.cache.delete(k);
    }
  }
  track(p) { this.pending.add(p); p.finally(() => this.pending.delete(p)); return p; }
  ready() { return Promise.all([...this.pending]); }
  dispose() {
    if (this.onRestore) this.gl.domElement.removeEventListener('webglcontextrestored', this.onRestore);
    for (const t of Object.values(this.flat)) t.dispose();
    for (const e of this.cache.values()) { e.dead = true; e.tex?.dispose(); }
    this.cache.clear();
    for (const a of this.arrays) a.dispose();
  }
}

/**
 * An array texture whose layers stream in on demand. It starts small and grows up to `layers`.
 * With a renderer the pixels live on the GPU only.
 */
export class TexArray {
  constructor(T, size, layers, fill, o = {}) {
    this.T = T; this.size = size; this.cap = layers; this.layers = Math.min(layers, o.start || layers); this.fill = fill; this.o = o;
    this.map = new Map(); this.next = 1; this.free = []; this.clock = 0; this.queue = []; 
    this.u = { value: null }; this.alloc(this.layers);
    T.arrays.push(this);
  }
  get bytes() { return this.size * this.size * 4; }
  make(n, data) {
    const t = new THREE.DataArrayTexture(data, this.size, this.size, n);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = this.o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = Math.min(4, this.T.q.aniso ?? 4); t.needsUpdate = true;
    if (!data) { t.source.dataReady = false; this.T.gl.initTexture(t); }
    return t;
  }
  solid(f) { const d = new Uint8Array(this.bytes); new Uint32Array(d.buffer).fill(pack(f)); return d; }
  alloc(n) {
    const old = this.tex, n0 = this.layers; this.layers = n;
    if (this.T.gl) {
      this.data = null; this.tex = this.make(n, null);
      if (old) {
        this.T.gl.copyTextureToTexture(old, this.tex, new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(this.size, this.size, Math.min(n0, n))), new THREE.Vector3(0, 0, 0));
        old.dispose();
      } else this.put(0, this.solid(this.fill));
    } else {
      const d = new Uint8Array(this.bytes * n); new Uint32Array(d.buffer).fill(pack(this.fill));
      if (this.data) d.set(this.data.subarray(0, Math.min(this.data.length, d.length)));
      this.data = d; const t = this.tex = this.make(n, d); old?.dispose();
      // the first upload must carry every layer; only later ones may be partial
      this.whole = true; t.onUpdate = () => { if (this.tex === t) this.whole = false; };
    }
    this.u.value = this.tex;
  }
  put(i, d, q = -1) { // q: quadrant of the layer, or -1 for all of it
    if (this.data) {
      if (q < 0) this.data.set(d, i * this.bytes);
      else { const S = this.size, h = S / 2, x0 = (q & 1) * h, y0 = (q >> 1) * h; for (let y = 0; y < h; y++) this.data.set(d.subarray(y * h * 4, (y + 1) * h * 4), i * this.bytes + ((y0 + y) * S + x0) * 4); }
      if (!this.whole) this.tex.addLayerUpdate(i);
      if (!this.flush) this.flush = Promise.resolve().then(() => { this.flush = null; this.tex.needsUpdate = true; });
      return;
    }
    this.queue.push([i, d, q]);
    if (!this.flush) this.flush = Promise.resolve().then(() => this.upload());
  }
  upload() {
    this.flush = null; const q = this.queue; this.queue = [];
    if (!q.length || this.dead) return;
    const S = this.size, h = S / 2, src = new THREE.DataTexture(null, S, S), at = new THREE.Vector3();
    q.forEach(([i, d, t], k) => {
      src.image.data = d; src.image.width = src.image.height = t < 0 ? S : h;
      this.tex.generateMipmaps = k === q.length - 1; // mips once per batch
      this.T.gl.copyTextureToTexture(src, this.tex, null, t < 0 ? at.set(0, 0, i) : at.set((t & 1) * h, (t >> 1) * h, i));
    });
    this.tex.generateMipmaps = true;
  }
  take() { // a whole free layer, or 0
    if (this.free.length) return this.free.pop();
    if (this.next < this.layers) return this.next++;
    if (this.layers < this.cap) { this.alloc(Math.min(this.cap, this.layers + (this.o.step || 8))); return this.next++; }
    let old = null; for (const [k, v] of this.map) if (!v.pin && v.q < 0 && (!old || v.t < old[1].t)) old = [k, v];
    if (!old) return 0;
    old[1].dead = true; this.map.delete(old[0]); return old[1].i;
  }
  /**
   * Layer index for an image; layer 0 is the neutral fill.
   * With `half`, four images share one layer and the result is layer + (quadrant + 1) / 8.
   */
  layer(path, fill, half = false) {
    if (!path) return 0;
    let e = this.map.get(path);
    if (e) { e.t = ++this.clock; return e.id; }
    let i, q = -1;
    if (half) {
      this.quads ||= [];
      if (!this.quads.length) {
        const old = [...this.map].filter(([, v]) => !v.pin && v.q >= 0).sort((a, b) => a[1].t - b[1].t)[0];
        if (old && this.full) { old[1].dead = true; this.map.delete(old[0]); this.quads.push([old[1].i, old[1].q]); }
        else { i = this.take(); if (!i) return 0; for (let k = 3; k >= 0; k--) this.quads.push([i, k]); }
      }
      [i, q] = this.quads.pop();
    } else if (!(i = this.take()) && !this.o.fixed) return 0;
    e = { i, q, id: q < 0 ? i : i + (q + 1) / 8, t: ++this.clock, pin: 0, fill }; this.map.set(path, e);
    if (fill) this.put(i, this.solid(fill));
    e.p = this.T.track(this.load(path, e));
    return e.id;
  }
  get full() { return !this.free.length && this.next >= this.cap; }
  async load(path, e) {
    if (!this.T.hasDOM || !this.T.assets) return;
    try {
      const im = await this.T.image(path);
      if (e.dead || this.dead) return;
      const S = e.q < 0 ? this.size : this.size / 2, c = this.cv ||= canvas2d(this.size, this.size), g = c.getContext('2d', { willReadFrequently: true });
      // Images are stored as two stacked halves when they carry a fourth channel: colour on top, mask below.
      const split = im.height === im.width * 2;
      g.setTransform(1, 0, 0, -1, 0, S); g.drawImage(im, 0, 0, im.width, split ? im.width : im.height, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data;
      if (split) { g.drawImage(im, 0, im.width, im.width, im.width, 0, 0, S, S); const a = g.getImageData(0, 0, S, S).data; for (let i = 0; i < d.length; i += 4) d[i + 3] = a[i]; }
      else for (let i = 3; i < d.length; i += 4) d[i] = this.o.alpha ?? 0;
      this.put(e.i, new Uint8Array(d.buffer, d.byteOffset, d.byteLength), e.q);
      if (!this.idle) this.idle = setTimeout(() => { this.idle = 0; freeCanvas(this.cv); this.cv = null; }, 2000);
    } catch (err) { console.warn('cast layer', path, err); }
  }
  /** Give back the whole array when no layer is in use. */
  trim() {
    if ([...this.map.values()].some(e => e.pin)) return;
    for (const e of this.map.values()) e.dead = true;
    this.map.clear(); this.free = []; this.quads = []; this.next = 1; this.queue = [];
    const n = Math.min(this.cap, this.o.start || this.cap);
    this.tex.dispose(); this.tex = null; this.data = null; this.alloc(n);
  }
  restore() {
    if (this.data || this.dead) return;
    this.tex.dispose(); this.tex = null; this.queue = []; this.alloc(this.layers);
    for (const [p, e] of this.map) { if (e.fill) this.put(e.i, this.solid(e.fill)); e.p = this.T.track(this.load(p, e)); }
  }
  dispose() { this.dead = true; clearTimeout(this.idle); freeCanvas(this.cv); this.tex.dispose(); this.data = null; }
}

/** A fixed set of layers in one array texture, so a material spends a single sampler on them. Layer i holds paths[i]. */
export function layerSet(T, paths, size, fills, o = {}) {
  const A = new TexArray(T, size, paths.length, [0, 0, 0, 0], { ...o, fixed: true }); A.next = 0;
  paths.forEach((p, i) => { A.layer(p, fills[i] || [0, 0, 0, 0]); A.map.get(p).pin = 1; });
  return A.u;
}

export function headLayers(T, detail) {
  // phones hold these shared maps a little smaller
  const size = detail >= 2 ? (T.q.handheld && detail < 3 ? 768 : 1024) : detail >= 1 ? 512 : 128;
  return (T.head ||= layerSet(T, [0, 1, 2, 3, 4, 5].map(i => `skin/h${i}.webp`), size, [[255, 140, 110, 106], [128, 128, 106, 106]]));
}
export function marksLayer(T, detail) { return (T.marks ||= layerSet(T, ['fx/marks.webp'], detail >= 2 ? 512 : 256, [[128, 0, 0, 110]], { repeat: true })); }
// On desktop two finer layers follow the first (tests/big-lebowski/art/cast_build/detail.py).
export function poreLayer(T, detail) {
  if (detail >= 3) return (T.pore ||= layerSet(T, ['skin/pores.webp', 'skin/micro0.hi.webp', 'skin/micro1.hi.webp'], 512, [[128, 128, 128, 0], [128, 128, 255, 128], [128, 128, 255, 128]], { repeat: true }));
  return (T.pore ||= layerSet(T, ['skin/pores.webp'], detail >= 1 ? 256 : 16, [[128, 128, 128, 0]], { repeat: true }));
}

// Longest side of per-character textures by tier: [lead, everyone else, lead in close-up], and how many may be sharp at once.
const CAPS = [[256, 256, 0], [512, 512, 1280], [512, 512, 1280], [1280, 512, 0], [0, 0, 0]];
const SHARP = [0, 4, 8, 0, 0];
// Faces with maps of their own (skin/<name>.webp, _n, _s): [albedo, normal, surface] at rest and in close-up, and how many faces may be sharp at once.
// Sizes above 1024 come from separate files (skin/<name>.hi.webp) that only desktop tiers fetch.
const OWN = [
  [[256, 0, 0], [256, 0, 0], 0],
  [[512, 256, 256], [1024, 512, 256], 1],
  [[512, 512, 256], [1024, 512, 512], 2],
  [[1024, 1024, 512], [2048, 2048, 1024], 2],
  [[1024, 1024, 512], [2048, 2048, 1024], 3],
];
/** The textures one face needs. */
export function skinMaps(rec, K, detail) {
  const t = rec.skin?.tex || 'm_fair', own = K.heads[rec.head]?.own === t;
  return own && detail >= 1 ? [`skin/${t}.webp`, `skin/${t}_n.webp`, `skin/${t}_s.webp`] : [`skin/${t}.webp`];
}
export const ownSkin = (rec, K) => !!rec.skin?.tex && K.heads[rec.head]?.own === rec.skin.tex;
/** Whether a face's maps load at full size. Preloading and building must agree, or the face starts grey. */
export const skinLead = rec => !!(rec.lead || rec.hero);
const SHARED = {
  'fx/noise.png': { repeat: true, fill: 'grey' }, 'fx/fur.webp': { repeat: true, fill: 'grey' }, 'fx/tuft.webp': { fill: 'clear' }, 'skin/body.webp': { fill: 'grey' }, 'skin/body_n.webp': { fill: 'normal' },
  'skin/eye.webp': { fill: 'grey' }, 'skin/eye.hi.webp': { fill: 'grey', aniso: 8 }, 'skin/hand.hi.webp': { srgb: true, fill: 'half', aniso: 8 }, 'skin/hand_n.hi.webp': { fill: 'hand', aniso: 8 }, 'skin/lash.webp': { fill: 'clear' }, 'skin/mouth.webp': { srgb: true, fill: 'grey' },
  'groom/strands.webp': { fill: 'clear', aniso: 8, cap: [256, 512, 0, 0, 0] }, 'groom/strands.hi.webp': { fill: 'clear', aniso: 8 },
};
/** Options for a cast texture. `lead` marks characters the camera lingers on. */
export function texOpts(path, detail, lead = true) {
  if (SHARED[path]) { const { cap, ...o } = SHARED[path]; return { ...o, keep: true, max: cap ? cap[detail] ?? 0 : detail <= 1 ? 512 : 0 }; }
  if (/^skin\/(?![mfc]_)/.test(path)) {
    const [lo, hi] = OWN[detail] || OWN[4], kind = /_([ns])\.webp$/.exec(path)?.[1], i = kind === 'n' ? 1 : kind ? 2 : 0;
    return { srgb: !kind, fill: kind === 'n' ? 'normal' : kind ? 'surf' : 'grey', max: lo[i], hi: 0, near: hi[i] > lo[i] ? hi[i] : 0, aniso: 8, ...(hi[i] > 1024 ? { big: path.replace('.webp', '.hi.webp') } : {}) };
  }
  const c = CAPS[detail] || CAPS[4], skin = path.startsWith('skin/');
  const k = skin ? 1 : 1.25; // groomed hair maps carry a strip of strand tiles below the square
  return { srgb: skin, fill: skin ? 'grey' : 'clear', max: c[lead ? 0 : 1] * k, hi: c[2] };
}
