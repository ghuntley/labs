// Loads and holds the height maps and the detail texture.
import * as THREE from '../vendor/three.module.min.js';
import { rippleOf } from './ripple.js';
import { levelsOf } from './config.js';

let scratch = null;
function pixels(img, w, h) {
  if (!scratch) {
    const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : document.createElement('canvas');
    scratch = { c, x: c.getContext('2d', { willReadFrequently: true }) };
  }
  const { c, x } = scratch;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, 0, w, h);
  return x.getImageData(0, 0, w, h).data;
}
const dropScratch = () => { if (scratch) { scratch.c.width = scratch.c.height = 1; scratch = null; } };

function setup(t, aniso) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Mean height and fine ripple of the blue channel of a custom normal map, read from a few texels.
const surveys = new WeakMap();
const UNKNOWN = { mean: 0.6, ripple: null };
export function surveyHeight(t) {
  const img = t?.image; if (!img) return UNKNOWN;
  const key = t.source || t; if (surveys.has(key)) return surveys.get(key);
  let sum = 0, n = 0, ripple = null;
  try {
    const w = img.width, h = img.height;
    if (img.data && w) {
      const d = img.data, ch = d.length / (w * h), k = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 1 / 255 : 1;
      if (ch >= 3 && Number.isInteger(ch)) {
        const at = (x, y) => d[(y * w + x) * ch + 2] * k;
        // scattered, so that a regular pattern cannot bias the mean
        for (let i = 0; i < 2048; i++) { sum += at(((i * 0.7548776662) % 1) * w | 0, ((i * 0.5698402910) % 1) * h | 0); n++; }
        ripple = rippleOf(at, w, h);
      }
    } else if (w && !t.isCompressedTexture) {
      const S = Math.min(128, w, h), c = document.createElement('canvas'); c.width = c.height = S * 2; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 32, 32); let d = x.getImageData(0, 0, 32, 32).data;
      for (let i = 2; i < d.length; i += 4) { sum += d[i] / 255; n++; }
      if (S >= 64) {
        for (let q = 0; q < 4; q++) x.drawImage(img, Math.floor((w - S) * (q & 1 ? 0.71 : 0.23)), Math.floor((h - S) * (q & 2 ? 0.67 : 0.29)), S, S, (q & 1) * S, (q >> 1) * S, S, S);
        d = x.getImageData(0, 0, S * 2, S * 2).data;
        ripple = rippleOf((i, j) => d[(j * S * 2 + i) * 4 + 2] / 255, S * 2, S * 2);
      }
    }
  } catch { n = 0; ripple = null; }
  const r = { mean: n ? sum / n : 0.6, ripple }; surveys.set(key, r); return r;
}

export function createTextures(R) {
  const maps = new Map(), pending = new Set();
  let epoch = 0;
  const flat = setup(new THREE.DataTexture(new Uint8Array(4).fill(255), 2, 2, THREE.RedFormat), 1);
  const grey = new Uint8Array(16); for (let i = 0; i < 16; i += 4) grey.set([0, 0, 128, 255], i);
  const detail = { value: setup(new THREE.DataTexture(grey, 2, 2), 1) };
  const blank = detail.value;
  let detailP = null, detailPx = 0;

  async function image(path) {
    const A = R.assets; if (!A?.texture) throw new Error('no assets');
    const t = await A.texture(path, { repeat: true, aniso: 1 });
    A.release?.(`t:${path}:`);
    return t;
  }
  const fit = (w, max) => { let s = Math.min(w, max); if (R.software) s = THREE.MathUtils.floorPowerOfTwo(s); return Math.max(4, s); };

  function loadDetail(max) {
    if (detailP && detailPx >= max) return detailP;
    detailPx = max;
    detailP = image('assets/relief/detail.webp').then(t => {
      const img = t.image, s = fit(img.width, max), aniso = Math.min(4, R.renderer.capabilities.getMaxAnisotropy());
      let out = t;
      if (s !== img.width) { const d = new Uint8Array(pixels(img, s, s)); out = new THREE.DataTexture(d, s, s); t.dispose(); dropScratch(); }
      const old = detail.value; detail.value = setup(out, aniso);
      if (old !== blank) old.dispose();
    }).catch(e => console.warn('relief: detail texture', e?.message || e));
    return detailP;
  }

  function fill(h, max) {
    h.idle = false; h.failed = false;
    const p = h.promise = image(`assets/relief/h/${h.key}.webp`).then(t => {
      if (h.promise !== p) { t.dispose(); return; }
      const img = t.image, s = fit(img.width, max), d = pixels(img, s, s), out = new Uint8Array(s * s);
      // bottom row first, as the library's own maps are laid out
      for (let y = 0; y < s; y++) { const a = (s - 1 - y) * s * 4, b = y * s; for (let x = 0; x < s; x++) out[b + x] = d[a + x * 4]; }
      t.dispose();
      const tex = new THREE.DataTexture(out, s, s, THREE.RedFormat, THREE.UnsignedByteType); tex.unpackAlignment = 1;
      h.levels = levelsOf(out); h.u.value = setup(tex, 1); h.bytes = (s * s * 4) / 3; h.ready = true;
      for (const fn of h.users) fn(h);
    }).catch(e => { if (h.promise !== p) return; h.failed = true; console.warn('relief: height map', h.key, e?.message || e); for (const fn of h.users) fn(h); })
      .finally(() => { pending.delete(p); if (!pending.size) dropScratch(); });
    pending.add(p);
  }
  // One height map. `u` is the uniform every user shares; `ready` turns true once loaded.
  function height(key, max) {
    let h = maps.get(key);
    if (!h) maps.set(key, (h = { key, u: { value: flat }, ready: false, failed: false, idle: true, used: epoch, bytes: 0, users: new Set(), promise: null }));
    h.used = epoch;
    if (h.idle) fill(h, max);
    return h;
  }
  function free(h) {
    if (h.u.value !== flat) h.u.value.dispose();
    h.u.value = flat; h.ready = false; h.idle = true; h.bytes = 0; h.promise = null;
    for (const fn of h.users) fn(h);
  }
  return {
    flat, detail, loadDetail, height,
    get pending() { return pending.size; },
    settle: () => Promise.all([...pending]),
    trim(keep, live) { epoch++; for (const h of maps.values()) { if (live.has(h.key)) h.used = epoch; else if (!h.idle && epoch - h.used > keep) free(h); } },
    bytes() { let b = 0; for (const h of maps.values()) b += h.bytes; return b; },
    dispose() { for (const h of [...maps.values()]) { h.users.clear(); free(h); } if (detail.value !== blank) detail.value.dispose(); blank.dispose(); flat.dispose(); },
  };
}
