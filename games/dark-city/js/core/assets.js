// Loading for everything under assets/. Paths are relative to assets/, e.g. 'props/chair.glb'.
import * as THREE from '../vendor/three.js';

const REV = 'e9c5d37a';
const BASE = new URL('../../assets/', import.meta.url).href;
export const url = path => `${BASE}${path}?v=${REV}`;

const cache = new Map();
export const loading = { pending: 0, done: 0, failed: [] };
export const limits = { maxTexture: 0, anisotropy: 4 };

export function once(key, make) {
  let p = cache.get(key);
  if (!p) {
    loading.pending++;
    p = Promise.resolve().then(make).then(v => { loading.pending--; loading.done++; return v; },
      e => { loading.pending--; loading.failed.push(key); cache.delete(key); throw e; });
    cache.set(key, p);
  }
  return p;
}
export const forget = key => cache.delete(key);
export const keys = prefix => [...cache.keys()].filter(k => k.startsWith(prefix));

export async function bytes(path) {
  let err;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url(path));
      if (r.status === 404) throw Object.assign(new Error(`Missing ${path}`), { fatal: true });
      if (!r.ok) throw new Error(`Could not load ${path} (${r.status})`);
      return await r.arrayBuffer();
    } catch (e) { err = e; if (e.fatal) break; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
  }
  throw err;
}
export const json = async path => JSON.parse(new TextDecoder().decode(await bytes(path)));

// gzip(magic[4] | u32 header length | JSON header | binary views), written by tests/dark-city/tools/pack.py.
const TYPES = { f32: Float32Array, i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array, u32: Uint32Array };
export async function unpack(buf) {
  const h = new Uint8Array(buf, 0, 2);
  if (h[0] === 0x1f && h[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const n = new DataView(buf).getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  meta.v = {};
  for (const k in meta.views || {}) { const [t, o, c] = meta.views[k]; meta.v[k] = new TYPES[t](buf, 8 + n + o, c); }
  return meta;
}
export const pack = path => once(path, async () => unpack(await bytes(path)));

const ua = globalThis.navigator?.userAgent || '';
const safari = /safari/i.test(ua) && !/chrome|android|crios|fxios/i.test(ua) ? +(ua.match(/Version\/(\d+)/)?.[1] || 0) : 99;
const bitmaps = typeof createImageBitmap === 'function' && safari >= 17;

// Decodes an image (path, Blob or bytes) into a texture.
export async function texture(src, { srgb = true, repeat = false, flip = true, mips = true, max = 0 } = {}) {
  max = max || limits.maxTexture;
  let blob = src;
  if (typeof src === 'string') blob = new Blob([await bytes(src)], { type: src.endsWith('.png') ? 'image/png' : /\.jpe?g$/.test(src) ? 'image/jpeg' : 'image/webp' });
  else if (!(src instanceof Blob)) blob = new Blob([src], { type: 'image/webp' });
  let img = null, t;
  if (bitmaps) {
    try {
      const o = { imageOrientation: flip ? 'flipY' : 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      img = await createImageBitmap(blob, o);
      const k = max ? max / Math.max(img.width, img.height) : 1;
      if (k < 1) {
        const s = await createImageBitmap(img, { resizeWidth: Math.max(1, Math.round(img.width * k)), resizeHeight: Math.max(1, Math.round(img.height * k)), resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        img.close(); img = s;
      }
      t = new THREE.Texture(img); t.flipY = false;
    } catch { img = null; }
  }
  if (!img) {
    img = new Image(); const u = URL.createObjectURL(blob); img.src = u;
    try { await img.decode(); } finally { URL.revokeObjectURL(u); }
    const k = max ? max / Math.max(img.width, img.height) : 1;
    if (k < 1) { const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img = c; }
    t = new THREE.Texture(img); t.flipY = flip;
  }
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = mips; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  t.anisotropy = limits.anisotropy; t.needsUpdate = true;
  return t;
}
export const tex = (path, o = {}) => once(`t:${path}:${o.srgb ?? true}:${!!o.repeat}:${o.max || 0}`, () => texture(path, o));

let loader;
// Parsed glTF. The returned scene is shared; clone before placing.
export function gltf(path) {
  return once(path, async () => {
    loader ||= Promise.all([import('../vendor/GLTFLoader.js'), import('../vendor/meshopt_decoder.module.js')]).then(([g, m]) => {
      const l = new g.GLTFLoader(); l.setMeshoptDecoder(m.MeshoptDecoder); return l;
    });
    const [l, buf] = await Promise.all([loader, bytes(path)]);
    return l.parseAsync(buf, '');
  });
}

export function release(t) {
  if (!t) return;
  t.dispose();
  if (t.image?.close) t.image.close();
}
// Frees every cached asset whose key starts with prefix.
export function drop(prefix) {
  for (const k of keys(prefix)) {
    cache.get(k).then(v => {
      if (v?.isTexture) release(v);
      else if (v?.scene) v.scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const x in m) if (m[x]?.isTexture) release(m[x]); m.dispose(); } });
      else v?.dispose?.();
    }).catch(() => {});
    cache.delete(k);
  }
}
