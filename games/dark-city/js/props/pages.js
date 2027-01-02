// Pages of texture shared by every baked prop, so that all of them still draw with one material.
// Each model's maps take a square of a page when it loads and give it back once no set has used it for a while.
// Two arrays: colour with roughness in alpha; normal x, y, occlusion and metalness.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';

let cv = null, cx = null;
async function pixels(src, S) {
  const t = await assets.texture(src, { srgb: false, flip: false, mips: false, max: 8192 });
  if (!cv) { cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(S, S) : document.createElement('canvas'); }
  if (cv.width !== S || !cx) { cv.width = cv.height = S; cx = cv.getContext('2d', { willReadFrequently: true }); }
  cx.imageSmoothingQuality = 'high'; cx.clearRect(0, 0, S, S); cx.drawImage(t.image, 0, 0, S, S);
  assets.release(t);
  return cx.getImageData(0, 0, S, S).data;
}

// Interleaves three decoded images into the two arrays' layout, bottom row first.
function interleave(c, n, m, S, alphaInM = false) {
  const A = new Uint8Array(S * S * 4), B = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    let i = (S - 1 - y) * S * 4, o = y * S * 4;
    for (let x = 0; x < S; x++, i += 4, o += 4) {
      A[o] = c[i]; A[o + 1] = c[i + 1]; A[o + 2] = c[i + 2]; A[o + 3] = m[i];
      B[o] = n[i]; B[o + 1] = n[i + 1];
      if (alphaInM) { B[o + 2] = m[i + 2]; B[o + 3] = m[i + 1]; } else { B[o + 2] = n[i + 2]; B[o + 3] = m[i + 1]; }
    }
  }
  return [A, B];
}

export async function createPages(R, { size, first = 0, start = 2, max = 4, aniso = 4, legacy }) {
  const r = R.renderer, gpu = !!(r?.copyTextureToTexture && r.initTexture);
  const unit = size / 16; // smallest square
  let depth = 0, A = null, B = null, dirty = false, gen = 0;
  const uA = { value: null }, uB = { value: null };
  const pages = []; // { free: [{x, y, s}] }
  const slots = new Map();

  const make = (d, srgb) => {
    const t = new THREE.DataArrayTexture(gpu ? null : new Uint8Array(size * size * 4 * d), size, size, d);
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    if (gpu) { t.source.dataReady = false; t.mipmapsAutoUpdate = false; }
    t.needsUpdate = true;
    if (gpu) r.initTexture(t);
    return t;
  };
  const at = new THREE.Vector3();
  function write(t, data, x, y, s, layer) {
    if (gpu) { const src = new THREE.DataTexture(data, s, s); r.copyTextureToTexture(src, t, null, at.set(x, y, layer)); }
    else { const D = t.image.data; for (let j = 0; j < s; j++) D.set(data.subarray(j * s * 4, (j + 1) * s * 4), ((layer * size + y + j) * size + x) * 4); t.addLayerUpdate(layer); }
  }
  function grow(d) {
    const a = make(d, true), b = make(d, false);
    if (A) {
      if (gpu) {
        const box = new THREE.Box3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(size, size, depth));
        r.copyTextureToTexture(A, a, box, at.set(0, 0, 0)); r.copyTextureToTexture(B, b, box, at.set(0, 0, 0));
      } else { a.image.data.set(A.image.data); b.image.data.set(B.image.data); }
      A.dispose(); B.dispose();
    }
    for (let i = depth; i < d; i++) pages.push({ free: i < first ? [] : [{ x: 0, y: 0, s: size }] });
    A = a; B = b; depth = d; uA.value = a; uB.value = b; dirty = true;
  }
  function flush() {
    if (!dirty) return; dirty = false;
    for (const t of [A, B]) {
      if (gpu) { const gl = r.getContext(), h = r.properties.get(t).__webglTexture; if (h) { r.state.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); r.state.unbindTexture(); } }
      else t.needsUpdate = true;
    }
  }

  function alloc(s) {
    let best = null, bi = -1, bl = -1;
    pages.forEach((p, l) => p.free.forEach((f, i) => { if (f.s >= s && (!best || f.s < best.s)) { best = f; bi = i; bl = l; } }));
    if (!best) return null;
    const F = pages[bl].free; F.splice(bi, 1);
    let { x, y, s: k } = best;
    while (k > s) { k /= 2; F.push({ x: x + k, y, s: k }, { x, y: y + k, s: k }, { x: x + k, y: y + k, s: k }); }
    return { x, y, s, layer: bl };
  }
  function release(q) {
    const F = pages[q.layer].free; let { x, y, s } = q;
    while (s < size) {
      const p = s * 2, px = Math.floor(x / p) * p, py = Math.floor(y / p) * p;
      const sib = F.filter(f => f.s === s && f.x >= px && f.x < px + p && f.y >= py && f.y < py + p);
      if (sib.length < 3) break;
      for (const f of sib) F.splice(F.indexOf(f), 1);
      x = px; y = py; s = p;
    }
    F.push({ x, y, s });
  }
  function evict(need) {
    const old = [...slots.values()].filter(q => q.gen < gen && !q.pin).sort((a, b) => a.gen - b.gen);
    for (const q of old) { drop(q); const got = alloc(need); if (got) return got; }
    return null;
  }
  function drop(q) { slots.delete(q.key); release(q); q.gone?.(); }

  grow(first + start);
  if (legacy) {
    const [c, n, m] = await Promise.all(legacy.map(p => pixels(p, size)));
    const [a, b] = interleave(c, n, m, size, true); write(A, a, 0, 0, size, 0); write(B, b, 0, 0, size, 0);
  }
  flush();

  return {
    uA, uB, size, flush,
    // A new set begins: what earlier sets used may now be given up.
    next() { gen++; },
    touch(key) { const q = slots.get(key); if (q) q.gen = gen; return q; },
    async place(key, res, [tc, tn, tm], o = {}) {
      let s = Math.min(size, Math.max(unit, 2 ** Math.round(Math.log2(res))));
      let q = alloc(s) || evict(s);
      if (!q && depth < first + max) { grow(Math.min(first + max, depth + Math.max(1, depth - first >> 1))); q = alloc(s); }
      while (!q && s > unit) { s /= 2; q = alloc(s); }
      if (!q) { grow(depth + 1); q = alloc(s); }
      Object.assign(q, { key, gen, pin: !!o.pin, gone: o.gone, u: q.x / size, v: q.y / size, k: s / size });
      slots.set(key, q);
      try {
        const [c, n, m] = await Promise.all([pixels(tc, s), pixels(tn, s), pixels(tm, s)]);
        const [a, b] = interleave(c, n, m, s);
        write(A, a, q.x, q.y, s, q.layer); write(B, b, q.x, q.y, s, q.layer); dirty = true;
        if (!o.defer) queueMicrotask(flush);
      } catch (e) { drop(q); throw e; }
      return q;
    },
    stats() { let used = 0; for (const q of slots.values()) used += q.s * q.s; return { pages: depth, size, mapped: slots.size, fill: +(used / (size * size * Math.max(1, depth - first))).toFixed(2), mb: Math.round(depth * size * size * 8 * 1.33 / 1e6) }; },
    dispose() { A?.dispose(); B?.dispose(); slots.clear(); },
  };
}
