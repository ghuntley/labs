import * as THREE from './three.js';
import { gunzip, unpack } from '../pack.js';

const base = new URL('../../assets/', import.meta.url);
const REV = 'd6e81e32'; // set by tests/electric-sheep/stamp.mjs
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

const cache = new Map();
export let aniso = 4;
export const setAniso = a => { aniso = a; };
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };
export const cached = once;
export const forget = k => cache.delete(k);

export const pack = name => once('p:' + name, async () => {
  const r = await fetch(assetUrl(name + '.bin'));
  if (!r.ok) throw new Error('missing ' + name);
  return unpack(await gunzip(await r.arrayBuffer()));
});

const loader = new THREE.TextureLoader();
export const tex = (name, { srgb = true, repeat = false, mips = true, flip = true } = {}) => once('t:' + name, () => new Promise((res, rej) => loader.load(assetUrl(name), t => {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.flipY = flip;
  if (!mips) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  res(t);
}, undefined, () => rej(new Error('missing ' + name)))));

// Free large textures that are no longer on screen.
export function evict(prefix, keep = []) {
  for (const [k, p] of cache) {
    if (!k.startsWith('t:' + prefix) || keep.some(n => k.startsWith('t:' + n))) continue;
    cache.delete(k); p.then(t => { t.dispose(); if (t.image instanceof HTMLCanvasElement) t.image.width = t.image.height = 0; }, () => {});
  }
}
