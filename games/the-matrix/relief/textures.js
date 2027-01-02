// Loads and holds the height maps and the detail texture.
import * as THREE from '../vendor/three.module.min.js';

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

// Mean and spread of the blue channel of a custom normal map, read from a few texels.
const means = new WeakMap();
export function meanHeight(t) {
  const img = t?.image; if (!img) return 0.6;
  const key = t.source || t; if (means.has(key)) return means.get(key);
  let sum = 0, n = 0;
  try {
    if (img.data && img.width) {
      const d = img.data, ch = d.length / (img.width * img.height), k = d instanceof Uint8Array || d instanceof Uint8ClampedArray ? 1 / 255 : 1;
      if (ch >= 3) { const st = Math.max(1, ((img.width * img.height) / 2048) | 0); for (let i = 0; i < img.width * img.height; i += st) { sum += d[i * ch + 2] * k; n++; } }
    } else if (img.width && !t.isCompressedTexture) {
      const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data;
      for (let i = 2; i < d.length; i += 4) { sum += d[i] / 255; n++; }
    }
  } catch { n = 0; }
  const m = n ? sum / n : 0.6; means.set(key, m); return m;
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
      h.u.value = setup(tex, 1); h.bytes = (s * s * 4) / 3; h.ready = true;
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
