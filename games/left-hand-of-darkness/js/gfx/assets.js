// Cached loading of packed meshes and textures.
import * as THREE from './three.js';
import { inflate, decode } from '../pack.js';

const REV = '38444d89'; // set by tests/left-hand-of-darkness/stamp.mjs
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
// Decoded packs are copied out at once, so they need not be kept.
export const unpack = name => bytes(name).then(inflate).then(decode);

// Textures left idle for a few scenes give back their graphics memory. three.js uploads them again if needed.
const live = new Set(); let gen = 0;
export const touch = t => { if (t?.userData.gen !== undefined) t.userData.gen = gen; return t; };
export function sweep(keep = 3) {
  gen++;
  for (const t of live) if (gen - t.userData.gen > keep && !t.userData.idle) { t.userData.idle = true; t.dispose(); }
}
export function forget(name) { const k = 't:' + name, job = cache.get(k); if (!job) return; cache.delete(k); job.then(t => { live.delete(t); t.dispose(); if (t.image?.getContext) t.image.width = t.image.height = 0; }).catch(() => {}); }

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
    t.userData.gen = gen; t.onUpdate = () => { t.userData.idle = false; t.userData.gen = gen; }; live.add(t);
    return t;
  }).then(touch);
}
