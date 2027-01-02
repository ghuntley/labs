// Cached loading of packs, textures and story data.
import * as THREE from './three.js';
import { shapeOf } from './pom.js';
import { parsePack, decodeModel, decodeBody, decodeProps } from '../../core/pack.js';

const REV = 'bb67cf17'; // content hash, set by tests/eisenhorn/stamp.mjs
const base = new URL('../../', import.meta.url);
export const url = p => new URL(`${p}?v=${REV}`, base).href;
export const assetUrl = p => url('assets/' + p);

const cache = new Map();
export const progress = { asked: 0, got: 0 };
let aniso = 4, texCap = 1024;
export function setTexQuality(a, cap) { aniso = a; texCap = cap; }

// Textures left unused for a few scenes give their GPU memory back; three.js uploads them again on demand.
const used = new Map(); let epoch = 0;
export function touch(t) { if (t?.isTexture && used.has(t)) used.set(t, epoch); return t; }
export function nextScene(keep = 3) {
  epoch++;
  for (const [t, at] of used) if (at >= 0 && epoch - at > keep) { t.dispose(); used.set(t, -1); }
}

const once = (k, f) => {
  if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; }));
  return cache.get(k);
};

async function get(u) {
  progress.asked++;
  try {
    for (let i = 0; ; i++) {
      try { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return await r.blob(); }
      catch (e) { if (i >= 2) throw e; await new Promise(r => setTimeout(r, 400 * (i + 1))); }
    }
  } finally { progress.got++; }
}

export const json = p => once('j:' + p, async () => JSON.parse(await (await get(url(p))).text()));
export const bytes = p => get(assetUrl(p)).then(b => b.arrayBuffer());
export const pack = p => once('p:' + p, async () => {
  const s = (await get(assetUrl(p))).stream().pipeThrough(new DecompressionStream('deflate'));
  return parsePack(await new Response(s).arrayBuffer());
});

async function bitmap(p, cap) {
  const blob = await get(assetUrl(p));
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  let img;
  try { img = await createImageBitmap(blob, o); } catch { img = await createImageBitmap(blob); }
  if (cap && img.width > cap) {
    const w = cap, h = Math.round(img.height * cap / img.width);
    let small = null;
    try { small = await createImageBitmap(blob, { ...o, resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); } catch { /* fall through */ }
    if (small && small.width === w) { img.close?.(); img = small; }
  }
  return img;
}

// Textures keep image row 0 at v = 0.
export function tex(p, o = {}) { return load(p, o).then(touch); }
function load(p, { srgb = false, repeat = false, flat = false, cap = 0, full = false }) {
  return once('t:' + p, async () => {
    const img = await bitmap(p, full ? 0 : cap || texCap);
    const t = new THREE.Texture(img);
    t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (flat) { t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; }
    else { t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; }
    t.needsUpdate = true;
    if (!full || flat) used.set(t, epoch);
    return t;
  });
}

// A vertical strip of square layers, uploaded as one texture array.
export const layers = p => once('l:' + p, async () => {
  const img = await bitmap(p, 0), n = img.width, c = document.createElement('canvas'); c.width = n; c.height = img.height;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 0, n, img.height).data; img.close?.();
  const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), n, n, c.height / n | 0);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso;
  t.needsUpdate = true; return t;
});

export function geometry(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.nrm, 3));
  if (m.col) { g.setAttribute('aCol', new THREE.BufferAttribute(m.col, 4, true)); g.setAttribute('aAttr', new THREE.BufferAttribute(m.attr, 4, true)); }
  if (m.uv) g.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  if (m.j) { g.setAttribute('skinIndex', new THREE.BufferAttribute(m.j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(m.w, 4, true)); }
  if (m.jaw) g.setAttribute('aJaw', new THREE.BufferAttribute(m.jaw, 1, true));
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

export const models = p => once('m:' + p, async () => {
  const pk = await pack(p), out = {};
  for (const [k, e] of Object.entries(pk.meta.m)) { out[k] = decodeModel(pk, e); out[k].name = k; }
  return out;
});
export const geo = m => {
  if (!m.geo) { m.geo = geometry(m); m.geo.setAttribute('aS', new THREE.BufferAttribute(shapeOf(m), 2)); }
  return m.geo;
};
export const body = n => loadBody(n).then(b => { touch(b.map); touch(b.nrmMap); touch(b.mask); return b; });
const loadBody = n => once('b:' + n, async () => {
  const [pk, map, nrm, mask] = await Promise.all([pack(`cast/${n}.bin`), tex(`cast/${n}.webp`, { srgb: true }), tex(`cast/${n}_n.webp`), tex(`cast/${n}_m.png`, { flat: true, full: true })]);
  return Object.assign(decodeBody(pk), { name: n, map, nrmMap: nrm, mask });
});
export const props = n => loadProps(n).then(k => { touch(k.map); touch(k.nrm); touch(k.metal); return k; });
const loadProps = n => once('k:' + n, async () => {
  const [pk, map, nrm, metal] = await Promise.all([pack(`props/${n}.bin`), tex(`props/${n}.webp`, { srgb: true, cap: texCap * 2 }), tex(`props/${n}_n.webp`, { cap: texCap * 2 }), tex(`props/${n}_m.webp`, { cap: texCap * 2 })]);
  return { models: decodeProps(pk), map, nrm, metal };
});
// Decal atlas with its relief and roughness attached.
export const decals = () => Promise.all([tex('tex/decals.webp', { srgb: true }), tex('tex/decals_n.webp')]).then(([map, nrm]) => { map.nrm = nrm; return map; });
// Foliage atlas with its relief and roughness attached.
export const foliage = () => Promise.all([tex('tex/foliage.webp', { srgb: true, cap: 2048 }), tex('tex/foliage_n.webp', { cap: 1024 })]).then(([map, nrm]) => { map.nrm = nrm; return map; });
