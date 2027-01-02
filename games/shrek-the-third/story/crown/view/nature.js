// Outdoor scenery for crown sets: leafy trees, reeds, terrain, distant hills, ground decals.
import * as THREE from '../../../vendor/three.module.min.js';
import { canvasTex } from './paint.js';
import { rng, fbm2, noise2 } from '../../../core/math.js';
const TAU = Math.PI * 2, PI = Math.PI;

// One shared atlas of cut-out foliage: 0 broad leaves, 1 frond, 2 willow strands, 3 grass/reeds.
let atlasTex;
const CELL = i => { const u = (i % 2) * 0.5, v = i < 2 ? 0.5 : 0; return [u + 0.004, v + 0.004, u + 0.496, v + 0.496]; };
function atlas() {
  return (atlasTex ||= canvasTex(1024, 1024, (x, W, H, r) => {
    const cell = (i, f) => { x.save(); x.translate((i % 2) * 512, i < 2 ? 0 : 512); x.beginPath(); x.rect(4, 4, 504, 504); x.clip(); f(); x.restore(); };
    const grey = k => { const c = Math.round(255 * k); return `rgb(${c},${c},${Math.round(c * 0.92)})`; };
    const leaf = (cx, cy, l, a, k) => { x.save(); x.translate(cx, cy); x.rotate(a); x.fillStyle = grey(k); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -l * 0.42, l, 0); x.quadraticCurveTo(l * 0.5, l * 0.42, 0, 0); x.fill(); x.strokeStyle = grey(k * 0.75); x.lineWidth = 2; x.beginPath(); x.moveTo(0, 0); x.lineTo(l * 0.9, 0); x.stroke(); x.restore(); };
    cell(0, () => {
      x.strokeStyle = grey(0.45); x.lineWidth = 5; for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + Math.cos(a) * 170, 256 + Math.sin(a) * 170); x.stroke(); }
      for (let i = 0; i < 150; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 195; leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, 38 + r() * 26, a + r.range(-1, 1), 0.55 + 0.45 * (i / 150) * r.range(0.7, 1)); }
    });
    cell(1, () => { // frond along +x
      for (let i = 0; i < 34; i++) { const t = i / 34, px = 20 + t * 470, l = 150 * Math.sin(PI * Math.min(1, t * 1.1 + 0.08)) + 20; for (const s of [-1, 1]) { x.fillStyle = grey(0.7 + r() * 0.3); x.beginPath(); x.moveTo(px, 256); x.quadraticCurveTo(px + 30, 256 + s * l * 0.6, px + 50, 256 + s * l); x.quadraticCurveTo(px + 14, 256 + s * l * 0.6, px + 12, 256); x.fill(); } }
      x.strokeStyle = grey(0.6); x.lineWidth = 8; x.beginPath(); x.moveTo(10, 256); x.lineTo(500, 256); x.stroke();
    });
    cell(2, () => { for (let i = 0; i < 16; i++) { const px = 30 + i * 30 + r() * 10, L = 300 + r() * 190; x.strokeStyle = grey(0.5); x.lineWidth = 3; x.beginPath(); x.moveTo(px, 8); x.lineTo(px + 6, L); x.stroke(); for (let y = 10; y < L; y += 16) leaf(px + y / L * 6, y, 30, PI / 2 + (y % 32 ? 0.5 : -0.5), 0.6 + r() * 0.4); } });
    cell(3, () => { for (let i = 0; i < 46; i++) { const px = 60 + r() * 390, L = 200 + r() * 290, lean = (px - 256) * 0.5 + r.range(-40, 40); x.fillStyle = grey(0.55 + r() * 0.45); x.beginPath(); x.moveTo(px - 8, 508); x.quadraticCurveTo(px, 508 - L * 0.6, px + lean, 508 - L); x.quadraticCurveTo(px + 8, 508 - L * 0.5, px + 8, 508); x.fill(); } });
  }));
}
const cache = new WeakMap();
function foliage(S) {
  let f = cache.get(S); if (f) return f;
  const m = S.own(S.mats.custom({ map: atlas(), vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 }, { kind: 'foliage', wind: 0.5, softNormals: true, sss: 0.6 }));
  f = { m, specs: {} }; cache.set(S, f); return f;
}
const leafSpec = (S, col) => { const f = foliage(S); return (f.specs[col] ||= { mat: f.m, vc: true, color: col }); };

// A cut-out quad centred at c, spanning axes U and V (half extents), with a shared normal n.
function quad(G, spec, cell, c, U, V, n, k = 1, k0 = k) {
  G.use(spec); const [u0, v0, u1, v1] = CELL(cell), i = G.b.count;
  const P = (a, b, u, v, kk) => G.v(c[0] + U[0] * a + V[0] * b, c[1] + U[1] * a + V[1] * b, c[2] + U[2] * a + V[2] * b, n[0], n[1], n[2], u, v, kk);
  P(-1, -1, u0, v0, k0); P(1, -1, u1, v0, k0); P(1, 1, u1, v1, k); P(-1, 1, u0, v1, k); G.quadI(i, i + 1, i + 2, i + 3);
}
// A cloud of leaf cards around a centre.
export function canopy(S, G, c, rx, ry, rz, col = '#5a8a34', o = {}) {
  const r = rng(o.seed || Math.round(c[0] * 13 + c[2] * 7 + c[1]) + 1000), spec = leafSpec(S, col);
  const n = Math.round((o.n || 26) * (S.detail < 1 ? 0.4 : S.detail < 2 ? 0.7 : 1)), size = (o.size || Math.max(rx, rz) * 0.55);
  if (o.core !== false) G.ball('l' + col, c[0], c[1], c[2], rx * 0.72, ry * 0.72, rz * 0.72, { seg: 8, lump: 0.15, seed: c[0], shade: true });
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, e = Math.asin(r.range(-0.7, 1)), d = [Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)], q = r.range(0.7, 1.0);
    const p = [c[0] + d[0] * rx * q, c[1] + d[1] * ry * q, c[2] + d[2] * rz * q];
    const t = r() * TAU, s = size * r.range(0.75, 1.25);
    let U = [-Math.sin(a + t * 0.3), r.range(-0.4, 0.4), Math.cos(a + t * 0.3)], V = [d[0] * 0.5 + r.range(-0.5, 0.5), 1, d[2] * 0.5 + r.range(-0.5, 0.5)];
    U = U.map(v => v * s); V = V.map(v => v * s);
    const k = 0.6 + 0.5 * (d[1] * 0.5 + 0.5);
    quad(G, spec, 0, p, U, V, [d[0], d[1] + 0.4, d[2]], k * 1.1, k * 0.8);
  }
}
export function tree(S, G, x, y, z, h = 8, o = {}) {
  const r = rng(o.seed || Math.round(x * 31 + z * 17) + 5000), col = o.color || '#5a8a34', bark = o.bark || 'b#6a5040', R = o.r || h * 0.34, tr = h * 0.035;
  const top = [x + r.range(-0.4, 0.4), y + h * 0.55, z + r.range(-0.4, 0.4)];
  G.tube(bark, [[x, y - 0.4, z], [x, y + h * 0.25, z], top], u => tr * (1.5 - u * 0.8), { seg: 8, steps: 5 });
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(); G.tube(bark, [[x, y + h * 0.4, z], [x + Math.cos(a) * R * 0.35, y + h * 0.55, z + Math.sin(a) * R * 0.35], [x + Math.cos(a) * R * 0.6, y + h * 0.68, z + Math.sin(a) * R * 0.6]], u => tr * (0.6 - u * 0.45), { seg: 5, steps: 4 }); }
  canopy(S, G, [top[0], y + h * 0.7, top[2]], R, R * 0.8, R, col, { n: o.n || 34, seed: Math.round(x * 7 + z * 3) + 900 });
}
export function bush(S, G, x, y, z, R = 1, col = '#4a7a34') { canopy(S, G, [x, y + R * 0.5, z], R, R * 0.7, R, col, { n: 12, size: R * 0.7 }); }
export function cypress(S, G, x, y, z, h = 8, col = '#34552c') {
  G.cyl('b#4a3424', x, y, z, 0.18, 1.2, { seg: 6 });
  G.lathe('l' + col, x, y + 0.6, z, [[0.2, 0], [h * 0.09, h * 0.12], [h * 0.1, h * 0.35], [h * 0.07, h * 0.65], [h * 0.03, h * 0.88], [0, h]], { seg: 10 });
  if (S.detail >= 1) { const r = rng(Math.round(x * 3 + z * 11) + 700), spec = leafSpec(S, col); for (let i = 0; i < 16; i++) { const t = r() * 0.9, a = r() * TAU, rad = h * 0.1 * Math.sin(PI * Math.min(1, t * 0.95 + 0.12)), s = h * 0.06; quad(G, spec, 0, [x + Math.cos(a) * rad, y + 0.8 + t * h, z + Math.sin(a) * rad], [-Math.sin(a) * s, 0, Math.cos(a) * s], [0, s * 1.6, 0], [Math.cos(a), 0.3, Math.sin(a)], 1.05, 0.75); } }
}
export function palm(S, G, x, y, z, h = 10, seed = 1) {
  const r = rng(seed), lx = r.range(-0.7, 0.7), lz = r.range(-0.7, 0.7), top = [x + lx, y + h, z + lz], spec = leafSpec(S, '#6a8a3a');
  G.tube('b#8a7868', [[x, y - 0.2, z], [x + lx * 0.3, y + h * 0.5, z + lz * 0.3], top], u => 0.3 - u * 0.1 + (u < 0.08 ? 0.08 : 0), { seg: 8, steps: 8 });
  G.lathe('b#6a5844', top[0], top[1] - 1.4, top[2], [[0.22, 0], [0.45, 0.7], [0.4, 1.3], [0.1, 1.6]], { seg: 8 });
  const n = S.detail < 1 ? 7 : 12, [u0, v0, u1, v1] = CELL(1);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r() * 0.4, L = r.range(2.8, 3.8), up = i % 2 ? 1.3 : 0.5, c = Math.cos(a), s = Math.sin(a);
    G.use(spec); const i0 = G.b.count, m = 6;
    for (let k = 0; k <= m; k++) { const t = k / m, d = t * L, py = top[1] + up * Math.sin(t * 2.4) - t * t * 1.8; for (const sd of [-1, 1]) G.v(top[0] + c * d - s * sd * 1.1, py - 0.25, top[2] + s * d + c * sd * 1.1, c * 0.3, 1, s * 0.3, u0 + (u1 - u0) * t, sd < 0 ? v0 : v1, 0.75 + t * 0.35); }
    for (let k = 0; k < m; k++) { const q = i0 + k * 2; G.quadI(q, q + 1, q + 3, q + 2); }
  }
}
export function deadTree(G, x, y, z, h = 7, o = {}) {
  const r = rng(o.seed || Math.round(x * 5 + z * 9) + 300), bark = o.bark || 'b#5a4a40';
  const br = (p, d, L, rad, depth) => {
    const q = [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L], m = [(p[0] + q[0]) / 2 + r.range(-0.2, 0.2) * L * 0.5, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + r.range(-0.2, 0.2) * L * 0.5];
    G.tube(bark, [p, m, q], u => rad * (1 - u * 0.45), { seg: depth > 1 ? 6 : 4, steps: 3 });
    if (depth > 0) for (let i = 0; i < (depth > 1 ? 3 : 2); i++) { const a = r() * TAU, t = r.range(0.5, 1.0); const nd = [d[0] * 0.5 + Math.cos(a) * t, d[1] * 0.8 + 0.2, d[2] * 0.5 + Math.sin(a) * t], l = Math.hypot(...nd); br(q, nd.map(v => v / l), L * 0.65, rad * 0.55, depth - 1); }
  };
  br([x, y - 0.3, z], [0, 1, 0], h * 0.45, h * 0.04, S_depth(G));
}
const S_depth = G => (G.detail < 1 ? 2 : 3);
export function willow(S, G, x, y, z, h = 9, o = {}) {
  const r = rng(o.seed || Math.round(x * 3 + z * 5) + 800), col = o.color || '#6a7a3a', bark = o.bark || 'b#5a4a3a', R = h * 0.42, spec = leafSpec(S, col);
  const lean = [r.range(-1, 1), r.range(-1, 1)], top = [x + lean[0], y + h * 0.5, z + lean[1]];
  G.tube(bark, [[x, y - 0.5, z], [x + lean[0] * 0.2, y + h * 0.25, z + lean[1] * 0.5], top], u => h * 0.07 * (1.4 - u * 0.8), { seg: 9, steps: 6 });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(); G.tube(bark, [[x, y + 0.8, z], [x + Math.cos(a) * 1.0, y + 0.2, z + Math.sin(a) * 1.0], [x + Math.cos(a) * 1.8, y - 0.4, z + Math.sin(a) * 1.8]], u => h * 0.035 * (1 - u * 0.7), { seg: 5, steps: 3 }); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(); G.tube(bark, [top, [top[0] + Math.cos(a) * R * 0.5, y + h * 0.8, top[2] + Math.sin(a) * R * 0.5], [top[0] + Math.cos(a) * R * 0.95, y + h * 0.75, top[2] + Math.sin(a) * R * 0.95]], u => h * 0.03 * (1 - u * 0.8), { seg: 5, steps: 5 }); }
  canopy(S, G, [top[0], y + h * 0.82, top[2]], R, R * 0.45, R, col, { n: 22 });
  const n = S.detail < 1 ? 8 : 20;
  for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.3, d = R * r.range(0.75, 1.05), L = h * r.range(0.35, 0.55), w = R * 0.4; quad(G, spec, 2, [top[0] + Math.cos(a) * d, y + h * 0.8 - L / 2, top[2] + Math.sin(a) * d], [-Math.sin(a + 0.4) * w, 0, Math.cos(a + 0.4) * w], [0, L / 2, 0], [Math.cos(a), 0.4, Math.sin(a)], 1.0, 0.7); }
}
// Hanging moss strands.
export function moss(S, G, x, y, z, w = 1.5, L = 2.5, col = '#8a9a6a', a = 0) { quad(G, leafSpec(S, col), 2, [x, y - L / 2, z], [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], [0, L / 2, 0], [0, 1, 0], 1, 0.8); }
export function tuft(S, G, x, y, z, h = 0.8, col = '#6a8a3a', a = x * 3.1) {
  const spec = leafSpec(S, col), w = h * 0.6;
  for (const t of [a, a + 1.57]) quad(G, spec, 3, [x, y + h / 2 - 0.05, z], [Math.cos(t) * w, 0, Math.sin(t) * w], [0, h / 2, 0], [0, 1, 0], 1.1, 0.6);
}
export function reeds(S, G, x, y, z, n = 8, h = 1.8, seed = 1) {
  const r = rng(seed); tuft(S, G, x, y, z, h, '#6a7a40', r() * 3);
  for (let i = 0; i < (S.detail < 1 ? n >> 1 : n); i++) { const px = x + r.range(-0.5, 0.5), pz = z + r.range(-0.5, 0.5), hh = h * r.range(0.8, 1.3), tx = px + r.range(-0.15, 0.15), tz = pz + r.range(-0.15, 0.15); if (i % 2) { G.cyl('f#5a6a30', px, y - 0.2, pz, 0.014, hh + 0.2, { seg: 3, open: true }); G.cyl('f#5a3a20', px, y + hh - 0.35, pz, 0.035, 0.25, { seg: 5 }); } }
}
export function lilypad(G, x, y, z, r = 0.5, flower, a = x) {
  G.lathe('k#4a6a34', x, y, z, [[r, 0], [r, 0.02], [0, 0.02]], { a0: a, a1: a + 5.9, seg: 10 });
  if (flower) for (let i = 0; i < 6; i++) G.rot(x, y + 0.03, z, 0.8, i, 0, () => G.ball('k' + flower, 0, r * 0.2, 0, r * 0.1, r * 0.22, r * 0.05, { seg: 5 }));
}
export function fern(S, G, x, y, z, s = 1, col = '#4a7a34') {
  const spec = leafSpec(S, col), [u0, v0, u1, v1] = CELL(1);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + x, c = Math.cos(a), sn = Math.sin(a); G.use(spec); const i0 = G.b.count; for (let k = 0; k <= 3; k++) { const t = k / 3, d = t * s, py = y + Math.sin(t * 2.3) * s * 0.6; for (const sd of [-1, 1]) G.v(x + c * d - sn * sd * s * 0.35, py, z + sn * d + c * sd * s * 0.35, 0, 1, 0, u0 + (u1 - u0) * t, sd < 0 ? v0 : v1, 0.7 + t * 0.4); } for (let k = 0; k < 3; k++) { const q = i0 + k * 2; G.quadI(q, q + 1, q + 3, q + 2); } }
}
export function flowers(G, x, y, z, r = 0.6, cols = ['#e85a7a', '#f4f0f0', '#f0c040'], n = 10) {
  const R = rng(Math.round(x * 17 + z * 3) + 4000);
  for (let i = 0; i < (G.detail < 1 ? n >> 1 : n); i++) { const a = R() * TAU, d = Math.sqrt(R()) * r, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, h = R.range(0.2, 0.45); G.face('f#3a6a2a', [[px - 0.015, y, pz], [px + 0.015, y, pz], [px, y + h, pz]]); G.face('f#3a6a2a', [[px + 0.015, y, pz], [px - 0.015, y, pz], [px, y + h, pz]]); G.lathe('k' + R.pick(cols), px, y + h - 0.03, pz, [[0, 0], [0.08, 0.04], [0, 0.07]], { seg: 5 }); }
}
export function mushrooms(G, x, y, z, s = 1, col = 'k#b83a2a') { for (let i = 0; i < 3; i++) { const k = s * (1 - i * 0.25), px = x + Math.cos(i * 2.3) * 0.2 * s, pz = z + Math.sin(i * 2.3) * 0.2 * s; G.cyl('k#e8dcc0', px, y, pz, 0.04 * k, 0.2 * k, { seg: 6 }); G.dome(col, px, y + 0.18 * k, pz, 0.14 * k, 0.1 * k, { seg: 10 }); } }
export function hedge(S, G, x0, z0, x1, z1, y = 0, h = 1.2, w = 1, col = '#3e6a30') {
  const L = Math.hypot(x1 - x0, z1 - z0), a = Math.atan2(-(z1 - z0), x1 - x0);
  G.at((x0 + x1) / 2, y, (z0 + z1) / 2, a, () => {
    G.box('l' + col, 0, 0, 0, L, h, w, { b: 0.15 });
    if (S.detail >= 1) { const spec = leafSpec(S, col), r = rng(Math.round(x0 + z0 * 7) + 600); for (let i = 0; i < L * 1.5; i++) { const px = r.range(-L / 2, L / 2), sd = i % 2 ? 1 : -1, s = 0.4; if (i % 3) quad(G, spec, 0, [px, r.range(0.3, h), sd * w * 0.52], [s, 0, 0.1], [0, s, 0], [0, 0.5, sd], 1.05, 0.7); else quad(G, spec, 0, [px, h + 0.03, 0], [s, 0.1, 0], [0, 0, s], [0, 1, 0], 1.1); } }
  });
}

// Terrain mesh with per-vertex colour. color(x, z, y, slope) -> [r,g,b] linear or hex.
const _c = new THREE.Color();
export const rgb = h => { _c.set(h); return [_c.r, _c.g, _c.b]; };
export const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function ground(S, [x0, z0, x1, z1], height, color, o = {}) {
  const G = o.G || S.G, n = Math.round((o.res || 96) * (S.detail < 1 ? 0.5 : 1)), m = Math.max(2, Math.round(n * (z1 - z0) / (x1 - x0)));
  const b = G.use((o.mat || 'grass') + '*#ffffff'), i0 = b.count, e = (x1 - x0) / n * 0.5;
  for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) {
    const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * j / m, y = height(x, z);
    const nx = height(x - e, z) - height(x + e, z), nz = height(x, z - e) - height(x, z + e), l = Math.hypot(nx, 2 * e, nz);
    const k = G.v(x, y, z, nx / l, 2 * e / l, nz / l, x, -z); let c = color(x, z, y, 1 - 2 * e / l); if (typeof c === 'string') c = rgb(c);
    b.c[k * 3] = c[0]; b.c[k * 3 + 1] = c[1]; b.c[k * 3 + 2] = c[2];
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = i0 + j * (n + 1) + i; G.quadI(a, a + n + 1, a + n + 2, a + 1); }
}
// A ring of rolling hills on the horizon.
export function hills(S, o = {}) {
  const R0 = o.r || 220, H = o.h || 50, seed = o.seed || 3, cx = o.x || 0, cz = o.z || 0, y0 = o.y || -5, col = o.color || '#4a6a3a', n = S.detail < 1 ? 48 : 96;
  const a0 = o.a0 ?? 0, a1 = o.a1 ?? TAU;
  S.G.noShadow(G => G.surf('l' + col, n, 5, (u, v) => {
    const a = a0 + (a1 - a0) * u, nz = fbm2(Math.cos(a) * 2 + 5, Math.sin(a) * 2 + 5, 4, seed) * 1.6 + 0.6, rr = R0 + v * R0 * 0.5;
    const taper = o.a1 !== undefined ? Math.sin(u * PI) : 1;
    return [cx + Math.sin(a) * rr, y0 + Math.sin(v * PI) * H * Math.max(0.15, nz) * taper, cz + Math.cos(a) * rr];
  }, { flip: true, su: R0 * 6, sv: 100, k: (u, v) => 0.7 + v * 0.5 }));
}
// Cheap distant forest.
export function farForest(S, G, n, pick, o = {}) {
  const r = rng(o.seed || 9);
  for (let i = 0; i < (S.detail < 1 ? n >> 1 : n); i++) {
    const p = pick(r, i); if (!p) continue; const [x, y, z] = p, h = (o.h || 12) * r.range(0.7, 1.3), col = 'l' + r.pick(o.cols || ['#3a5a30', '#4a6a34', '#2f4a2c']);
    if (o.pine !== false && r() < (o.pine ?? 0.5)) { G.lathe(col, x, y - 1, z, [[h * 0.25, h * 0.15], [h * 0.12, h * 0.5], [h * 0.17, h * 0.5], [0, h]], { seg: 6 }); }
    else { G.cyl('b#4a3a2a', x, y - 1, z, h * 0.04, h * 0.5, { seg: 4, open: true }); G.ball(col, x, y + h * 0.65, z, h * 0.35, h * 0.3, h * 0.35, { seg: 7, lump: 0.2, seed: i, shade: true }); }
  }
}

// ---- ground decals, drawn by us so they always show.
const DECALS = {
  stain: (x, w, h, r) => { for (let i = 0; i < 9; i++) { const px = w / 2 + r.range(-0.2, 0.2) * w, py = h / 2 + r.range(-0.2, 0.2) * h, rad = w * r.range(0.1, 0.28), g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, 'rgba(30,22,14,0.35)'); g.addColorStop(1, 'rgba(30,22,14,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } },
  scorch: (x, w, h, r) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, 'rgba(10,8,6,0.85)'); g.addColorStop(0.5, 'rgba(20,14,10,0.6)'); g.addColorStop(1, 'rgba(20,14,10,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.strokeStyle = 'rgba(10,8,6,0.5)'; for (let i = 0; i < 24; i++) { const a = r() * TAU; x.lineWidth = 2 + r() * 6; x.beginPath(); x.moveTo(w / 2, h / 2); x.lineTo(w / 2 + Math.cos(a) * w * 0.48 * r(), h / 2 + Math.sin(a) * h * 0.48 * r()); x.stroke(); } },
  crack: (x, w, h, r) => { x.strokeStyle = 'rgba(25,20,15,0.7)'; const br = (px, py, a, L, d) => { x.lineWidth = d * 1.3; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 6; i++) { a += r.range(-0.6, 0.6); px += Math.cos(a) * L / 6; py += Math.sin(a) * L / 6; x.lineTo(px, py); } x.stroke(); if (d > 1) for (let i = 0; i < 2; i++) br(px, py, a + r.range(-1, 1), L * 0.7, d - 1); }; for (let i = 0; i < 4; i++) br(w / 2, h / 2, i * 1.6 + r(), w * 0.2, 3); },
  moss: (x, w, h, r) => { for (let i = 0; i < 160; i++) { const a = r() * TAU, d = Math.sqrt(r()) * w * 0.4; x.fillStyle = `rgba(${60 + r() * 40},${90 + r() * 40},30,${0.5 * (1 - d / (w * 0.45))})`; x.beginPath(); x.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 3 + r() * 10, 0, 7); x.fill(); } },
  leaves: (x, w, h, r) => { for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * w * 0.42; x.fillStyle = r.pick(['#8a4a20', '#a86a28', '#6a3a1a', '#b88a30']); x.beginPath(); x.ellipse(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 7, 4, r() * 3, 0, 7); x.fill(); } },
  puddle: (x, w, h, r) => { for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(40,50,60,0.35)'; x.beginPath(); x.ellipse(w / 2 + r.range(-30, 30), h / 2 + r.range(-20, 20), 50 + r() * 30, 30 + r() * 20, r() * 3, 0, 7); x.fill(); } },
  drip: (x, w, h, r) => { for (let i = 0; i < 26; i++) { const px = r() * w, L = h * r.range(0.3, 1), g = x.createLinearGradient(0, 0, 0, L); g.addColorStop(0, 'rgba(25,20,12,0.4)'); g.addColorStop(1, 'rgba(25,20,12,0)'); x.fillStyle = g; x.fillRect(px, 0, 3 + r() * 12, L); } },
  splat: (x, w, h, r) => { x.fillStyle = 'rgba(90,140,40,0.8)'; x.beginPath(); x.arc(w / 2, h / 2, w * 0.2, 0, 7); x.fill(); for (let i = 0; i < 18; i++) { const a = r() * TAU, d = w * r.range(0.15, 0.42); x.beginPath(); x.arc(w / 2 + Math.cos(a) * d, h / 2 + Math.sin(a) * d, 3 + r() * 12, 0, 7); x.fill(); } },
};
const DK = Object.keys(DECALS); let decalTex;
function decals(S) {
  if (S._dec) return S._dec;
  decalTex ||= canvasTex(1024, 512, (x, W, H, r) => DK.forEach((k, i) => { x.save(); x.translate((i % 4) * 256, (i >> 2) * 256); x.beginPath(); x.rect(2, 2, 252, 252); x.clip(); DECALS[k](x, 256, 256, r); x.restore(); }));
  const m = S.own(S.mats.custom({ map: decalTex, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }, { kind: 'ground' }));
  return (S._dec = { mat: m, shadow: false });
}
const duv = k => { const i = Math.max(0, DK.indexOf(k)), u = (i % 4) / 4, v = i < 4 ? 0.5 : 0; return [u + 0.003, v + 0.006, u + 0.247, v + 0.494]; };
export function decal(S, kind, x, y, z, s = 2, rot = x * 1.7 + z) { if (S.detail < 1) return; S.G.at(x, y + 0.012, z, rot, () => S.G.floor(decals(S), -s / 2, -s / 2, s / 2, s / 2, 0, duv(kind))); }
// On a wall in the current frame of G (facing +Z).
export function wallDecal(S, kind, x, y, w, h = w, z = 0.015) { if (S.detail < 1) return; S.G.card(decals(S), x, y, z, w, h, duv(kind)); }
export { noise2, fbm2 };
