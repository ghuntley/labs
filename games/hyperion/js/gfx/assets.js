// Cached loading of packed meshes and textures.
import * as THREE from './three.js';
import { inflate, decode } from '../pack.js';

const REV = 'd76f42f6'; // set by tests/hyperion/stamp.mjs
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
export function tex(name, { srgb = true, repeat = true, flip = true, clampV = false } = {}) {
  return once('t:' + name, async () => {
    let im = await image(name);
    if (cfg.half && im.width >= 1024) {
      const c = document.createElement('canvas'); c.width = im.width >> 1; c.height = im.height >> 1;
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
// Release cached packs and textures.
export function forget(...names) {
  for (const n of names) {
    const t = cache.get('t:' + n); if (t) { t.then(x => x.dispose(), () => {}); cache.delete('t:' + n); }
    cache.delete('p:' + n);
  }
}
