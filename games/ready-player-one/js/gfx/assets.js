// Loads packed meshes and textures from assets/.
import * as THREE from 'three';
const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '94501944'; // content hash, set by tests/ready-player-one/stamp.mjs
export const assetUrl = p => `${BASE}${p}?v=${REV}`;
export const progress = { asked: 0, got: 0 };

export async function fetchBuf(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(assetUrl(p)); if (!r.ok) throw new Error(`${p}: ${r.status}`); return await r.arrayBuffer(); }
      catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
    }
  } finally { progress.got++; }
}
export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x52504f31) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const get = T => ([o, len]) => new T(buf.slice(off + o, off + o + len * T.BYTES_PER_ELEMENT));
  return { meta, u8: get(Uint8Array), i8: get(Int8Array), u16: get(Uint16Array), i16: get(Int16Array), u32: get(Uint32Array), f32: get(Float32Array) };
}
const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) { const p = f(); cache.set(k, p); p.catch(() => cache.delete(k)); } return cache.get(k); };
export const loadPack = p => once(p, async () => {
  const s = new Blob([await fetchBuf(p)]).stream().pipeThrough(new DecompressionStream('deflate'));
  const pk = parsePack(await new Response(s).arrayBuffer());
  setTimeout(() => cache.delete(p), 0); // callers keep what they unpack
  return pk;
});
export const settings = { aniso: 4, maxTex: 2048, lean: false };

// Which textures each recent world used, so phones can hand back graphics memory.
const live = new Map(); let gen = 0;
export const useTex = p => { const e = live.get(p); if (e) e.gen = gen; };
/** Call once a new world is built. Textures idle for a few worlds leave the GPU; three.js uploads them again if needed. */
export function sweepTex(keep = 2) {
  if (settings.lean) for (const e of live.values()) if (e.gen < gen - keep) e.t.dispose();
  gen++;
}
const viaImg = blob => new Promise((res, rej) => { const i = new Image(), u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('bad image')); }; i.src = u; });
async function decode(blob) {
  if (typeof createImageBitmap !== 'function') return viaImg(blob);
  try { return await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch { try { return await createImageBitmap(blob); } catch { return viaImg(blob); } }
}
/** A strip of square tiles stacked top to bottom, as one texture array. */
export const loadLayers = p => once(p, async () => {
  const img = await decode(new Blob([await fetchBuf(p)], { type: 'image/webp' })), n = img.width, count = Math.round(img.height / n);
  const c = document.createElement('canvas'); c.width = n; c.height = n * count;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const t = new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, n, n * count).data.buffer), n, n, count);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = settings.aniso; t.needsUpdate = true;
  return t;
});
export const loadTex = (p, { srgb = false, repeat = false } = {}) => (useTex(p), once(p, async () => {
  const blob = new Blob([await fetchBuf(p)], { type: 'image/webp' });
  const img = await decode(blob);
  let src = img;
  if (img.width > settings.maxTex) {
    const k = settings.maxTex / img.width, c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close?.(); src = c;
  }
  const t = new THREE.Texture(src); t.flipY = false; t.needsUpdate = true;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = settings.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  if (p.includes('/') && !p.startsWith('env/')) live.set(p, { t, gen });
  return t;
}));

/** The red channel of up to four textures, packed into the channels of one. */
const packs = new Map();
export function packRed(list, n = 256) {
  const key = list.map(t => t?.uuid || '-').join() + n;
  if (packs.has(key)) return packs.get(key);
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(n * n * 4).fill(255);
  list.forEach((t, ch) => {
    if (!t) return;
    g.drawImage(t.image, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data;
    for (let i = 0; i < n * n; i++) out[i * 4 + ch] = d[i * 4];
  });
  const t = new THREE.DataTexture(out, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  if (packs.size > 8) { const [k, o] = packs.entries().next().value; o.dispose(); packs.delete(k); }
  packs.set(key, t); return t;
}
