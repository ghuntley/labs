import * as THREE from './three.js';
import { SURFACES } from './surfaces.js';

const REV = 'fd7fec9d'; // stamped by tests/hammers-slammers/stamp.mjs
const base = new URL('../../assets/', import.meta.url);
export const assetUrl = n => new URL(`${n}?v=${REV}`, base).href;
const cache = new Map();
export const cfg = { aniso: 4, maxTex: 1024, pom: 0, lean: false };
export const once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch(e => { cache.delete(k); throw e; })); return cache.get(k); };

export function image(name) {
  return once('i:' + name, () => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('Could not load ' + name)); im.src = assetUrl(name); }));
}
export function tex(name, { srgb = true, repeat = true, data = false } = {}) {
  return once('t:' + name, async () => {
    let src;
    if (data) { // keep colour under transparent texels
      const b = await (await fetch(assetUrl(name))).blob();
      src = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    } else src = await image(name);
    const t = new THREE.Texture(src);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    if (data) t.flipY = false;
    t.anisotropy = cfg.aniso; t.needsUpdate = true;
    return t;
  });
}

const reader = size => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); };

// Several same-sized images as one array texture. `alpha` optionally names a second set whose channel `ch` fills alpha.
export async function texArray(names, size, srgb, alpha, ch = 0) {
  const [ims, als] = await Promise.all([Promise.all(names.map(image)), alpha ? Promise.all(alpha.map(image)) : null]);
  const g = reader(size), px = size * size * 4;
  const buf = new Uint8Array(px * names.length);
  ims.forEach((im, i) => {
    g.drawImage(im, 0, 0, size, size); buf.set(g.getImageData(0, 0, size, size).data, i * px);
    if (als) { g.drawImage(als[i], 0, 0, size, size); const a = g.getImageData(0, 0, size, size).data; for (let k = 0; k < px; k += 4) buf[i * px + k + 3] = a[k + ch]; }
  });
  return arrayTex(buf, size, names.length, srgb);
}

// Scanned surface library. A: albedo multiplier + relief height. N: normal xy, roughness, metalness.
export function surfaces(size) {
  return once('surf' + size, async () => {
    const ims = await Promise.all(SURFACES.map(n => image(`tex/pbr/${n}.webp`)));
    const g = reader(size), px = size * size * 4, A = new Uint8Array(px * ims.length), Nn = new Uint8Array(px * ims.length);
    const panel = (im, i) => { const w = im.width / 3; g.drawImage(im, i * w, 0, w, w, 0, 0, size, size); return g.getImageData(0, 0, size, size).data; };
    ims.forEach((im, i) => {
      const a = panel(im, 0), n = panel(im, 1), m = panel(im, 2), o = i * px;
      for (let k = 0; k < px; k += 4) {
        const ao = Math.sqrt(0.4 + 0.6 * m[k] / 255); // occlusion rides in the albedo
        A[o + k] = a[k] * ao; A[o + k + 1] = a[k + 1] * ao; A[o + k + 2] = a[k + 2] * ao; A[o + k + 3] = m[k + 2];
        Nn[o + k] = n[k]; Nn[o + k + 1] = n[k + 1]; Nn[o + k + 2] = n[k + 2]; Nn[o + k + 3] = m[k + 1];
      }
    });
    return { A: arrayTex(A, size, ims.length, false), N: arrayTex(Nn, size, ims.length, false) };
  });
}

function arrayTex(buf, size, n, srgb) {
  const t = new THREE.DataArrayTexture(buf, size, size, n);
  t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.anisotropy = cfg.aniso; t.needsUpdate = true;
  return t;
}

export async function inflate(buf) {
  const b = new Uint8Array(buf);
  if (b[0] !== 0x78) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
}

// Decode a model pack written by tests/hammers-slammers/art/kit.py.
export function models(name) {
  return once('m:' + name, async () => {
    const r = await fetch(assetUrl(name)); if (!r.ok) throw new Error('Could not load ' + name);
    const buf = await inflate(await r.arrayBuffer());
    const dv = new DataView(buf), hl = dv.getUint32(4, true);
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl))), off = 8 + hl;
    const geo = {};
    const srgb = new Float32Array(256).map((_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
    for (const [k, m] of Object.entries(head.m)) {
      const n = m.n, q = new Int16Array(buf, off + m.p[0], m.p[1]), nr = new Int8Array(buf, off + m.nr[0], m.nr[1]), c = new Uint8Array(buf, off + m.c[0], m.c[1]);
      const kind = new Uint8Array(buf, off + m.k[0], n), ao = new Uint8Array(buf, off + m.o[0], n), di = new Uint16Array(buf, off + m.i[0], m.i[1]);
      const P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), S = new Float32Array(n * 3), I = new Uint16Array(di.length);
      for (let a = 0; a < 3; a++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + q[a * n + i]) << 16 >> 16; P[i * 3 + a] = v / 32767 * m.sc; N[i * 3 + a] = nr[a * n + i] / 127; C[i * 3 + a] = srgb[c[a * n + i]]; } }
      for (let i = 0; i < n; i++) { S[i * 3] = kind[i]; S[i * 3 + 1] = ao[i] / 255; S[i * 3 + 2] = P[i * 3 + 1]; }
      let v = 0; for (let i = 0; i < di.length; i++) { v = (v + di[i]) & 0xffff; I[i] = v; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('surf', new THREE.BufferAttribute(S, 3));
      // face rectangle (u, v, w, h) and extras (edge wear, decal uv, curvature)
      const F = new Float32Array(n * 4), X = new Float32Array(n * 4);
      if (m.f) { const f = new Int16Array(buf, off + m.f[0], m.f[1]), x = new Int16Array(buf, off + m.x[0], m.x[1]); for (let a = 0; a < 4; a++) for (let i = 0; i < n; i++) { F[i * 4 + a] = f[a * n + i] / 16000 * m.sc; X[i * 4 + a] = x[a * n + i] / 500; } }
      else for (let i = 0; i < n; i++) X[i * 4 + 1] = X[i * 4 + 2] = -9;
      g.setAttribute('face', new THREE.BufferAttribute(F, 4)); g.setAttribute('aux', new THREE.BufferAttribute(X, 4));
      g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.marks = m.marks;
      geo[k] = g;
    }
    const lift = (g, y) => { const a = geo[g]?.attributes.surf; if (a) for (let i = 0; i < a.count; i++) a.array[i * 3 + 2] += y; };
    for (const R of Object.values(head.rigs || {})) { const ty = R.turret ? R.tp[1] : 0; if (R.turret) lift(R.turret, ty + 1); if (R.gun) lift(R.gun, ty + R.gp[1] + 1); }
    return { geo, rigs: head.rigs || {} };
  });
}
