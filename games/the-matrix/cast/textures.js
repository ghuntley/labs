// Texture loading with immediate placeholders, and texture arrays for cloth.
import * as THREE from '../vendor/three.module.min.js';

const ROOT = 'assets/cast/';

function solid(r, g, b, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t;
}

export class Textures {
  constructor(assets, q = {}) {
    this.assets = assets; this.q = q; this.cache = new Map(); this.pending = new Set();
    this.flat = { white: solid(255, 255, 255), black: solid(0, 0, 0), normal: solid(128, 128, 255), grey: solid(128, 128, 128), mask: solid(255, 128, 128), clear: solid(0, 0, 0, 0) };
    this.hasDOM = typeof document !== 'undefined' || typeof createImageBitmap !== 'undefined';
  }
  /** Returns a uniform whose value is replaced once the texture arrives. */
  slot(path, o = {}) {
    const key = path + (o.srgb ? ':s' : '') + (o.repeat ? ':r' : '');
    let e = this.cache.get(key);
    if (!e) {
      e = { u: { value: this.flat[o.fill || 'white'] } };
      e.p = this.hasDOM && this.assets ? this.assets.texture(ROOT + path, { srgb: !!o.srgb, repeat: !!o.repeat, aniso: o.aniso ?? 4 }).then(t => { e.u.value = t; e.tex = t; return t; }).catch(err => { console.warn('cast texture', path, err); }) : Promise.resolve();
      this.cache.set(key, e); this.track(e.p);
    }
    return e.u;
  }
  track(p) { this.pending.add(p); p.finally(() => this.pending.delete(p)); return p; }
  ready() { return Promise.all([...this.pending]); }
  dispose() { for (const t of Object.values(this.flat)) t.dispose(); for (const a of this.arrays || []) a.tex.dispose(); }
}

function canvas2d(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

/** A fixed-size array texture whose layers stream in on demand. */
export class TexArray {
  constructor(T, size, layers, fill, o = {}) {
    this.T = T; this.size = size; this.layers = layers; this.o = o; this.map = new Map(); this.next = 1; this.used = [];
    this.data = new Uint8Array(size * size * 4 * layers);
    const px = new Uint32Array(this.data.buffer); px.fill(((fill[3] << 24) | (fill[2] << 16) | (fill[1] << 8) | fill[0]) >>> 0);
    const t = this.tex = new THREE.DataArrayTexture(this.data, size, size, layers);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.needsUpdate = true;
    this.u = { value: t }; (T.arrays ||= []).push(this); this.clock = 0;
  }
  /** Layer index for an image; layer 0 is the neutral fill. */
  layer(path) {
    if (!path) return 0;
    let e = this.map.get(path);
    if (e) { e.t = ++this.clock; return e.i; }
    let i;
    if (this.next < this.layers) i = this.next++;
    else { let old = null; for (const [k, v] of this.map) if (!v.pin && (!old || v.t < old[1].t)) old = [k, v]; if (!old) return 0; this.map.delete(old[0]); i = old[1].i; }
    e = { i, t: ++this.clock, pin: 0 }; this.map.set(path, e);
    e.p = this.T.track(this.load(path, e));
    return i;
  }
  async load(path, e) {
    if (!this.T.hasDOM || !this.T.assets) return;
    try {
      const img = await this.T.assets.texture(ROOT + path, {});
      const im = img.image, S = this.size, c = this.cv ||= canvas2d(S, S), g = c.getContext('2d', { willReadFrequently: true });
      // Images are stored as two stacked halves when they carry a fourth channel: colour on top, mask below.
      const split = im.height === im.width * 2;
      g.setTransform(1, 0, 0, -1, 0, S); g.drawImage(im, 0, 0, im.width, split ? im.width : im.height, 0, 0, S, S);
      const d = g.getImageData(0, 0, S, S).data;
      if (split) { g.drawImage(im, 0, im.width, im.width, im.width, 0, 0, S, S); const a = g.getImageData(0, 0, S, S).data; for (let i = 0; i < d.length; i += 4) d[i + 3] = a[i]; }
      else for (let i = 3; i < d.length; i += 4) d[i] = this.o.alpha ?? 0;
      this.data.set(d, e.i * S * S * 4);
      this.tex.addLayerUpdate?.(e.i); this.dirty = true;
      if (!this.flush) this.flush = Promise.resolve().then(() => { this.flush = null; this.tex.needsUpdate = true; });
      img.dispose();
    } catch (err) { console.warn('cast layer', path, err); }
  }
}

/** A fixed set of layers in one array texture, so a material spends a single sampler on them. */
export function layerSet(T, paths, size, fills, o = {}) {
  const A = new TexArray(T, size, paths.length + 1, [0, 0, 0, 0], o);
  const px = new Uint32Array(A.data.buffer), n = size * size;
  paths.forEach((p, i) => {
    const f = fills[i] || [0, 0, 0, 0];
    px.fill(((f[3] << 24) | (f[2] << 16) | (f[1] << 8) | f[0]) >>> 0, (i + 1) * n, (i + 2) * n);
    A.layer(p); A.map.get(p).pin = 1;
  });
  return A.u;
}

export function headLayers(T, detail) {
  return (T.head ||= layerSet(T, [0, 1, 2, 3, 4, 5].map(i => `skin/h${i}.webp`), detail >= 2 ? 1024 : detail >= 1 ? 512 : 128, [[255, 140, 128, 128], [128, 128, 0, 0]]));
}
export function poreLayer(T, detail) { return (T.pore ||= layerSet(T, ['skin/pores.webp'], detail >= 1 ? 256 : 16, [[128, 128, 128, 0]], { repeat: true })); }
