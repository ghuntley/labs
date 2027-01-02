// Loads packed meshes and textures from assets/.
import * as THREE from './three.js';
import { hasRelief, curvature } from './solids.js';
import { KIT_RELIEF } from './relief.js';

const BASE = new URL('../../assets/', import.meta.url).href;
const REV = '070b9a9c'; // content hash written by tests/forever-war/stamp.mjs

export const url = p => `${BASE}${p}?v=${REV}`;
export const progress = { asked: 0, got: 0 };

async function fetchBuf(p) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(url(p));
        if (!r.ok) throw new Error(`${p}: ${r.status}`);
        return await r.arrayBuffer();
      } catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 250 * (i + 1))); }
    }
  } finally { progress.got++; }
}
export { fetchBuf };

export function parsePack(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0) !== 0x46575031) throw new Error('bad asset pack');
  const n = dv.getUint32(4, true), off = 8 + n;
  const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n)));
  const get = (T, [o, len]) => new T(buf, off + o, len);
  return { meta, u8: r => get(Uint8Array, r), i8: r => get(Int8Array, r), u16: r => get(Uint16Array, r), i16: r => get(Int16Array, r), u32: r => get(Uint32Array, r) };
}
export async function loadPack(p) {
  const s = new Blob([await fetchBuf(p)]).stream().pipeThrough(new DecompressionStream('deflate'));
  return parsePack(await new Response(s).arrayBuffer());
}

export const texCfg = { scale: 1, aniso: 4, detail: true, budget: 0 };
let blank = null;
const placeholder = () => { if (!blank) { blank = document.createElement('canvas'); blank.width = blank.height = 2; const g = blank.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, 2, 2); } return blank; };

async function decode(blob, max = 0) {
  let img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  const lim = max || Math.round(2048 * texCfg.scale);
  if (Math.max(img.width, img.height) > lim) {
    const k = lim / Math.max(img.width, img.height);
    const w = Math.max(4, Math.round(img.width * k)), h = Math.max(4, Math.round(img.height * k));
    let small;
    try { small = await createImageBitmap(img, { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { small = null; }
    if (small && small.width === w) { img.close(); img = small; }
    else small?.close();
  }
  return img;
}
export async function loadBitmap(p, max = 0) { return decode(new Blob([await fetchBuf(p)], { type: 'image/webp' }), max); }

const cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

// Phones have little memory to spare. Past `texCfg.budget` bytes, textures that
// recent scenes did not ask for go back to their compressed form until needed.
const held = new Map(); let epoch = 0;
const bytes = img => img.width * img.height * 4;
export function wake(...list) {
  let wait = null;
  for (const t of list) {
    const h = t && held.get(t); if (!h) continue;
    h.at = epoch;
    if (h.parked) {
      h.job ||= decode(h.blob, h.max).then(img => { t.dispose(); t.image = img; t.needsUpdate = true; h.parked = false; h.job = null; }, e => { h.job = null; throw e; });
      (wait ||= []).push(h.job);
    }
  }
  return wait ? Promise.all(wait) : null;
}
export const wakeKit = k => (k ? wake(k.map, k.nrm, k.orm, k.x, k.h) : null);
export function nextScene() { epoch++; }
export function trimTextures() {
  if (!texCfg.budget) return 0;
  let total = 0; for (const h of held.values()) if (!h.parked) total += h.size;
  let freed = 0;
  for (const [t, h] of [...held].sort((a, b) => a[1].at - b[1].at)) {
    if (total <= texCfg.budget || h.at >= epoch) break;
    if (h.parked) continue;
    t.dispose(); t.image.close?.(); t.image = placeholder(); t.needsUpdate = true; h.parked = true; total -= h.size; freed += h.size;
  }
  return freed;
}
export const textureBytes = () => { let n = 0; for (const h of held.values()) if (!h.parked) n += h.size; return n; };

export function texture(p, { srgb = true, repeat = false, max = 0 } = {}) {
  return once('t:' + p, async () => {
    const blob = new Blob([await fetchBuf(p)], { type: 'image/webp' });
    const t = new THREE.Texture(await decode(blob, max));
    const h = { blob, max, at: epoch, size: bytes(t.image), parked: false, job: null }; held.set(t, h);
    t.name = p; t.onUpdate = () => { if (h.parked) { wake(t)?.catch(() => {}); } };
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = texCfg.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
    return t;
  }).then(t => wake(t)?.then(() => t) || t);
}

// Scanned surface: albedo, packed normal xy / roughness, and height where it has relief.
export function surface(name) {
  return once('s:' + name, async () => {
    const [map, nrm, h] = await Promise.all([texture(`mat/${name}.webp`, { repeat: true }), texCfg.detail ? texture(`mat/${name}_n.webp`, { srgb: false, repeat: true }) : null,
      texCfg.detail && hasRelief(name) ? texture(`mat/${name}_h.webp`, { srgb: false, repeat: true }) : null]);
    return { name, map, nrm, h };
  }).then(s => wake(s.map, s.nrm, s.h)?.then(() => s) || s);
}

// The heights of several surfaces stacked in one array texture, so terrain needs a single sampler.
export function heightStack(names, size) {
  return once(`h:${size}:${names.join()}`, async () => {
    const cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true });
    const data = new Uint8Array(size * size * names.length);
    const imgs = await Promise.all(names.map(n => (hasRelief(n) ? loadBitmap(`mat/${n}_h.webp`, size) : null)));
    imgs.forEach((img, l) => {
      if (!img) { data.fill(255, l * size * size, (l + 1) * size * size); return; }
      g.drawImage(img, 0, 0, size, size); img.close?.();
      const px = g.getImageData(0, 0, size, size).data; for (let i = 0; i < size * size; i++) data[l * size * size + i] = px[i * 4];
    });
    const t = new THREE.DataArrayTexture(data, size, size, names.length); t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  });
}

export function geometry(pk, m) {
  const n = m.n, P = pk.u16(m.p), N = pk.i8(m.nr), U = pk.u16(m.uv);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) { const k = i % 3; pos[i] = m.lo[k] + P[i] / 65535 * m.ext[k]; nor[i] = N[i] / 127; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U.slice(), 2, true));
  if (m.j) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(pk.u8(m.j).slice(), 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(pk.u8(m.w).slice(), 4, true));
  }
  g.setIndex(new THREE.BufferAttribute((n < 65536 ? pk.u16(m.i) : pk.u32(m.i)).slice(), 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// A view of one index range that shares vertex buffers.
export function subGeometry(g, start, count) {
  const s = new THREE.BufferGeometry();
  for (const k in g.attributes) s.setAttribute(k, g.attributes[k]);
  s.setIndex(g.index); s.setDrawRange(start, count);
  const pos = g.attributes.position, idx = g.index.array, box = new THREE.Box3(), v = new THREE.Vector3();
  for (let i = start; i < start + count; i++) box.expandByPoint(v.fromBufferAttribute(pos, idx[i]));
  s.boundingBox = box; s.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return s;
}

export function loadKit(name) {
  return once('k:' + name, async () => {
    const b = `models/${name}`;
    const pk = await loadPack(b + '.bin');
    const K = texCfg.detail && KIT_RELIEF[name];
    const [map, nrm, orm, x, h] = await Promise.all([texture(b + '.webp'), texCfg.detail ? texture(b + '_n.webp', { srgb: false }) : null,
      texture(b + '_m.webp', { srgb: false }), pk.meta.x ? texture(b + '_x.webp', { srgb: false }) : null, K ? texture(b + '_h.webp', { srgb: false, max: Math.round(1024 * texCfg.scale) }) : null]);
    const kit = { name, map, nrm, orm, x, h, rig: pk.meta.rig, objs: {} };
    for (const [k, m] of Object.entries(pk.meta.objs)) {
      const g = geometry(pk, m);
      if (K?.round) g.setAttribute('curve', new THREE.BufferAttribute(curvature(g.attributes.position.array, g.attributes.normal.array, g.index.array, m.g.reduce((e, q) => Math.max(e, q[1] + q[2]), 0)), 1));
      kit.objs[k] = { kit, name: k, geo: g, groups: m.g, lod: m.lod, marks: m.marks || {}, pivots: m.pivots || {}, meta: m.meta || {}, box: g.boundingBox };
    }
    return kit;
  }).then(k => wakeKit(k)?.then(() => k) || k);
}
