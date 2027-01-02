// Loads packed meshes and textures from assets/.
import * as THREE from './three.js';
const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '3117a607'; // content hash written by tests/three-body-problem/stamp.mjs
export const url = p => `${BASE}${p}?v=${REV}`;
export const progress = { asked: 0, got: 0 };
export const texOpts = { max: 1024, aniso: 4 };

export async function get(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(url(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return await r.arrayBuffer(); }
      catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 250 * (i + 1))); }
    }
  } finally { progress.got++; }
}

export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x534e4331) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const at = T => ([o, len]) => new T(buf, off + o, len);
  return { meta, buf, off, u8: at(Uint8Array), i8: at(Int8Array), u16: at(Uint16Array), i16: at(Int16Array), u32: at(Uint32Array), f32: at(Float32Array) };
}
const packs = new Map();
export function loadPack(p, keep = true) {
  if (packs.has(p)) return packs.get(p);
  const job = get(p).then(b => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()).then(parsePack);
  if (keep) { packs.set(p, job); job.catch(() => packs.delete(p)); }
  return job;
}

export async function loadBitmap(p, max = texOpts.max) {
  const blob = new Blob([await get(p)], { type: 'image/webp' });
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img = await createImageBitmap(blob, o);
  const big = Math.max(img.width, img.height);
  if (big > max) {
    const s = max / big, w = Math.round(img.width * s), h = Math.round(img.height * s);
    try { const r = await createImageBitmap(blob, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); img.close(); img = r; } catch { /* keep full size */ }
  }
  return img;
}
export function bitmapTexture(img, { srgb = true, repeat = true } = {}) {
  const t = new THREE.Texture(img);
  t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = texOpts.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
  return t;
}
const texs = new Map();
export function loadTex(p, o = {}) {
  if (!texs.has(p)) {
    const job = loadBitmap(p, o.max).then(img => bitmapTexture(img, o));
    texs.set(p, job); job.catch(() => texs.delete(p));
  }
  return texs.get(p);
}
export async function pool(tasks, n = 6) {
  let i = 0; const out = [];
  await Promise.all(Array.from({ length: Math.min(n, tasks.length) }, async () => { while (i < tasks.length) { const k = i++; out[k] = await tasks[k](); } }));
  return out;
}
