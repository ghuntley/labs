// Loads packed meshes and textures under assets/.
import * as THREE from './three.js';

const BASE = new URL('../../assets/', import.meta.url).href;
const REV = 'c4fc4793'; // content hash, set by tests/neuromancer/stamp.mjs
export const assetUrl = p => `${BASE}${p}?v=${REV}`;
export const progress = { asked: 0, got: 0 };

async function fetchBlob(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(assetUrl(p));
        if (!r.ok) throw new Error(`${p}: ${r.status}`);
        return new Blob([await r.arrayBuffer()]);
      } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 300 * (i + 1))); }
    }
  } finally { progress.got++; }
}

export function parsePack(buf) {
  const dv = new DataView(buf), magic = dv.getUint32(0);
  if (magic !== 0x4e4d5231 && magic !== 0x544c4431) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = 8 + n;
  const get = (T, [o, len]) => new T(buf, off + o, len);
  return { meta, buf, off, u8: r => get(Uint8Array, r), i8: r => get(Int8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r), f32: r => get(Float32Array, r) };
}
export async function inflate(buf) {
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}
export const fetchAsset = fetchBlob;
export const decodeImage = (b, max) => decode(b, max);
export function dropPack(p) { packs.delete(p); }
const packs = new Map();
export function loadPack(p) {
  if (!packs.has(p)) packs.set(p, fetchBlob(p).then(b => b.arrayBuffer()).then(inflate).then(parsePack).catch(e => { packs.delete(p); throw e; }));
  return packs.get(p);
}

// Safari counts canvas memory against a fixed budget until the canvas is shrunk.
export function freeImage(img) { if (img?.close) img.close(); else if (img?.getContext) img.width = img.height = 0; }

export const texCfg = { max: 1024, skin: 1024, aniso: 4 };
const texs = new Map(), ready = new Map();
// Older WebKit decodes WebP through an image element only.
function viaImage(blob) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(blob);
    img.onload = () => { URL.revokeObjectURL(url); ok(img); }; img.onerror = () => { URL.revokeObjectURL(url); no(new Error('bad image')); };
    img.src = blob;
  });
}
async function decode(blob, max) {
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img;
  try { img = await createImageBitmap(blob, o); } catch {
    try { img = await createImageBitmap(blob); } catch { img = await viaImage(blob); }
  }
  const big = Math.max(img.width, img.height);
  if (max && big > max) {
    const k = max / big, c = document.createElement('canvas');
    c.width = Math.max(4, Math.round(img.width * k)); c.height = Math.max(4, Math.round(img.height * k));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height);
    img.close?.(); return c;
  }
  return img;
}
// Textures keep their top row first (flipY off), matching the packed UVs.
export function loadTex(p, { srgb = true, repeat = false, max = 0 } = {}) {
  if (!texs.has(p)) texs.set(p, fetchBlob(p).then(b => decode(b, max || texCfg.max)).then(img => {
    const t = new THREE.Texture(img);
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = texCfg.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.needsUpdate = true; ready.set(p, t); return t;
  }).catch(e => { texs.delete(p); throw e; }));
  return texs.get(p);
}
// Free the graphics memory of textures no one in `keep` uses. They upload again when next drawn.
export function trimTex(keep) {
  let n = 0;
  for (const [p, t] of ready) if (!keep.has(t)) { t.dispose(); n++; }
  return n;
}
export function canvasTex(w, h, draw, { srgb = true, repeat = false } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = texCfg.aniso;
  return t;
}
