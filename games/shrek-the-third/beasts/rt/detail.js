// Tileable surface detail shared by every character: one layer per surface family.
// Channels: R,G = tangent normal xy, B = height (1 at the surface), A = albedo variation / pattern mask.
import * as THREE from '../../vendor/three.module.min.js';

export const LAYERS = ['skin', 'weave', 'leather', 'metal', 'hair', 'fur', 'scales', 'wood', 'cookie', 'mail', 'brocade', 'knit', 'bark', 'quilt', 'feather', 'noise', 'wool', 'trim', 'leaf', 'linen'];
export const LAYER = Object.fromEntries(LAYERS.map((n, i) => [n, i]));

function hash(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// periodic value noise
function pn(x, y, px, py, s) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const i0 = ((i % px) + px) % px, j0 = ((j % py) + py) % py, i1 = (i0 + 1) % px, j1 = (j0 + 1) % py;
  const a = hash(i0, j0, s), b = hash(i1, j0, s), c = hash(i0, j1, s), d = hash(i1, j1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(u, v, p, o = 4, s = 1, py = p) { let t = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { t += a * pn(u * p, v * py, p, py, s + i); n += a; a *= 0.5; p *= 2; py *= 2; } return t / n; }
// periodic worley: returns [f1, f2, id]
const W = [0, 0, 0];
function worley(u, v, p, s = 1, jit = 1) {
  const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ci = i + a, cj = j + b, wi = ((ci % p) + p) % p, wj = ((cj % p) + p) % p;
    const dx = ci + 0.5 + (hash(wi, wj, s) - 0.5) * jit - x, dy = cj + 0.5 + (hash(wi, wj, s + 7) - 0.5) * jit - y, d = Math.sqrt(dx * dx + dy * dy);
    if (d < f1) { f2 = f1; f1 = d; id = hash(wi, wj, s + 13); } else if (d < f2) f2 = d;
  }
  W[0] = f1; W[1] = f2; W[2] = id; return W;
}
const fr = x => x - Math.floor(x), sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;

// Each returns [height, variation]. strength scales the normal.
const GEN = {
  skin: [1.2, (u, v) => { const w = worley(u, v, 24, 3), pore = sm(0.0, 0.35, w[0]); const n = fbm(u, v, 4, 4, 5); const w2 = worley(u, v, 10, 9); return [0.55 * pore + 0.25 * n + 0.2 * sm(0, 0.2, w2[1] - w2[0]), fbm(u, v, 3, 4, 21)]; }],
  weave: [2.2, (u, v) => { const N = 16, x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y), o = (i + j) & 1; const a = Math.sin(fr(x) * Math.PI), b = Math.sin(fr(y) * Math.PI);
    const h = o ? a * (0.6 + 0.4 * b) : b * (0.6 + 0.4 * a); const sl = fbm(u, v, 4, 3, 2); return [h * 0.75 + sl * 0.25, 0.5 + (hash(o ? i : j, o, 4) - 0.5) * 0.5 + (sl - 0.5) * 0.6]; }],
  linen: [2.4, (u, v) => { const N = 12, x = u * N, y = v * N, i = Math.floor(x), j = Math.floor(y), o = (i + j) & 1; const ta = 0.7 + 0.6 * pn(u * 4, j, 4, N, 1), tb = 0.7 + 0.6 * pn(i, v * 4, N, 4, 2);
    const a = Math.sin(fr(x) * Math.PI) * tb, b = Math.sin(fr(y) * Math.PI) * ta; const h = (o ? a * 0.8 + b * 0.3 : b * 0.8 + a * 0.3) * 0.8; return [Math.min(1, h), 0.5 + (o ? tb - 1 : ta - 1) * 0.8 + (fbm(u, v, 3, 3, 8) - 0.5) * 0.8]; }],
  leather: [2.0, (u, v) => { const w = worley(u, v, 14, 11), c = sm(0.0, 0.25, w[1] - w[0]); const n = fbm(u, v, 4, 4, 3); const cr = Math.abs(fbm(u, v, 3, 3, 17) - 0.5); return [c * 0.6 + n * 0.3 + sm(0, 0.06, cr) * 0.1, n * 0.7 + c * 0.3]; }],
  metal: [1.0, (u, v) => { const w = worley(u, v, 6, 5); const dent = sm(0, 0.8, w[0]); const br = pn(u * 4, v * 96, 4, 96, 3); const sc = sm(0.93, 1, pn(u * 64 + v * 16, v * 2, 64, 2, 8)); return [0.5 + dent * 0.3 + br * 0.15 - sc * 0.3, fbm(u, v, 4, 4, 31) * 0.8 + sc * 0.3]; }],
  hair: [2.5, (u, v) => { const wob = (pn(u * 4, v * 2, 4, 2, 1) - 0.5) * 0.04; const s1 = pn((u + wob) * 64, v * 3, 64, 3, 2), s2 = pn((u + wob) * 128, v * 6, 128, 6, 3), cl = pn((u + wob) * 12, v * 2, 12, 2, 4); return [s1 * 0.4 + s2 * 0.25 + cl * 0.35, cl * 0.6 + s1 * 0.4]; }],
  fur: [2.6, (u, v) => { const wob = (fbm(u, v, 4, 2, 1) - 0.5) * 0.08; const s1 = pn((u + wob) * 48, v * 8, 48, 8, 2), s2 = pn((u + wob) * 96, v * 16, 96, 16, 3), cl = fbm(u + wob, v, 12, 2, 4, 4); return [s1 * 0.4 + s2 * 0.3 + cl * 0.3, cl * 0.7 + s1 * 0.3]; }],
  scales: [3.0, (u, v) => { const w = worley(u, v, 8, 21, 0.7), e = w[1] - w[0], id = w[2], c = sm(0.02, 0.3, e), dome = 1 - sm(0, 0.8, w[0]); return [c * (0.6 + 0.4 * dome) * (0.85 + 0.15 * fbm(u, v, 16, 2, 3)), c * (0.35 + 0.65 * id)]; }],
  wood: [1.5, (u, v) => { const d = fbm(u, v, 2, 3, 5) * 3; const r = fr(u * 8 + d); const g = pn(u * 64, v * 4, 64, 4, 2); const ring = sm(0, 0.7, r) * sm(1, 0.8, r); return [ring * 0.5 + g * 0.5, ring * 0.6 + g * 0.4]; }],
  cookie: [3.0, (u, v) => { const w = worley(u, v, 16, 4), pit = sm(0.1, 0.5, w[0]); const n = fbm(u, v, 8, 4, 6); return [pit * 0.5 + n * 0.5, fbm(u, v, 4, 3, 12) * 0.7 + pit * 0.3]; }],
  mail: [3.5, (u, v) => { const N = 8; let h = 0; const y = v * N * 1.0, j0 = Math.floor(y * 1);
    for (let b = -1; b <= 1; b++) { const j = j0 + b, off = (j & 1) * 0.5, x = u * N + off, i0 = Math.floor(x); for (let a = -1; a <= 1; a++) { const dx = x - (i0 + a + 0.5), dy = (y - (j + 0.5)) * 1.0, d = Math.hypot(dx, dy), r = 1 - Math.abs(d - 0.55) / 0.17; if (r > 0) h = Math.max(h, Math.sqrt(r) * (0.75 + 0.25 * Math.sin(Math.atan2(dy, dx) + (j & 1) * 3))); } }
    return [h, h > 0 ? 0.6 + 0.4 * h : 0]; }],
  brocade: [1.8, (u, v) => { // damask-like ogee motif
    const x = fr(u * 2) - 0.5, y = fr(v * 2) - 0.5, ax = Math.abs(x), ay = Math.abs(y);
    const ogee = Math.abs(ax - (0.22 + 0.16 * Math.cos(y * TAU))); const r = Math.hypot(x, y * 0.8), an = Math.atan2(y, ax);
    const petal = r - (0.13 + 0.05 * Math.cos(an * 6)); const x2 = fr(u * 2 + 0.5) - 0.5, y2 = fr(v * 2 + 0.5) - 0.5, r2 = Math.hypot(x2, y2), leaf = Math.abs(Math.hypot(Math.abs(x2) - 0.06, y2) - 0.07);
    const m = Math.max(sm(0.035, 0.015, ogee), sm(0.01, -0.01, petal) * (0.6 + 0.4 * sm(0.02, 0.05, r)), sm(0.025, 0.01, leaf) * sm(0.2, 0.1, r2), sm(0.03, 0.01, Math.abs(ax + ay - 0.5) ) * 0);
    const wv = 0.5 + 0.5 * Math.sin(u * TAU * 64) * Math.sin(v * TAU * 64); return [m * 0.8 + wv * 0.2, m]; }],
  knit: [3.0, (u, v) => { const x = fr(u * 8) - 0.5, y = fr(v * 10 + Math.abs(x) * 1.2); const h = Math.sin(y * Math.PI) * sm(0.5, 0.3, Math.abs(x)) * (0.6 + 0.4 * sm(0, 0.1, Math.abs(x))); return [h, 0.3 + 0.7 * h * (0.7 + 0.3 * fbm(u, v, 4, 2, 3))]; }],
  bark: [4.0, (u, v) => { const wob = (fbm(u, v, 3, 3, 2) - 0.5) * 0.15; const n = fbm(u + wob, v, 10, 4, 7, 2); const ridge = 1 - Math.abs(n - 0.5) * 2; const f = fbm(u, v, 24, 3, 9, 8); const h = sm(0.2, 0.9, 1 - ridge * 0.9 + (n - 0.5)) ; return [clamp01(h * 0.75 + f * 0.25), clamp01(h * 0.7 + f * 0.3)]; }],
  quilt: [3.0, (u, v) => { const a = fr((u + v) * 4), b = fr((u - v) * 4 + 8); const h = Math.pow(Math.sin(a * Math.PI) * Math.sin(b * Math.PI), 0.5); const wv = 0.5 + 0.5 * Math.sin(u * TAU * 48); return [h * 0.92 + wv * 0.08, 0.35 + 0.65 * h]; }],
  feather: [2.5, (u, v) => { const N = 6, y = v * N, j = Math.floor(y); let h = 0, m = 0; for (let b = 1; b >= -1; b--) { const jj = j + b, x = u * N + (jj & 1) * 0.5, i = Math.floor(x), dx = fr(x) - 0.5, dy = y - jj; const d = Math.hypot(dx * 1.1, Math.max(0, dy - 0.6) * 1.2); if (d < 0.55 && dy > -0.5) { h = 0.3 + 0.7 * clamp01(dy / 1.1) * sm(0.55, 0.45, d); m = 0.4 + 0.6 * clamp01(dy) + 0.1 * Math.sin((Math.abs(dx) * 2 + dy) * 40); break; } } return [h, clamp01(m)]; }],
  noise: [1.5, (u, v) => { const n = fbm(u, v, 4, 5, 41); const w = worley(u, v, 6, 43); return [n, clamp01((fbm(u, v, 6, 4, 77) - 0.5) * 1.8 + 0.5 + (0.5 - w[0]) * 0.3)]; }],
  wool: [2.5, (u, v) => { const n = fbm(u, v, 16, 3, 5); const t = 0.5 + 0.5 * Math.sin((u + v) * TAU * 24); return [n * 0.7 + t * 0.3, fbm(u, v, 6, 4, 15) * 0.8 + n * 0.2]; }],
  trim: [3.0, (u, v) => { // repeating embroidered band along u, across v in 0..1
    const x = fr(u * 4) - 0.5, y = v - 0.5, edge = sm(0.06, 0.03, Math.abs(Math.abs(y) - 0.4)); const dia = Math.abs(x) + Math.abs(y); const m = Math.max(edge, sm(0.05, 0.02, Math.abs(dia - 0.28)), sm(0.1, 0.07, dia));
    const tw = 0.5 + 0.5 * Math.sin((u * 64 + v * 16) * TAU); return [m * (0.75 + 0.25 * tw) + 0.1 * tw, m]; }],
  leaf: [3.0, (u, v) => { const w = worley(u, v, 7, 51), e = sm(0, 0.5, w[1] - w[0]), id = w[2]; const w2 = worley(u, v, 13, 52); const e2 = sm(0, 0.4, w2[1] - w2[0]); return [e * 0.6 + e2 * 0.4, clamp01(id * 0.5 + e * 0.3 + w2[2] * 0.2)]; }],
};
function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

export function bakeLayer(name, N) {
  const [str, f] = GEN[name], H = new Float32Array(N * N), A = new Float32Array(N * N), out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const r = f((i + 0.5) / N, (j + 0.5) / N); H[j * N + i] = r[0]; A[j * N + i] = r[1]; }
  const k = str * N / 128;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, dx = (H[j * N + ((i + 1) % N)] - H[j * N + ((i + N - 1) % N)]) * k, dy = (H[((j + 1) % N) * N + i] - H[((j + N - 1) % N) * N + i]) * k;
    const l = Math.hypot(dx, dy, 1);
    out[o * 4] = 127.5 - dx / l * 127.5; out[o * 4 + 1] = 127.5 - dy / l * 127.5; out[o * 4 + 2] = clamp01(H[j * N + i]) * 255; out[o * 4 + 3] = clamp01(A[j * N + i]) * 255;
  }
  return out;
}

let shared = null;
export function detailTexture(N = 256) {
  if (shared) return shared;
  const data = new Uint8Array(N * N * 4 * LAYERS.length);
  LAYERS.forEach((n, i) => data.set(bakeLayer(n, N), i * N * N * 4));
  const t = new THREE.DataArrayTexture(data, N, N, LAYERS.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (shared = t);
}
