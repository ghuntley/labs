// Loads library textures, shrinking them for smaller tiers, and tracks what is still on its way.
import * as THREE from '../../vendor/three.js';

export function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

export class Textures {
  constructor(assets, renderer) {
    this.assets = assets; this.renderer = renderer; this.cache = new Map(); this.pending = new Set(); this.aniso = 4; this.epoch = 0;
  }
  track(p) { const q = Promise.resolve(p).catch(e => console.warn('render:', e?.message || e)).finally(() => this.pending.delete(q)); this.pending.add(q); return q; }
  async ready() { while (this.pending.size) await Promise.all([...this.pending]); }

  // o: { srgb, repeat = true, max, flipY = true, pin, mips = true }
  load(path, o = {}) {
    const key = `${path}|${o.max || 0}|${o.srgb ? 1 : 0}|${o.flipY === false ? 0 : 1}|${o.repeat === false ? 0 : 1}`;
    let e = this.cache.get(key);
    if (e) { e.used = this.epoch; return e.p; }
    e = { used: this.epoch, pin: !!o.pin, tex: null, path };
    e.p = this.fetch(path, o).then(t => (e.tex = t));
    this.cache.set(key, e);
    e.p.catch(() => this.cache.delete(key));
    this.track(e.p);
    return e.p;
  }
  async fetch(path, o) {
    const buf = await this.assets.buffer(path);
    this.assets.forget?.(k => k === path);
    const type = path.endsWith('.png') ? 'image/png' : path.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
    const blob = new Blob([buf], { type });
    let img = await decode(blob);
    const max = o.max || 0, big = Math.max(img.width, img.height);
    if (max && big > max) {
      const k = max / big, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
      img.close?.(); img = c;
    }
    const t = new THREE.Texture(img);
    t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (o.repeat !== false) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.flipY = o.flipY !== false;
    t.anisotropy = Math.min(this.aniso, this.renderer.capabilities.getMaxAnisotropy());
    if (o.mips === false) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    t.userData.shared = true; t.name = path; t.needsUpdate = true;
    return t;
  }
  touch(t) { for (const e of this.cache.values()) if (e.tex === t) e.used = this.epoch; }
  // Frees textures not used in the last `keep` epochs.
  trim(keep = 1, inUse = new Set()) {
    let n = 0;
    for (const [k, e] of this.cache) if (!e.pin && e.tex && e.used < this.epoch - keep && !inUse.has(e.tex)) { e.tex.dispose(); this.cache.delete(k); n++; }
    return n;
  }
  dispose() { for (const e of this.cache.values()) e.tex?.dispose(); this.cache.clear(); }
}

async function decode(blob) {
  const url = URL.createObjectURL(blob), img = new Image();
  img.decoding = 'async'; img.src = url;
  try { await img.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  return img;
}
