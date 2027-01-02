// Texture loading for the library, capped to the tier's size and released between chapters.
import * as THREE from '../vendor/three.module.min.js';

const ROOT = new URL('../', import.meta.url);
export const cfg = { aniso: 4, cap: 1024, assets: null };
const cache = new Map(), live = new Map(), pending = new Set();
let epoch = 0;

export const url = p => (cfg.assets?.url ? cfg.assets.url(p) : new URL(p, ROOT).href);
export function track(p) { const q = Promise.resolve(p).catch(e => console.warn('gfx:', e?.message || e)).finally(() => pending.delete(q)); pending.add(q); return q; }
export async function settled() { for (let i = 0; i < 8 && pending.size; i++) await Promise.all([...pending]); }
export const busy = () => pending.size;

async function blob(path) {
  if (cfg.assets?.buffer) {
    const b = await cfg.assets.buffer(path);
    cfg.assets.release?.('b:' + path);
    return new Blob([b], { type: path.endsWith('.webp') ? 'image/webp' : path.endsWith('.png') ? 'image/png' : 'image/jpeg' });
  }
  const r = await fetch(url(path)); if (!r.ok) throw new Error(`${r.status} ${path}`); return r.blob();
}

function viaImage(b) {
  return new Promise((res, rej) => { const u = URL.createObjectURL(b), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image failed')); }; im.src = u; });
}

// Decodes an image, shrinking it so its width is at most `cap`.
export async function image(path, cap = 0) {
  const b = await blob(path);
  if (typeof createImageBitmap !== 'function') return viaImage(b);
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img;
  try { img = await createImageBitmap(b, o); } catch { try { img = await createImageBitmap(b); } catch { return viaImage(b); } }
  if (cap && img.width > cap) {
    const w = cap, h = Math.max(1, Math.round(img.height * cap / img.width));
    let small = null;
    try { small = await createImageBitmap(img, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); } catch { /* canvas below */ }
    if (!small || small.width !== w) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h); small = c;
    }
    img.close?.(); img = small;
  }
  return img;
}

// Images keep row 0 at v = 0 (flipY off), like glTF.
export function texture(path, o = {}) {
  const key = path + (o.srgb ? '#s' : '');
  let e = cache.get(key);
  if (e) { e.at = epoch; return e.p; }
  e = { at: epoch, keep: !!o.keep, t: null };
  e.p = image(path, o.cap ?? cfg.cap).then(img => {
    const t = new THREE.Texture(img);
    t.flipY = false; t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    if (o.wrapS) t.wrapS = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
    t.anisotropy = o.aniso ?? cfg.aniso; t.needsUpdate = true; t.name = path;
    e.t = t; live.set(t, e); return t;
  });
  e.p.catch(() => cache.delete(key));
  cache.set(key, e); track(e.p);
  return e.p;
}
export function touch(t) { const e = live.get(t); if (e) e.at = epoch; return t; }
// Frees GPU memory of textures unused for `keep` rounds. three.js uploads them again if needed.
export function trimTextures(keep = 1) {
  epoch++;
  for (const e of cache.values()) if (!e.keep && e.t && epoch - e.at > keep && !e.freed) { e.t.dispose(); e.freed = true; } else if (e.freed && epoch - e.at <= keep) e.freed = false;
}

export function solid(r, g, b, a = 255, srgb = false) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

// Reads an image into RGBA bytes at size x size.
let reader;
export function pixels(img, size) {
  if (!reader || reader.canvas.width !== size) { const c = document.createElement('canvas'); c.width = c.height = size; reader = c.getContext('2d', { willReadFrequently: true }); }
  reader.clearRect(0, 0, size, size); reader.drawImage(img, 0, 0, size, size);
  return reader.getImageData(0, 0, size, size).data;
}
