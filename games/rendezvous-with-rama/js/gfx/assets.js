// Loads the packed Blender models and textures under assets/.
import * as THREE from './three.js';

const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '3ecfc206'; // content hash, written by tests/rendezvous-with-rama/stamp.mjs
export const assetUrl = n => `${BASE}${n}?v=${REV}`;
export const loading = { asked: 0, got: 0, onStep: null };
const cfg = { aniso: 4, texScale: 1, lean: false };
export const configure = o => Object.assign(cfg, o);

async function fetchBuf(n) {
  loading.asked++;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(assetUrl(n)); if (!r.ok) throw new Error(`${n}: ${r.status}`); return await r.arrayBuffer(); }
      catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
    }
  } finally { loading.got++; loading.onStep?.(loading.got / loading.asked); }
}
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

export async function unpack(buf) {
  const raw = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
  const dv = new DataView(raw);
  if (dv.getUint32(0) !== 0x524d4131) throw new Error('bad pack');
  const n = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 8, n))), off = 8 + n;
  const get = (T, [o, len]) => new T(raw, off + o, len);
  return { head, u8: r => get(Uint8Array, r), i8: r => get(Int8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r) };
}
export const fetchAsset = fetchBuf;
export const pack = n => once('p:' + n, async () => unpack(await fetchBuf(n)));

const OPTS = flip => ({ premultiplyAlpha: 'none', colorSpaceConversion: 'none', imageOrientation: flip ? 'flipY' : 'none' });
const canvas2d = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function image(blob) {
  return new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('image')); }; i.src = u; });
}
// Some WebKit versions ignore or reject the flip option, so ask once.
let flips = null;
function canFlip() {
  return flips ||= (async () => {
    try {
      const c = canvas2d(1, 2), x = c.getContext('2d'); x.fillStyle = '#f00'; x.fillRect(0, 0, 1, 1); x.fillStyle = '#00f'; x.fillRect(0, 1, 1, 1);
      const blob = await new Promise(r => c.toBlob(r));
      const bm = await createImageBitmap(blob, OPTS(true)); x.clearRect(0, 0, 1, 2); x.drawImage(bm, 0, 0); bm.close?.();
      return x.getImageData(0, 0, 1, 1).data[2] > 128;
    } catch { return false; }
  })();
}

export function tex(n, { srgb = true, repeat = true, flip = true, big = false, sky = false, lean = false } = {}) {
  return once('t:' + n, async () => {
    const blob = new Blob([await fetchBuf(n)], { type: 'image/webp' });
    const native = await canFlip();
    let img = native ? await createImageBitmap(blob, OPTS(flip)) : await image(blob); const flipUp = !native && flip;
    const half = cfg.lean && (sky && img.width > 2048 || lean); // the widest backdrops and sheets are halved on phones
    if (half || cfg.texScale < 1 && img.width >= 1024 && !big || cfg.texScale < 0.5 && img.width >= 512) {
      const k = big ? Math.max(0.5, Math.min(cfg.texScale, half ? 0.5 : 1)) : cfg.texScale, w = Math.round(img.width * k), h = Math.round(img.height * k);
      const c = canvas2d(w, h), x = c.getContext('2d');
      if (x) { x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close?.(); img = c; }
    }
    const t = new THREE.Texture(img);
    t.flipY = flipUp; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = cfg.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    // Phones run out of memory long before they run out of speed: keep only the copy on the GPU.
    if (cfg.lean) t.onUpdate = () => { const i = t.image; t.onUpdate = null; if (i.close) i.close(); else if (i.getContext) i.width = i.height = 0; };
    return t;
  });
}
// Let go of a texture loaded for one scene.
export function dropTex(n) {
  const p = cache.get('t:' + n); if (!p) return; cache.delete('t:' + n);
  p.then(t => { t.dispose(); t.image?.close?.(); }).catch(() => {});
}
export const dropPack = n => cache.delete('p:' + n);
export const data = (n, o = {}) => tex(n, { srgb: false, ...o });
export const anisotropy = () => cfg.aniso;

// Raw RGBA bytes of an image, top row first, optionally resampled.
export async function pixels(n, size = 0) {
  const blob = new Blob([await fetchBuf(n)], { type: 'image/webp' });
  let img;
  try { img = await createImageBitmap(blob, OPTS(false)); } catch { img = await image(blob); }
  const w = size || img.width, h = size ? Math.round(img.height * size / img.width) : img.height;
  const c = canvas2d(w, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close?.();
  const d = x.getImageData(0, 0, w, h).data; c.width = c.height = 0;
  return { d, w, h };
}

const srgbToLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LUT = Float32Array.from({ length: 256 }, (_, i) => srgbToLin(i / 255));

// Decode one packed model into BufferGeometries, split by surface class.
function decode(pk, M) {
  const parts = M.parts.map(p => {
    const n = p.n, q = pk.u16(p.p), qn = pk.i8(p.nr), c = pk.u8(p.c), m = pk.u8(p.m), idx = p.big ? pk.u32(p.i) : pk.u16(p.i);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), mat = new Float32Array(n * 4), ex = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        pos[i * 3 + k] = M.lo[k] + q[k * n + i] / 65535 * M.ext[k] - p.pivot[k];
        nor[i * 3 + k] = qn[k * n + i] / 127; col[i * 3 + k] = LUT[c[i * 4 + k]];
      }
      mat[i * 4] = m[i * 4] / 255; mat[i * 4 + 1] = m[i * 4 + 1] / 255; mat[i * 4 + 2] = m[i * 4 + 2] / 25; mat[i * 4 + 3] = m[i * 4 + 3];
      ex[i * 2] = c[i * 4 + 3] / 255;
    }
    let edge = null;
    if (p.e) { // distance to up to four bounding creases, in units of 64 reaches; aEx.y carries the reach
      const e = pk.u16(p.e); edge = new Uint16Array(n * 4);
      for (let i = 0; i < n; i++) { for (let c4 = 0; c4 < 4; c4++) edge[i * 4 + c4] = e[c4 * n + i]; ex[i * 2 + 1] = M.reach; }
    }
    let uv = null;
    if (p.uv) { const u = pk.u16(p.uv); uv = new Float32Array(n * 2); for (let i = 0; i < n; i++) { uv[i * 2] = u[i] / 65535; uv[i * 2 + 1] = u[n + i] / 65535; } }
    const groups = {};
    for (let i = 0; i < idx.length; i += 3) {
      const s = m[idx[i] * 4 + 3], g = s === 8 ? 'film' : s === 9 ? 'holo' : 'solid';
      (groups[g] ||= []).push(idx[i], idx[i + 1], idx[i + 2]);
    }
    const geos = {};
    const A = { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 3), color: new THREE.BufferAttribute(col, 3), aMat: new THREE.BufferAttribute(mat, 4), aEx: new THREE.BufferAttribute(ex, 2) };
    if (uv) A.uv = new THREE.BufferAttribute(uv, 2);
    if (edge) A.aEdge = new THREE.BufferAttribute(edge, 4, true);
    for (const g in groups) {
      const geo = new THREE.BufferGeometry();
      for (const k in A) geo.setAttribute(k, A[k]);
      geo.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(groups[g]) : Uint16Array.from(groups[g]), 1));
      geo.computeBoundingSphere(); geo.computeBoundingBox(); geos[g] = geo;
    }
    return { name: p.name, pivot: p.pivot, parent: p.parent, geos, raw: { pos, nor, col, mat, ex, idx, edge } };
  });
  return { parts, marks: M.marks, lo: M.lo, ext: M.ext, reach: M.reach || 0.05 };
}
export const models = {};
export function loadModels(file) {
  return once('m:' + file, async () => {
    const pk = await pack(file);
    for (const k in pk.head.models) models[(file.startsWith('room_') ? 'room:' : '') + k] = decode(pk, pk.head.models[k]);
    return models;
  });
}
export function dropModels(file) {
  if (!cache.has('m:' + file)) return;
  cache.get('m:' + file).then(() => { for (const k in models) if (k === 'room:' + file.slice(5, -4)) { for (const p of models[k].parts) for (const g of Object.values(p.geos)) g.dispose(); delete models[k]; } }).catch(() => {});
  cache.delete('m:' + file); cache.delete('p:' + file);
}
