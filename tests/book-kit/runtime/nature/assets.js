// Asset lookup for the nature module. Everything is optional: a missing manifest or file yields null.
import * as THREE from '../three.js';
import * as core from '../core/assets.js';
import { readPack } from '../core/pack.js';

export async function createAssets(engine, base = 'nature/') {
  if (!base.endsWith('/')) base += '/';
  const canFetch = typeof fetch === 'function' && (typeof location !== 'undefined' || /^https?:/.test(base) || /^https?:/.test(core.config.base));
  let items = {}, groups = {};
  if (canFetch && base !== 'none/') {
    try {
      const r = await fetch(core.url(base + 'manifest.bin'));
      if (r.ok) { const p = await readPack(await r.arrayBuffer()); items = p.meta.items || {}; groups = p.meta.groups || {}; }
    } catch (e) { /* no installed assets: procedural stand-ins */ }
  }
  const cache = new Map(), owned = new Set();
  const once = (k, f) => { if (!cache.has(k)) cache.set(k, Promise.resolve().then(f).catch(e => { console.warn('nature: ' + e.message); return null; })); return cache.get(k); };
  const A = {
    base, items, groups, bytes: 0,
    has: id => !!items[id],
    info: id => items[id] || null,
    list: kind => Object.keys(items).filter(k => !kind || items[k].kind === kind),
    path: rel => base + rel,
    pack: rel => once('p:' + rel, () => core.pack(base + rel)),
    tex: (rel, o = {}) => once(`t:${rel}:${o.srgb}:${o.max}`, () => core.texture(base + rel, o)),
    // RGBA bytes of an image, resized to size x size (or kept).
    pixels: (rel, size) => once(`x:${rel}:${size}`, async () => pixelsOf(await core.image(base + rel, 4096), size)),
    own(t) { owned.add(t); return t; },
    trim() { for (const k of [...cache.keys()]) if (k.startsWith('x:')) cache.delete(k); },
    dispose() { for (const t of owned) t.dispose?.(); owned.clear(); cache.clear(); },
  };
  return A;
}

export function pixelsOf(img, size, close = true) {
  const w = size || img.width, h = size || img.height;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
  if (close) img.close?.();
  return { w, h, data: g.getImageData(0, 0, w, h).data };
}

export function arrayTex(data, w, h, n, { srgb = false, repeat = true, mips = true, aniso = 4 } = {}) {
  const t = new THREE.DataArrayTexture(data, w, h, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.generateMipmaps = mips; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// Ground layer pixels from nature's own set, else from the surface module.
export async function groundPixels(engine, A, id, size) {
  const info = A.info(id);
  if (info && info.kind === 'ground') {
    const [a, n, h] = await Promise.all(['a', 'n', 'h'].map(k => A.pixels(`tex/${id}_${k}.webp`, size)));
    if (a && n && h) return { info, a: a.data, n: n.data, h: h.data };
  }
  const S = engine.services.surface;
  if (S?.textures && typeof document !== 'undefined') {
    try {
      await S.load?.([id]);
      const t = S.textures(id);
      if (t?.a?.image) {
        const keep = x => (x?.image ? pixelsOf(x.image, size, false).data : null);
        const si = t.info || S.info?.(id) || {};
        return { info: { ...si, surface: si.impact || 'dirt' }, a: keep(t.a), n: keep(t.n), h: keep(t.h) };
      }
    } catch (e) { /* fall through */ }
  }
  return null;
}
