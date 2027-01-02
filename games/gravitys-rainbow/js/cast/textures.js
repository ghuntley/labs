// Textures of the cast. Four-channel maps ship as colour stacked over a grey mask and are joined here.
import * as THREE from '../gfx/three.js';
import * as A from '../gfx/assets.js';

const ROOT = 'cast/';
const hasDOM = typeof createImageBitmap !== 'undefined' && (typeof document !== 'undefined' || typeof OffscreenCanvas !== 'undefined');

export function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function setup(t, repeat, aniso) {
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.flipY = false; t.needsUpdate = true; t.colorSpace = THREE.NoColorSpace;
  return t;
}

const canvas2d = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

/** Joins `count` stacked tiles of an image into RGBA layers of `size` pixels. */
async function layers(path, count, size, alpha = 0) {
  const im = await A.bitmap(ROOT + path), w = im.width, th = im.height / count, split = th > w * 1.5, sh = split ? th / 2 : th;
  const S = size || w, c = canvas2d(S, S), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
  const out = new Uint8Array(S * S * 4 * count);
  for (let i = 0; i < count; i++) {
    g.drawImage(im, 0, i * th, w, sh, 0, 0, S, S);
    const d = g.getImageData(0, 0, S, S).data, o = i * S * S * 4;
    out.set(d, o);
    if (split) { g.drawImage(im, 0, i * th + sh, w, sh, 0, 0, S, S); const a = g.getImageData(0, 0, S, S).data; for (let j = 0; j < S * S; j++) out[o + j * 4 + 3] = a[j * 4]; }
    else for (let j = 0; j < S * S; j++) out[o + j * 4 + 3] = alpha;
  }
  im.close();
  return { data: out, S };
}

const fill = (n, f) => { const d = new Uint8Array(n * 4); for (let i = 0; i < d.length; i += 4) d.set(f, i); return d; };

export function arrayTexture(data, S, n, repeat, aniso = 4) {
  const t = new THREE.DataArrayTexture(data, S, S, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  return setup(t, repeat, aniso);
}

const OPTS = {
  'crowd.webp': { fill: [159, 0, 0] },
  'skin/eye.webp': { fill: [128, 128, 0] }, 'skin/lash.webp': { fill: [0, 0, 0] }, 'skin/mouth.webp': { srgb: true, fill: [200, 190, 180] },
  'skin/head0.webp': { fill: [115, 0, 0] }, 'skin/head1.webp': { fill: [106, 106, 106] }, 'skin/wrinkle.webp': { fill: [0, 0, 0] },
  'skin/hands.webp': { fill: [204, 40, 0] }, 'skin/hands_n.webp': { fill: [128, 128, 255] },
};
function optsOf(path) {
  if (OPTS[path]) return OPTS[path];
  if (path.startsWith('hair/')) return { fill: [128, 128, 128, 0] };
  if (path.endsWith('_n.webp')) return { fill: [128, 128, 255] };
  if (path.endsWith('_m.webp')) return { fill: [230, 140, 0] };
  return { srgb: true, fill: [190, 150, 130] };
}

export class Textures {
  constructor(q, tier) { this.q = q; this.tier = tier; this.cache = new Map(); this.jobs = new Map(); this.flat = {}; this.epoch = 0; this.keep = new Set(); }

  blank(path) {
    const o = optsOf(path), key = o.fill.join() + !!o.srgb;
    return (this.flat[key] ||= solid(o.fill[0], o.fill[1], o.fill[2], o.fill[3] ?? 255, !!o.srgb));
  }
  cap(path) {
    const t = this.tier;
    if (path.startsWith('hair/')) return t.hair;
    if (path.startsWith('face/')) return path.includes('_') ? Math.max(128, Math.min(1024, t.face)) : t.face;
    if (path === 'crowd.webp') return t.skin === 0 ? 512 : t.skin === 1 ? 1024 : 0;
    return t.skin === 0 ? 128 : t.skin === 1 ? 512 : 0;
  }
  load(path) {
    if (!path) return Promise.resolve();
    if (!this.jobs.has(path)) {
      const o = optsOf(path);
      this.jobs.set(path, !hasDOM ? Promise.resolve() : A.texture(ROOT + path, { srgb: !!o.srgb, repeat: false, max: this.cap(path), aniso: Math.min(8, this.q.aniso || 1) })
        .then(t => { if (this.dead) { t.dispose(); return; } t.userData.epoch = this.epoch; this.cache.set(path, t); })
        .catch(e => console.warn('cast texture', path, e.message)));
    }
    const t = this.cache.get(path); if (t) t.userData.epoch = this.epoch;
    return this.jobs.get(path);
  }
  get(path) { const t = this.cache.get(path); if (t) { t.userData.epoch = this.epoch; return t; } return this.blank(path); }

  /** A tiling four-channel map. */
  async tile(path, size, f) {
    if (this.cache.has(path)) return this.cache.get(path);
    let t;
    try {
      if (!hasDOM) throw 0;
      const { data, S } = await layers(path, 1, size);
      t = setup(new THREE.DataTexture(data, S, S), true, Math.min(4, this.q.aniso || 1));
    } catch (e) { if (e) console.warn('cast texture', path, e.message); t = solid(...f); }
    this.cache.set(path, t); this.keep.add(path); return t;
  }
  /** A strip of `count` stacked tiles as one array texture. */
  async strip(path, count, size, f) {
    if (this.cache.has(path)) return this.cache.get(path);
    let t;
    try {
      if (!hasDOM) throw 0;
      const { data, S } = await layers(path, count, size);
      t = arrayTexture(data, S, count, true, Math.min(4, this.q.aniso || 1));
    } catch (e) { if (e) console.warn('cast texture', path, e.message); t = arrayTexture(fill(count * 4, f), 2, count, true, 1); }
    this.cache.set(path, t); this.keep.add(path); return t;
  }
  /** RGBA pixels of one garment map. */
  pixels(path, size) {
    const key = path + '@' + size;
    if (!this.jobs.has(key)) this.jobs.set(key, !hasDOM ? Promise.resolve(null) : layers(path, 1, size, 0).then(r => r.data).catch(e => { console.warn('cast texture', path, e.message); return null; }));
    return this.jobs.get(key);
  }

  /** Frees per-character textures nobody has asked for since the last trim. */
  trim(live) {
    this.epoch++;
    for (const [k, t] of this.cache) {
      if (this.keep.has(k) || k.startsWith('skin/') || live.has(k) || t.userData.epoch >= this.epoch - 1) continue;
      t.image?.close?.(); t.dispose(); this.cache.delete(k); this.jobs.delete(k);
    }
    for (const k of [...this.jobs.keys()]) if (k.includes('@')) this.jobs.delete(k);
  }
  dispose() {
    this.dead = true;
    for (const t of this.cache.values()) { t.image?.close?.(); t.dispose(); }
    for (const k in this.flat) this.flat[k].dispose();
    this.cache.clear(); this.jobs.clear();
  }
}
