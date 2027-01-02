// Cached loading of packed meshes and textures.
import * as THREE from './three.js';
import { inflate, decode } from '../pack.js';

const REV = '8de410b7'; // set by tests/blindsight/stamp.mjs
const base = new URL('../../assets/', import.meta.url);
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

const cache = new Map();
export const cfg = { aniso: 4, half: false };
export function once(k, f) {
  if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}
export async function bytes(name) {
  const r = await fetch(assetUrl(name));
  if (!r.ok) throw new Error(`Could not load ${name}`);
  return r.arrayBuffer();
}
export const pack = name => once('p:' + name, async () => decode(await inflate(await bytes(name))));

export function image(name) {
  return new Promise((res, rej) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => res(im); im.onerror = () => rej(new Error(`Could not load ${name}`));
    im.src = assetUrl(name);
  });
}
// Frees a cached asset so that per-scene content does not pile up.
export function release(name) {
  for (const k of ['t:' + name, 'p:' + name]) { const j = cache.get(k); if (j) { cache.delete(k); j.then(t => t?.dispose?.(), () => {}); } }
}
export function tex(name, { srgb = true, repeat = true, flip = true, clampV = false, max = 0 } = {}) {
  return once('t:' + name, async () => {
    let im = await image(name);
    let w = im.width, h = im.height;
    if (cfg.half && w >= 1024) { w >>= 1; h >>= 1; }
    while (max && Math.max(w, h) > max) { w >>= 1; h >>= 1; }
    if (w !== im.width) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im = c;
    }
    const t = new THREE.Texture(im);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (clampV) t.wrapT = THREE.ClampToEdgeWrapping;
    t.flipY = flip; t.anisotropy = cfg.aniso; t.needsUpdate = true;
    return t;
  });
}
