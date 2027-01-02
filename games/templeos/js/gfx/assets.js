// Loads packed models, textures and light probes from assets/.
import * as THREE from './three.js';

const BASE = new URL('../../assets/', import.meta.url).href;
const REV = 'bcf574c1'; // content hash written by tests/templeos/stamp.mjs
export const url = p => `${BASE}${p}?v=${REV}`;
export const loading = { asked: 0, got: 0, failed: 0 };

async function get(p, kind = 'arrayBuffer') {
  loading.asked++;
  try {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url(p));
        if (!r.ok) throw new Error(`${p}: ${r.status}`);
        return await r[kind]();
      } catch (e) { if (i >= 2) { loading.failed++; throw e; } await new Promise(r => setTimeout(r, 250 * (i + 1))); }
    }
  } finally { loading.got++; }
}

export async function inflate(buf) {
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}
export function parsePack(buf) {
  const dv = new DataView(buf), n = dv.getUint32(4, true);
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const at = (T, [o, len]) => new T(buf, off + o, len);
  return { meta, magic: dv.getUint32(0), u8: r => at(Uint8Array, r), u16: r => at(Uint16Array, r), i16: r => at(Int16Array, r), u32: r => at(Uint32Array, r), f32: r => at(Float32Array, r) };
}
const packs = new Map();
export const loadPack = p => { if (!packs.has(p)) packs.set(p, get(p).then(inflate).then(parsePack)); return packs.get(p); };

export async function bitmap(p, size = 0) {
  const blob = await get(p, 'blob');
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  if (size) Object.assign(o, { resizeWidth: size, resizeHeight: size, resizeQuality: 'medium' });
  try { return await createImageBitmap(blob, o); } catch { return createImageBitmap(blob); }
}
export async function pixels(p) {
  const b = await bitmap(p), c = document.createElement('canvas'); c.width = b.width; c.height = b.height;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(b, 0, 0);
  return x.getImageData(0, 0, b.width, b.height);
}

export const texCfg = { max: 1024, aniso: 4 };
const texs = new Map();
/** Cached texture. Bitmaps are uploaded unflipped, so v runs downward. */
export function tex(name, { srgb = true, repeat = true, size = 0, file } = {}) {
  const key = file || name;
  if (!texs.has(key)) {
    const t = new THREE.Texture();
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = texCfg.aniso; t.flipY = false;
    // 1x1 stand-in until the image arrives
    t.image = placeholder(srgb);
    t.userData.ready = bitmap(file || `${name}.webp`, size).then(b => {
      if (texCfg.max < b.width && repeat && !size) return shrink(b, texCfg.max);
      return b;
    }).then(b => { t.dispose(); t.image = b; t.needsUpdate = true; return t; }).catch(() => t);
    t.needsUpdate = true;
    texs.set(key, t);
  }
  return texs.get(key);
}
function shrink(b, s) {
  const c = document.createElement('canvas'); c.width = s; c.height = Math.round(b.height * s / b.width);
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return c;
}
const ph = {};
function placeholder(srgb) {
  return ph[srgb] ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = srgb ? '#777' : 'rgb(128,128,200)'; x.fillRect(0, 0, 1, 1); return c; })();
}
export const ready = (...ts) => Promise.all(ts.map(t => t?.userData?.ready));

/** Run async jobs a few at a time. */
export async function pool(jobs, n = 6) {
  let i = 0; const out = [];
  await Promise.all(Array.from({ length: n }, async () => { while (i < jobs.length) { const k = i++; out[k] = await jobs[k](); } }));
  return out;
}
