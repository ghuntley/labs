// Cached loading of packed meshes and textures.
import * as THREE from './three.js';
import { inflate, decode } from '../pack.js';

const REV = '1750cabd'; // set by tests/tomb-of-annihilation/stamp.mjs
const base = new URL('../../assets/', import.meta.url);
export const assetUrl = name => new URL(`${name}?v=${REV}`, base).href;

const cache = new Map();
export const cfg = { aniso: 4, half: false };
export function once(k, f) {
  if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
}
// A dropped or stalled connection is tried again before the place gives up.
const STALL_MS = 30000, TRIES = 3;
async function retry(name, attempt) {
  for (let i = 0; ; i++) {
    try { return await attempt(i ? assetUrl(name) + '&try=' + i : assetUrl(name)); }
    catch (e) { if (e.final || i >= TRIES - 1) throw new Error(`Could not load ${name}`); await new Promise(r => setTimeout(r, 400 * (i + 1))); }
  }
}
export const bytes = name => retry(name, async url => {
  const ctl = new AbortController(); let timer;
  const alive = () => { clearTimeout(timer); timer = setTimeout(() => ctl.abort(), STALL_MS); };
  alive();
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) throw Object.assign(new Error(name), { final: r.status === 404 });
    if (!r.body?.getReader) return await r.arrayBuffer();
    const rd = r.body.getReader(), parts = []; let n = 0;
    for (;;) { alive(); const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; }
    const out = new Uint8Array(n); n = 0; for (const p of parts) { out.set(p, n); n += p.length; }
    return out.buffer;
  } finally { clearTimeout(timer); }
});
export const pack = name => once('p:' + name, async () => decode(await inflate(await bytes(name))));

export const image = name => retry(name, url => new Promise((res, rej) => {
  const im = new Image(); im.decoding = 'async';
  im.onload = () => res(im); im.onerror = () => rej(new Error(name));
  im.src = url;
}));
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

// Normal, roughness and height. Height fills only the upper half of alpha, which survives any decoder.
export const dataTex = (name, { repeat = true } = {}) => tex(name, { srgb: false, repeat });
