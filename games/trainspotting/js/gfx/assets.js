// Asset loading. Everything is fetched from this game's own folder.
import * as THREE from './three.js';

import { asset } from '../core/rev.js';
export const url = f => asset(f);
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };
const cache = new Map();
export const stats = { pending: 0, done: 0 };

export function once(key, make) {
  if (!cache.has(key)) {
    stats.pending++;
    const p = make().then(v => { stats.pending--; stats.done++; return v; }, e => { stats.pending--; cache.delete(key); throw e; });
    cache.set(key, p);
  }
  return cache.get(key);
}
export const forget = key => cache.delete(key);
export const cached = prefix => [...cache.keys()].filter(k => k.startsWith(prefix));

export async function bytes(f) {
  const r = await fetch(url(f));
  if (!r.ok) throw new Error(`Could not load ${f} (${r.status})`);
  return r.arrayBuffer();
}

export async function unpack(buf) {
  const head = new Uint8Array(buf, 0, 2);
  if (head[0] === 0x1f && head[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const base = 8 + n, v = {};
  for (const k in meta.views) { const [t, o, c] = meta.views[k]; v[k] = new TYPES[t](buf, base + o, c); }
  meta.v = v;
  return meta;
}
export const pack = f => once(f, async () => unpack(await bytes(f)));

export let maxAniso = 4;
export const setAniso = a => { maxAniso = a; };

// Older Safari ignores the options that flip a bitmap.
const ua = globalThis.navigator?.userAgent || '', safari = /^((?!chrome|android).)*safari/i.test(ua) ? +(ua.match(/Version\/(\d+)/)?.[1] || 0) : 99;
const bitmaps = typeof createImageBitmap === 'function' && safari >= 17;

// `max` caps the longer side, which keeps phones within their memory.
export async function texture(src, { srgb = true, repeat = false, flip = true, mips = true, max = 0 } = {}) {
  const blob = src instanceof Blob ? src : new Blob([src], { type: 'image/webp' });
  let img;
  if (bitmaps) {
    const o = { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    try {
      img = await createImageBitmap(blob, o);
      const k = max ? max / Math.max(img.width, img.height) : 1;
      if (k < 1) { const s = await createImageBitmap(img, { resizeWidth: Math.round(img.width * k), resizeHeight: Math.round(img.height * k), resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); img.close(); img = s; }
    } catch { img = null; }
  }
  let t;
  if (img) { t = new THREE.Texture(img); t.flipY = false; }
  else {
    img = new Image(); const u = URL.createObjectURL(blob); img.src = u; await img.decode(); URL.revokeObjectURL(u);
    const k = max ? max / Math.max(img.width, img.height) : 1;
    if (k < 1) { const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img = c; }
    t = new THREE.Texture(img); t.flipY = flip;
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = maxAniso; t.needsUpdate = true;
  return t;
}

// On phones and tablets a texture is kept on the graphics card alone. Its compressed bytes stay behind,
// so that one left unused can be given back and decoded again when a later scene asks for it.
const held = new Map(), deps = new WeakMap();
let gpu = null, lean = false, epoch = 0, turn = 0;
const release = img => { if (img.close) img.close(); else if (img.getContext) img.width = img.height = 0; };

// Called for each new renderer. Whatever was held for the last one is gone with it.
export function residency(renderer, on) {
  gpu = renderer; lean = on; turn++;
  for (const h of held.values()) if (h.t.image === h.stub) { h.up = false; h.busy = null; }
}
function settle(t, h) {
  if (lean) { const img = t.image; gpu.initTexture(t); t.image = h.stub; release(img); }
  h.up = true;
}
function ensure(t) {
  const h = held.get(t); if (!h) return t;
  h.at = epoch; if (h.up) return t;
  const mine = turn;
  return h.busy ||= texture(h.blob, h.o).then(n => {
    if (mine !== turn || !held.has(t)) { release(n.image); return ensure(t); }
    t.image = n.image; t.flipY = n.flipY; t.needsUpdate = true; h.busy = null; settle(t, h); return t;
  }, e => { h.busy = null; throw e; });
}
// A texture of its own that follows the same rule. `keep` holds it until it is let go.
export async function hold(src, o, keep = true) {
  if (!lean) return texture(src, o);
  const blob = new Blob([src], { type: 'image/webp' }), mine = turn, t = await texture(blob, o);
  const h = { t, blob, o, keep, at: epoch, up: false, busy: null };
  // should anything draw it while it is away, it comes back a moment later
  h.stub = { width: t.image.width, height: t.image.height, get complete() { Promise.resolve(ensure(t)).catch(() => {}); return false; } };
  held.set(t, h);
  if (mine !== turn) { release(t.image); t.image = h.stub; return ensure(t); }
  settle(t, h); return t;
}
export function letGo(t) { if (!t) return; held.delete(t); t.dispose(); release(t.image); }
export const nextScene = () => { epoch++; };
export function trimTextures(keep = 1) {
  if (!lean) return;
  for (const [t, h] of held) if (h.up && !h.keep && epoch - h.at > keep && t.image === h.stub) { t.dispose(); h.up = false; }
}
// Remembers which textures a cached thing draws with, and brings them back whenever it is asked for again.
export function draws(owner, ...list) { const l = list.filter(t => t && held.has(t)); if (l.length) deps.set(owner, l); return owner; }
export const depsOf = owner => deps.get(owner) || [];
export const resident = owner => depsOf(owner).every(t => { const h = held.get(t); if (!h) return true; h.at = epoch; return h.up; });
export const using = (key, make) => once(key, make).then(v => { const l = depsOf(v); return l.length ? Promise.all(l.map(ensure)).then(() => v) : v; });

export async function tex(f, o) {
  const key = 't:' + f + (o?.max ? '@' + o.max : '');
  const t = await once(key, async () => (lean && f.startsWith('tex/') ? hold(await bytes(f), o, !!o?.pin) : texture(await bytes(f), o)));
  return ensure(t);
}
// Decoded pixels for reading on the processor, to be given back with `done`.
export async function pixels(f, o) {
  const t = await texture(await bytes(f), o);
  return { image: t.image, flipY: t.flipY, done: () => release(t.image) };
}
