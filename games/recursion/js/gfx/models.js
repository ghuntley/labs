// Blender-built hero models and simplified scanned props.
import * as THREE from './three.js';
import { loadPack, loadTex } from './assets.js';
import * as M from './seam/materials.js';

export const MODELS = {}; export const CARDS = {};
const SRGB = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
function undelta(a, n, k, signed) {
  const o = signed ? new Int16Array(n * k) : new Uint16Array(n * k);
  for (let c = 0; c < k; c++) { let v = 0; for (let i = 0; i < n; i++) { v = (v + a[c * n + i]) & 0xffff; o[i * k + c] = v; } }
  return o;
}
const normals = (a, n) => { const o = new Float32Array(n * 3); for (let c = 0; c < 3; c++) for (let i = 0; i < n; i++) o[i * 3 + c] = a[c * n + i] / 127; return o; };

// How sharply the surface turns outward at each vertex, for worn edges.
function convexity(P, N, idx) {
  const n = P.length / 3, acc = new Float32Array(n), cnt = new Float32Array(n);
  for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
    const a = idx[t + k] * 3, b = idx[t + (k + 1) % 3] * 3;
    const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = Math.hypot(dx, dy, dz) || 1;
    const c = -(dx * N[a] + dy * N[a + 1] + dz * N[a + 2]) / l, d = (dx * N[b] + dy * N[b + 1] + dz * N[b + 2]) / l;
    acc[a / 3] += c; cnt[a / 3]++; acc[b / 3] += d; cnt[b / 3]++;
  }
  return acc.map((v, i) => Math.max(0, Math.min(1, v / (cnt[i] || 1) * 5)));
}
export function decodeHero(pk) {
  const out = {};
  for (const [k, m] of Object.entries(pk.meta.m)) {
    const n = m.n, P = Float32Array.from(undelta(pk.i16(m.p), n, 3, true), v => v / 32767 * m.sc), c = pk.u8(m.c), e = pk.u8(m.e);
    const C = new Float32Array(n * 3), M = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) C[i * 3 + j] = SRGB[c[j * n + i]]; M[i * 4] = e[i] / 20; M[i * 4 + 1] = e[n + i] / 255; M[i * 4 + 2] = e[2 * n + i] / 255; }
    const N = normals(pk.i8(m.nr), n), idx = undelta(pk.u16(m.i), m.i[1], 1), cv = convexity(P, N, idx);
    for (let i = 0; i < n; i++) M[i * 4 + 3] = cv[i];
    out[k] = { name: k, lo: m.lo, hi: m.hi, size: m.hi.map((v, i) => v - m.lo[i]), marks: m.k, parts: [{ key: 'hero', P, N, C, M, idx }] };
  }
  return out;
}
function decodeProps(pk) {
  for (const [k, m] of Object.entries(pk.meta.m)) {
    MODELS[k] = { name: k, size: m.size, marks: {}, parts: m.parts.map(p => {
      const n = p.n, e = pk.u8(p.e), M = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { M[i * 4] = e[i] / 20; M[i * 4 + 2] = e[n + i] / 255; }
      return { key: p.cut ? 'propCut' : 'prop', P: Float32Array.from(undelta(pk.i16(p.p), n, 3, true), v => v / 32767 * m.sc), N: normals(pk.i8(p.nr), n),
        UV: Float32Array.from(undelta(pk.u16(p.t), n, 2), v => v / 65535), M, idx: undelta(pk.u16(p.i), p.i[1], 1) };
    }) };
  }
  Object.assign(CARDS, pk.meta.cards);
}

let job;
export async function loadModels() {
  const [a, n] = await (job ||= Promise.all([loadPack('models/hero.bin'), loadPack('models/props.bin'), loadTex('models/props.webp', { max: M.lite() ? 1024 : 4096 }), loadTex('models/props_n.webp', { srgb: false, max: M.lite() ? 512 : 2048 }), M.load()]).then(([h, p, a, n]) => {
    Object.assign(MODELS, decodeHero(h)); decodeProps(p); return [a, n];
  }).catch(e => { job = null; throw e; }));
  M.bakeModels(a, n);
}

const geos = new Map();
export function geometry(name) {
  if (geos.has(name)) return geos.get(name);
  const md = MODELS[name]; if (!md) return null;
  const gs = md.parts.map(p => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(p.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.N, 3));
    g.setAttribute('color', new THREE.BufferAttribute(p.C || new Float32Array(p.P.length).fill(1), 3));
    g.setAttribute('aMat', new THREE.BufferAttribute(p.M, 4));
    if (p.UV) { g.setAttribute('uv', new THREE.BufferAttribute(p.UV, 2)); g.setAttribute('aBake', new THREE.BufferAttribute(new Float32Array(p.P.length).fill(0.3), 3)); }
    g.setIndex(new THREE.BufferAttribute(p.idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    return { g, key: p.key };
  });
  geos.set(name, gs); return gs;
}
// A movable instance.
export function instance(name, o = {}) {
  const gs = geometry(name), grp = new THREE.Group(); if (!gs) return grp;
  for (const { g, key } of gs) {
    const mat = o.mat || M.model(key, o);
    const m = new THREE.Mesh(g, mat); m.castShadow = o.shadow ?? true; m.receiveShadow = true; grp.add(m); grp.userData.mat = mat;
  }
  grp.userData.model = MODELS[name];
  return grp;
}
// The light falling on a movable instance, as linear rgb.
export const lightModel = (o, c) => { M.light(o.userData.mat, c); return o; };
// Frees what one instance owns.
export const dropModel = o => M.drop(o.userData.mat);
