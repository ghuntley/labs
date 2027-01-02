// The machines of Trisolaris: consoles, cradles, projectors and memory stacks, built of machined shells,
// fitted panels, cabling and live displays. Each faces +z, toward whoever uses it.
import * as THREE from '../gfx/three.js';
import { geos, M, TX, artGeo, card } from './trisolaris_kit.js';
import { patch, shared, U } from '../gfx/mats.js';
import { COMMON } from '../gfx/glsl.js';
import { rng } from '../util.js';

const PI = Math.PI;
const SHELL = 0x8c929a, DARK = 0x3a3e45, TRIM = 0xb4b8bc, RUBBER = 0x17181b, BRASS = 0xa88a5c, COLD = 0x8cc8f0, WARM = 0xffa850;

// ---------------------------------------------------------------- shaping
// Catmull-Rom through points.
export function curve(P, n = 6) {
  const E = [P[0].map((v, i) => 2 * v - P[1][i]), ...P, P[P.length - 1].map((v, i) => 2 * v - P[P.length - 2][i])], out = [];
  for (let i = 1; i < E.length - 2; i++) for (let j = 0; j < n; j++) {
    const t = j / n; out.push(E[i].map((b, k) => { const a = E[i - 1][k], c = E[i + 1][k], d = E[i + 2][k]; return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); }));
  }
  out.push(P[P.length - 1]); return out;
}
// Round the corners of a closed outline.
function round(P, r, n = 3) {
  const out = [];
  P.forEach((b, i) => {
    const a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la / 2, lc / 2);
    const p = [b[0] + (a[0] - b[0]) / la * k, b[1] + (a[1] - b[1]) / la * k], q = [b[0] + (c[0] - b[0]) / lc * k, b[1] + (c[1] - b[1]) / lc * k];
    for (let j = 0; j <= n; j++) { const t = j / n, s = 1 - t; out.push([s * s * p[0] + 2 * s * t * b[0] + t * t * q[0], s * s * p[1] + 2 * s * t * b[1] + t * t * q[1]]); }
  });
  return out;
}
const area = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const ccw = P => area(P) < 0 ? P.slice().reverse() : P;

// Carry a closed section [[across, up], ...] along a path. scale(t) -> [across, up].
export function sweep(g, path, sec, { scale = () => [1, 1], up = [0, 1, 0], caps = true, sh } = {}) {
  sec = ccw(sec); const n = sec.length, L = path.length, U = new THREE.Vector3(...up), T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), F = [];
  let len = 0; const D = [0];
  for (let i = 0; i < L; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(L - 1, i + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(); A.crossVectors(U, T).normalize(); B.crossVectors(T, A);
    if (i) { len += Math.hypot(path[i][0] - a[0], path[i][1] - a[1], path[i][2] - a[2]); D.push(len); }
    const [sa, sb] = scale(i / (L - 1)), p = path[i];
    F.push(sec.map(([x, y]) => [p[0] + A.x * x * sa + B.x * y * sb, p[1] + A.y * x * sa + B.y * y * sb, p[2] + A.z * x * sa + B.z * y * sb]));
  }
  const per = [0]; for (let i = 0; i < n; i++) { const q = sec[(i + 1) % n]; per.push(per[i] + Math.hypot(q[0] - sec[i][0], q[1] - sec[i][1])); }
  g.grid(n, L - 1, (u, v, o, i, j) => { const p = F[j][i % n]; o[0] = p[0]; o[1] = p[1]; o[2] = p[2]; o[3] = sh ? sh(v, p) : 1; o[4] = per[i] / g.tile; o[5] = D[j] / g.tile; }, { wrap: true });
  if (caps) for (const [j, s] of [[0, -1], [L - 1, 1]]) {
    const a = path[Math.max(0, j - 1)], b = path[Math.min(L - 1, j + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize().multiplyScalar(s);
    const c = g.v(path[j][0], path[j][1], path[j][2], T.x, T.y, T.z, 0, 0, 0.9);
    F[j].forEach((p, i) => g.v(p[0], p[1], p[2], T.x, T.y, T.z, sec[i][0] / g.tile, sec[i][1] / g.tile, 0.9));
    for (let i = 0; i < n; i++) { const p = c + 1 + i, q = c + 1 + (i + 1) % n; s > 0 ? g.tri(c, p, q) : g.tri(c, q, p); }
  }
  return g;
}
const rsec = (w, h, r = Math.min(w, h) * 0.3, n = 2) => round([[w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]], r, n);

// A slab with rounded corners and eased edges, standing on y.
export function slab(g, x, y, z, w, h, d, r = 0.03, e = Math.min(0.012, h / 3, w / 4, d / 4), n = 3) {
  r = Math.max(r, e * 1.05);
  const ring = k => rsec(w - 2 * k, d - 2 * k, Math.max(0.002, r - k), n);
  const R = [[ring(e), 0], [ring(e * 0.3), e * 0.3], [ring(0), e], [ring(0), h - e], [ring(e * 0.3), h - e * 0.3], [ring(e), h]], m = R[0][0].length;
  g.grid(m, R.length - 1, (u, v, o, i, j) => { const p = R[j][0][i % m]; o[0] = x + p[0]; o[1] = y + R[j][1]; o[2] = z - p[1]; o[4] = u * (w + d) * 2 / g.tile; o[5] = -R[j][1] / g.tile; }, { wrap: true });
  for (const [j, s] of [[0, -1], [R.length - 1, 1]]) {
    const c = g.v(x, y + R[j][1], z, 0, s, 0, x / g.tile, z / g.tile);
    for (const p of R[j][0]) g.v(x + p[0], y + R[j][1], z - p[1], 0, s, 0, (x + p[0]) / g.tile, (z - p[1]) / g.tile);
    for (let i = 0; i < m; i++) { const p = c + 1 + i, q = c + 1 + (i + 1) % m; s > 0 ? g.tri(c, p, q) : g.tri(c, q, p); }
  }
  return g;
}
// The same slab stood upright, its face toward +z and centred on (x, y).
const plate = (g, x, y, z, w, h, t, r = 0.03, e) => g.at(x, y, z, 0, () => slab(g, 0, -t / 2, 0, w, t, h, r, e), 1, PI / 2);
// A turned body whose section is lobed three ways.
const lobed = (k = 0.12, n = 3, ph = 0) => (a, r) => r * (1 + k * Math.cos(a * n + ph));
const arc = (r, y, a0, a1, n = 16, cz = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.sin(a) * r, y, cz - Math.cos(a) * r]; });

// ---------------------------------------------------------------- displays
// One of eight displays. Faces +z in the builder's frame.
export function display(g, x, y, z, w, i, h = w * 0.625) { const u = (i % 2) / 2, v = ((i >> 1) % 4) / 4; card(g, x, y, z, w, h, [u + 0.002, v + 0.002, u + 0.498, v + 0.248]); }
function displayMat() {
  return shared('tridisplay', () => {
    const m = new THREE.MeshStandardMaterial({ map: TX.screens, emissiveMap: TX.screens, emissive: 0xffffff, emissiveIntensity: 1.25, color: 0x101010, roughness: 0.6 });
    m.userData.noShadow = true;
    return patch(m, 'decal', { key: 'tridisplay', frag: [['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { vec2 cell = floor(vMapUv * vec2(2., 4.)), q = fract(vMapUv * vec2(2., 4.)); float id = cell.x + cell.y * 2.;
        float rq = (fract(q.y - uTime * .12 + id * .37) - .5) * 14., roll = exp(-rq * rq);
        totalEmissiveRadiance *= .92 + .08 * sin(uTime * 1.3 + id * 2.) + roll * .5;
        if (id < .5 && q.x < .75 && q.y > .1) { // the trace is written afresh
          float w = fract(uTime * .2) * .75; totalEmissiveRadiance *= q.x < w ? 1. : .35; totalEmissiveRadiance += vec3(.1, .3, .4) * exp(-abs(q.x - w) * 120.) * .6; } }`]] });
  });
}

// ---------------------------------------------------------------- the workshop of a set
const SIZE = { console: [2.6, 1.1, -0.1, 1.8], cradle: [0.7, 0.8, 0, 1.6], emitter: [1.8, 1.8, 0, 1.05], keystone: [0.5, 0.5, 0, 1.05], stack: [1.1, 1.1, 0, 3.3], pod: [0.9, 0.9, 0, 2.4], dais: [5, 5, 0, 0.8] };

// Returns put(kind, x, z, ry, scale, opts) and the builders for anything else.
export function works(S) {
  if (S._works) return S._works;
  const W = { put(kind, x, z, ry = 0, s = 1, o = {}) {
    const [w, d, cz, h] = SIZE[kind];
    if (o.solid ?? true) S.L.solid(x + Math.sin(ry) * cz * s, z + Math.cos(ry) * cz * s, w * s, d * s, ry, h * s);
    if (!S.dry) W.at(x, o.y || 0, z, ry, () => BUILD[kind](W, rng(Math.round(x * 31 + z * 17) + 5), o), s);
    return W;
  } };
  S._works = W;
  if (S.dry) return W;
  const G = geos(S); W.hi = !S.k.lo && S.R.q.look !== 0; W.n = k => W.hi ? k : Math.max(6, Math.round(k * 0.5));
  W.shell = G(M.machined); W.hull = G(M.alloy); W.trim = G('metal'); W.soft = G('matte'); W.glass = G('gloss'); W.lamp = G(1.4); W.dim = G(0.6);
  W.scr = artGeo(S, displayMat);
  const all = [W.shell, W.hull, W.trim, W.soft, W.glass, W.lamp, W.dim, W.scr];
  W.at = (x, y, z, ry, f, s = 1, rx = 0, rz = 0) => { const go = i => i < all.length ? all[i].at(x, y, z, ry, () => go(i + 1), s, rx, rz) : f(); go(0); };
  const fin = S.finish.bind(S); S.finish = (...a) => { G.done(); return fin(...a); };
  return W;
}

// A framed display on its own, centred at the origin of the current frame.
function monitor(W, w, i, t = 0.05) {
  const h = w * 0.625, b = w * 0.035;
  plate(W.shell.color(DARK), 0, 0, -t / 2, w + b * 2, h + b * 2, t, b * 1.5);
  plate(W.trim.color(TRIM, 0.7), 0, 0, -t * 0.75, w + b * 2.6, h + b * 2.6, t * 0.3, b * 1.8);
  plate(W.shell.color(SHELL, 0.6), 0, 0, -t * 1.4, w * 0.5, h * 0.5, t, b * 2);
  display(W.scr, 0, 0, 0.003, w, i);
  if (W.hi) W.lamp.color(COLD).box(w / 2 - b * 2, -h / 2 - b * 0.7, 0.002, b * 1.5, b * 0.3, 0.004);
}
// A display hung from an arm that reaches back to `to`.
export function hung(S, x, y, z, w, a, i, { tilt = 0, to } = {}) {
  if (S.dry) return; const W = works(S);
  W.at(x, y, z, a, () => monitor(W, w, i, Math.max(0.05, w * 0.04)), 1, tilt);
  if (to) {
    const r = 0.02 + w * 0.012, back = d => [x - Math.sin(a) * d, y, z - Math.cos(a) * d], b = back(0.1 + w * 0.05), k = back(0.35 + w * 0.15);
    W.trim.color(TRIM, 0.6).tube(curve([b, k, [(k[0] + to[0]) / 2, (k[1] + to[1]) / 2, (k[2] + to[2]) / 2], to], 5), r, 8);
    W.shell.color(DARK).lathe([[0.001, -r * 2], [r * 2, -r], [r * 2, r], [0.001, r * 2]], 10, { x: k[0], y: k[1], z: k[2] });
    W.soft.color(RUBBER).tube(curve([[b[0], b[1] - r * 2, b[2]], [k[0], k[1] - 0.2, k[2]], [to[0], to[1] - r * 2, to[2]]], 6), r * 0.5, 6);
    W.shell.color(DARK).lathe([[0.001, -r * 2], [r * 2, -r], [r * 2, r], [0.001, r * 2]], 10, { x: b[0], y: b[1], z: b[2] });
  }
}

const cable = (W, P, r = 0.018, c = RUBBER) => W.soft.color(c).tube(curve(P, W.hi ? 6 : 3), r, W.hi ? 6 : 4);
function vents(W, x, y, z, w, h, n = 6) {
  W.soft.color(0x08090a).quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z]);
  if (W.hi) for (let i = 0; i < n; i++) W.shell.color(DARK, 1.3).box(x, y + (i + 0.3) * h / n, z + 0.008, w, h / n * 0.4, 0.016, { skip: 'k' });
}
function bolts(W, pts, r = 0.012) { if (W.hi) for (const p of pts) W.trim.color(TRIM, 0.8).lathe([[r, 0], [r, r * 0.5], [0.001, r * 0.7]], 6, { x: p[0], y: p[1], z: p[2] }); }

const BUILD = {
  // A crescent desk grown around its operator.
  console(W, R, o) {
    const cz = 1.0, A = 1.0, n = W.n(28);
    // the section runs outward from the operator, then up
    const body = round([[0.0, 0.06], [0.3, 0.06], [0.42, 0.9], [0.5, 1.72], [0.44, 1.8], [0.36, 1.78], [0.2, 1.12], [-0.3, 0.98], [-0.32, 0.92], [0.02, 0.8]], 0.05, W.hi ? 3 : 1);
    sweep(W.shell.color(SHELL, 0.8), arc(1.25, 0, -A, A, n, cz), body, { sh: (v, p) => 0.6 + 0.4 * Math.min(1, p[1] / 0.8) });
    sweep(W.soft.color(RUBBER), arc(1.4, 0, -A + 0.03, A - 0.03, n, cz), rsec(0.26, 0.14));
    sweep(W.trim.color(TRIM, 0.75), arc(0.95, 0.955, -A, A, n, cz), rsec(0.05, 0.07));
    sweep(W.trim.color(TRIM, 0.75), arc(1.69, 1.79, -A, A, n, cz), rsec(0.12, 0.05));
    sweep(W.dim.color(COLD), arc(1.262, 0.72, -A + 0.08, A - 0.08, n, cz), rsec(0.012, 0.018, 0.004, 1));
    // ribs down the back
    for (let i = 0; i <= 6; i++) {
      const a = -A + 0.04 + i / 6 * (2 * A - 0.08), P = (r, y) => [Math.sin(a) * r, y, cz - Math.cos(a) * r];
      sweep(W.shell.color(DARK), curve([P(1.6, 0), P(1.66, 0.5), P(1.7, 1.0), P(1.78, 1.7)], 4), rsec(0.07, 0.08), { up: [Math.sin(a), 0, -Math.cos(a)], scale: t => [1.2 - t * 0.5, 1.3 - t * 0.7] });
    }
    const k = 5;
    for (let i = 0; i < k; i++) {
      const a = (i - 2) * 0.39, P = (r, y) => [Math.sin(a) * r, y, cz - Math.cos(a) * r];
      W.at(...P(1.525, 1.46), -a, () => {
        plate(W.soft.color(RUBBER), 0, 0, 0, 0.56, 0.4, 0.04, 0.03);
        display(W.scr, 0, 0.01, 0.023, 0.5, ((o.i || 0) + i * 3) % 8);
        for (let j = 0; j < 4; j++) (j === i % 4 ? W.lamp.color(WARM) : W.dim.color(COLD)).box(-0.2 + j * 0.05, -0.185, 0.022, 0.03, 0.012, 0.006);
      }, 1, -0.24);
      // the working surface
      W.at(...P(1.2, 1.055), -a, () => {
        slab(W.shell.color(DARK), 0, -0.02, 0, 0.44, 0.035, 0.36, 0.04);
        const kind = (i + (o.i || 0)) % 3;
        if (kind === 0) { W.at(0, 0.017, 0, 0, () => display(W.scr, 0, 0, 0, 0.38, (i + 5) % 8, 0.28), 1, -PI / 2); }
        else if (kind === 1) {
          for (let u = 0; u < 6; u++) for (let v = 0; v < 4; v++) { const q = R(); (q < 0.12 ? W.lamp.color(WARM) : q < 0.4 ? W.dim.color(COLD) : W.soft.color(0x55585e)).box(-0.16 + u * 0.064, 0.015, -0.11 + v * 0.07, 0.045, 0.014, 0.045, { ch: W.hi ? 0.008 : 0 }); }
        } else {
          for (let u = 0; u < 5; u++) { const x = -0.15 + u * 0.075, z = R.range(-0.1, 0.1); W.soft.color(0x050505).box(x, 0.015, 0, 0.012, 0.003, 0.26); W.dim.color(COLD).box(x, 0.016, (z + 0.13) / 2, 0.006, 0.004, 0.13 - z); slab(W.trim.color(TRIM, 0.8), x, 0.015, z, 0.04, 0.025, 0.03, 0.008, 0.005, 1); }
        }
      }, 1, 0.27);
    }
    // end cheeks and the cables that feed it
    for (const s of [-1, 1]) {
      const a = s * (A + 0.01), P = (r, y) => [Math.sin(a) * r, y, cz - Math.cos(a) * r];
      sweep(W.shell.color(DARK), curve([P(1.3, 0), P(1.25, 0.5), P(1.05, 0.9), P(1.45, 1.15), P(1.66, 1.82)], 5), rsec(0.08, 0.16), { up: [Math.sin(a), 0, -Math.cos(a)], scale: t => [1, 1.4 - t * 0.8] });
      for (let j = 0; j < 3; j++) cable(W, [P(1.6 + j * 0.02, 0.5 + j * 0.12), P(1.85 + j * 0.05, 0.2), P(2.1 + j * 0.08, 0.02), P(2.8 + j * 0.1, 0.02)], 0.02, j === 1 ? 0x4a3a2a : RUBBER);
    }
  },

  // A seat for a long vigil: a padded shell on a sprung spine.
  cradle(W) {
    W.shell.color(DARK).lathe([[0.4, 0], [0.4, 0.03], [0.3, 0.07], [0.1, 0.12], [0.07, 0.3], [0.001, 0.3]], W.n(36), { mod: lobed(0.15) });
    W.trim.color(TRIM, 0.7).lathe([[0.06, 0.25], [0.06, 0.4], [0.1, 0.42]], 16);
    const spine = curve([[0, 0.5, 0.36], [0, 0.44, 0.12], [0, 0.45, -0.14], [0, 0.62, -0.32], [0, 1.0, -0.4], [0, 1.4, -0.38], [0, 1.72, -0.3]], W.hi ? 6 : 3);
    const wid = t => 0.2 + 0.13 * Math.sin(Math.min(1, t * 1.25) * PI) * (t < 0.45 ? 1 : 0.95) - (t > 0.8 ? (t - 0.8) * 0.5 : 0);
    const cup = (d, th) => { const s = []; for (let i = 0; i <= 10; i++) { const u = i / 5 - 1; s.push([u, u * u * d]); } for (let i = 10; i >= 0; i--) { const u = i / 5 - 1; s.push([u * 0.98, u * u * d - th]); } return s; };
    // travelling backward then up, the section's up axis faces the sitter
    sweep(W.shell.color(SHELL, 0.75), spine, cup(0.12, 0.035), { up: [0, 1, 0.6], scale: t => [wid(t), 1] });
    const inner = spine.slice(2, -2).map((p, i, a) => { const q = a[Math.min(a.length - 1, i + 1)], r = a[Math.max(0, i - 1)], dy = q[1] - r[1], dz = q[2] - r[2], l = Math.hypot(dy, dz) || 1; return [0, p[1] - dz / l * 0.03, p[2] + dy / l * 0.03]; });
    const seg = 7, per = Math.floor(inner.length / seg);
    for (let i = 0; i < seg; i++) { const part = inner.slice(i * per, i * per + per); if (part.length > 1) sweep(W.soft.color(0x3c3f46), part, cup(0.1, 0.04), { up: [0, 1, 0.6], scale: t => [wid((i + t) / seg) * 0.86, 0.7 + 0.5 * Math.sin(t * PI)] }); }
    sweep(W.trim.color(TRIM, 0.6), curve([[0, 0.38, 0], [0, 0.4, -0.25], [0, 0.7, -0.46], [0, 1.2, -0.5], [0, 1.6, -0.4]], 5), rsec(0.07, 0.04), { up: [1, 0, 0], scale: t => [1.2 - t * 0.6, 1.2 - t * 0.6] });
    for (const s of [-1, 1]) {
      W.trim.color(TRIM, 0.6).tube(curve([[s * 0.2, 0.42, -0.1], [s * 0.34, 0.55, -0.05], [s * 0.35, 0.66, 0.05]], 4), 0.018, 8);
      slab(W.soft.color(0x2c2e33), s * 0.35, 0.66, 0.08, 0.08, 0.04, 0.36, 0.035);
    }
  },

  // A projector table; its lens lies at 1.05.
  emitter(W, R, o) {
    const c = o.c || COLD, n = W.n(48);
    W.shell.color(DARK).lathe([[0.85, 0], [0.85, 0.06], [0.78, 0.1], [0.55, 0.16], [0.001, 0.16]], n, { mod: lobed(0.08) });
    W.shell.color(SHELL, 0.7).lathe(curve([[0.5, 0.14], [0.36, 0.35], [0.33, 0.55], [0.45, 0.75], [0.8, 0.9], [0.98, 0.95]], 4), n, { hard: false, mod: (a, r, y) => r * (1 + 0.1 * Math.cos(a * 3) * (1 - y)) });
    for (let i = 0; i < 6; i++) W.trim.color(TRIM, 0.55).lathe([[0.36 + (i > 3 ? (i - 3) * 0.05 : 0), 0.4 + i * 0.05], [0.4 + (i > 3 ? (i - 3) * 0.05 : 0), 0.41 + i * 0.05], [0.4 + (i > 3 ? (i - 3) * 0.05 : 0), 0.425 + i * 0.05], [0.36, 0.435 + i * 0.05]], n);
    W.shell.color(SHELL).lathe([[0.96, 0.93], [1.02, 0.97], [1.02, 1.03], [0.99, 1.06], [0.9, 1.06], [0.86, 1.03]], n);
    W.glass.color(0x0c1016).lathe([[0.87, 1.03], [0.001, 1.03]], n);
    for (const [r, w] of [[0.8, 0.012], [0.55, 0.006], [0.3, 0.01]]) W.lamp.color(c, 0.7).lathe([[r + w, 1.034], [r - w, 1.034]], n);
    if (W.hi) for (let i = 0; i < 36; i++) W.dim.color(c).at(0, 0, 0, i / 36 * PI * 2, () => W.dim.box(0, 1.031, 0.68, 0.008, 0.003, i % 3 ? 0.05 : 0.12));
    W.trim.color(TRIM).lathe([[0.16, 1.03], [0.14, 1.06], [0.08, 1.07]], 24); W.lamp.color(c).lathe([[0.08, 1.068], [0.001, 1.09]], 16);
    for (let i = 0; i < 3; i++) W.at(0, 0, 0, i / 3 * PI * 2, () => {
      sweep(W.shell.color(DARK, 1.2), curve([[0, 0.05, 0.85], [0, 0.3, 0.62], [0, 0.6, 0.6], [0, 0.9, 1.0], [0, 1.15, 1.1], [0, 1.38, 0.98]], 5), rsec(0.14, 0.08), { up: [0, 0, 1], scale: t => [1.3 - t * 0.9, 1.4 - t] });
      W.lamp.color(c).lathe([[0.001, 1.36], [0.025, 1.39], [0.001, 1.42]], 8, { z: 0.97 });
      cable(W, [[0.1, 0.1, 0.8], [0.12, 0.4, 0.52], [0.1, 0.7, 0.55], [0.08, 0.9, 0.85]], 0.02);
      W.at(0, 0, 0, PI / 3, () => bolts(W, [[-0.1, 0.155, 0.6], [0.1, 0.155, 0.6]]));
    });
    // a control pad on the rim
    W.at(0, 1.0, 0, 1.05, () => W.at(0, 0, 1.04, 0, () => { plate(W.shell.color(DARK), 0, 0, 0, 0.4, 0.16, 0.05); display(W.scr, -0.07, 0, 0.028, 0.2, 6); for (let i = 0; i < 3; i++) W.lamp.color(i ? c : WARM).box(0.08 + i * 0.035, -0.02, 0.028, 0.02, 0.04, 0.006); }, 1, -0.5));
  },

  // The transmit key; it sits at 1.05.
  keystone(W) {
    const n = W.n(30);
    W.shell.color(DARK).lathe([[0.3, 0], [0.3, 0.04], [0.22, 0.08], [0.001, 0.08]], n, { mod: lobed(0.12) });
    W.shell.color(SHELL, 0.75).lathe(curve([[0.2, 0.07], [0.1, 0.3], [0.09, 0.6], [0.14, 0.85], [0.27, 0.95]], 4), n, { hard: false, mod: lobed(0.14) });
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; W.trim.color(TRIM, 0.7).tube(curve([[0.24, 0.06], [0.13, 0.3], [0.12, 0.6], [0.18, 0.85], [0.3, 0.97]].map(([r, y]) => [Math.sin(a) * r, y, Math.cos(a) * r]), 4), 0.014, 6); }
    W.shell.color(DARK).lathe([[0.27, 0.94], [0.3, 0.97], [0.3, 1.0], [0.27, 1.02], [0.001, 1.02]], n, { mod: lobed(0.1) });
    W.trim.color(TRIM).lathe([[0.13, 1.02], [0.13, 1.04], [0.1, 1.05], [0.09, 1.03]], 32);
    W.lamp.color(0xff2a18).lathe([[0.085, 1.03], [0.085, 1.06], [0.07, 1.08], [0.001, 1.085]], 32);
    // a guard thrown open
    W.at(0, 1.03, -0.15, 0, () => { sweep(W.trim.color(BRASS, 0.7), Array.from({ length: 13 }, (_, i) => { const a = i / 12 * PI; return [Math.cos(a) * 0.14, 0.02, 0.15 + Math.sin(a) * 0.14 - 0.02]; }), rsec(0.015, 0.03)); W.trim.beam([-0.14, 0.02, 0], [-0.14, 0.02, 0.13], 0.008); W.trim.beam([0.14, 0.02, 0], [0.14, 0.02, 0.13], 0.008); }, 1, -1.3);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.3; W.lamp.color(i === 2 ? 0xff4020 : WARM, 0.6).box(Math.sin(a) * 0.2, 1.02, Math.cos(a) * 0.2, 0.02, 0.008, 0.02); }
  },

  // A memory stack: cassettes racked around a lit core.
  stack(W, R, o) {
    const c = o.c || COLD, n = W.n(24);
    W.shell.color(DARK).lathe([[0.62, 0], [0.62, 0.15], [0.55, 0.22], [0.001, 0.22]], n, { mod: lobed(0.1) });
    W.soft.color(0x101114).lathe([[0.36, 0.2], [0.36, 3.0]], 12);
    W.dim.color(c, 0.8).lathe([[0.37, 0.4], [0.37, 2.8]], 12);
    for (let i = 0; i < 3; i++) W.at(0, 0, 0, i / 3 * PI * 2, () => {
      sweep(W.shell.color(SHELL, 0.8), curve([[0, 0.1, 0.62], [0, 0.6, 0.56], [0, 2.6, 0.56], [0, 3.1, 0.42], [0, 3.35, 0.1]], 5), rsec(0.16, 0.12), { up: [0, 0, 1], scale: t => [1.2 - t * 0.6, 1.2 - t * 0.5] });
      W.at(0, 0, 0, PI / 3, () => {
        const rows = W.hi ? 14 : 7, hgt = 2.5 / rows;
        for (let j = 0; j < rows; j++) {
          const y = 0.35 + j * hgt, q = R(), out = q < 0.08 ? 0.08 : 0;
          if (W.hi) plate(W.shell.color(q < 0.5 ? DARK : SHELL, q < 0.5 ? 1.3 : 0.6), 0, y + hgt / 2, 0.42 + out, 0.5, hgt - 0.025, 0.1, 0.02, 0.008);
          else W.shell.color(DARK, 1.3).box(0, y, 0.42, 0.5, hgt - 0.03, 0.1);
          if (q > 0.85) display(W.scr, -0.08, y + hgt / 2, 0.473 + out, Math.min(0.26, (hgt - 0.05) * 1.6), R.int(0, 7));
          else for (let k = 0; k < (W.hi ? 6 : 2); k++) if (R() < 0.6) (R() < 0.15 ? W.lamp.color(WARM) : W.dim.color(c)).box(-0.2 + k * 0.03, y + hgt * 0.4, 0.472 + out, 0.016, 0.016, 0.006);
          if (W.hi) for (let k = 0; k < 4; k++) W.soft.color(0x0a0a0a).box(0.08 + k * 0.035, y + hgt * 0.25, 0.471 + out, 0.015, hgt * 0.5, 0.004);
        }
      });
    });
    W.trim.color(TRIM, 0.6).lathe([[0.2, 3.0], [0.2, 3.3], [0.12, 3.4], [0.001, 3.4]], 16);
    for (let i = 0; i < 3; i++) cable(W, [[(i - 1) * 0.08, 3.35, 0], [(i - 1) * 0.1, 3.7, -0.2], [(i - 1) * 0.15, 3.8, -0.9]], 0.03);
  },

  // A life-support vessel in a cage.
  pod(W, R, o) {
    const c = o.c || 0x70d0b0, n = W.n(32);
    W.shell.color(DARK).lathe([[0.48, 0], [0.48, 0.12], [0.4, 0.2], [0.36, 0.4], [0.3, 0.45]], n);
    W.shell.color(SHELL, 0.8).lathe([[0.3, 1.95], [0.38, 2.0], [0.4, 2.12], [0.3, 2.25], [0.12, 2.35], [0.1, 2.5], [0.001, 2.5]], n);
    W.glass.color(0x0e1a1c).lathe(curve([[0.28, 0.44], [0.33, 0.8], [0.33, 1.6], [0.28, 1.96]], 4), n, { hard: false });
    for (let i = 0; i < 6; i++) W.at(0, 0, 0, i / 6 * PI * 2, () => W.dim.color(c, 0.9).box(0, 0.7, 0.331, 0.03, 1.0, 0.01));
    for (const y of [0.6, 1.2, 1.8]) W.trim.color(TRIM, 0.7).lathe([[0.31, y - 0.03], [0.355, y - 0.02], [0.355, y + 0.02], [0.31, y + 0.03]], n);
    for (let i = 0; i < 3; i++) W.at(0, 0, 0, i / 3 * PI * 2 + 0.5, () => {
      sweep(W.shell.color(SHELL, 0.7), curve([[0, 0.1, 0.44], [0, 0.6, 0.42], [0, 1.8, 0.42], [0, 2.2, 0.36]], 4), rsec(0.08, 0.05), { up: [0, 0, 1] });
      W.trim.color(BRASS, 0.8).tube(curve([[0.12, 0.3, 0.36], [0.16, 0.5, 0.46], [0.16, 1.0, 0.46], [0.12, 1.2, 0.36]], 4), 0.015, 6);
    });
    W.at(0, 0.3, 0.39, 0, () => { plate(W.shell.color(DARK), 0, 0, 0, 0.24, 0.14, 0.04); display(W.scr, 0, 0, 0.023, 0.2, 6, 0.11); });
    cable(W, [[0, 2.45, 0], [0, 2.8, -0.1], [0.1, 3.0, -0.8]], 0.05);
    bolts(W, [0, 1, 2, 3, 4, 5].map(i => [Math.sin(i * 1.05) * 0.44, 0.16, Math.cos(i * 1.05) * 0.44]), 0.015);
  },

  // The seat of the princeps; one stands at .79.
  dais(W) {
    const n = W.n(72), lobe = lobed(0.06, 3, PI);
    for (let i = 0; i < 3; i++) {
      const r = 3.0 - i * 0.5, y = i * 0.26;
      W.hull.color(i === 1 ? 0x6a6e76 : 0x8a8e96).lathe([[r, y], [r, y + 0.2], [r - 0.05, y + 0.26], [r - 0.6, y + 0.26]], n, { mod: lobe });
      W.lamp.color(WARM, 0.6).lathe([[r + 0.005, y + 0.02], [r + 0.005, y + 0.045]], n, { mod: lobe });
      W.trim.color(BRASS, 0.8).lathe([[r - 0.04, y + 0.262], [r - 0.1, y + 0.264]], n, { mod: lobe });
    }
    W.shell.color(DARK, 1.2).lathe([[1.6, 0.78], [1.55, 0.79], [0.001, 0.79]], n, { mod: lobe });
    for (const r of [0.7, 1.1, 1.4]) W.trim.color(BRASS).lathe([[r + 0.02, 0.793], [r - 0.02, 0.793]], n);
    // a throne of nested, curving shells
    for (let i = -4; i <= 4; i++) {
      const k = Math.abs(i), h = 4.4 - k * 0.42, a = i * 0.33;
      W.at(0, 0.7, 0, a, () => {
        const P = curve([[0, 0, -1.5], [0, h * 0.3, -1.75], [0, h * 0.65, -2.2], [0, h, -2.3 - k * 0.05]], W.hi ? 6 : 3);
        const blade = [[0.3, 0], [0.15, 0.07], [0, 0.1], [-0.15, 0.07], [-0.3, 0], [-0.15, -0.05], [0, -0.07], [0.15, -0.05]];
        sweep(W.shell.color(i % 2 ? DARK : SHELL, i % 2 ? 1.3 : 0.7), P, blade, { up: [0, 0, -1], scale: t => [(0.8 + 0.5 * Math.sin(t * PI * 0.9)) * (1 - t ** 3) + 0.02, 1.6 - t] });
        W.trim.color(BRASS).tube(P.slice(2, -3).map(p => [0, p[1], p[2] + 0.09 * (1.6 - p[1] / h) + 0.01]), 0.015, 5);
        if (i % 2 === 0) W.lamp.color(WARM, 0.8).tube(P.slice(4, Math.floor(P.length * 0.6)).map(p => [0.12, p[1], p[2] + 0.1]), 0.012, 4);
      });
    }
    // the empty seat itself
    W.at(0, 0.79, -0.6, 0, () => {
      slab(W.shell.color(DARK), 0, 0, 0, 1.1, 0.45, 0.7, 0.12, 0.04);
      slab(W.soft.color(0x3a2c26), 0, 0.45, 0.03, 0.8, 0.08, 0.6, 0.1, 0.03);
      for (const s of [-1, 1]) sweep(W.shell.color(SHELL, 0.7), curve([[s * 0.55, 0, 0.35], [s * 0.58, 0.6, 0.3], [s * 0.58, 0.72, -0.1], [s * 0.5, 1.2, -0.4], [s * 0.3, 2.2, -0.5]], 5), rsec(0.14, 0.16), { up: [s, 0, 0], scale: t => [1.2 - t, 1.2 - t] });
      sweep(W.shell.color(DARK, 1.2), curve([[0, 0.4, -0.32], [0, 1.2, -0.42], [0, 2.0, -0.5], [0, 2.5, -0.48]], 5), rsec(0.9, 0.1), { up: [0, 0, 1], scale: t => [1 - t * t * 0.9, 1] });
      W.trim.color(BRASS).tube(curve([[0, 0.7, -0.28], [0, 1.4, -0.37], [0, 2.2, -0.43]], 4), 0.015, 5);
    });
  },
};

// A projected world: a lit globe wrapped in scan lines and a lattice, inside a faint shell of light.
export function projection(S, x, y, z, r, c = 0x70d0c0) {
  const h = { obj: null };
  S.after(() => {
    const col = { value: new THREE.Color(c) };
    const vs = 'varying vec3 vP, vN, vW; void main(){ vP = position; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const m = new THREE.ShaderMaterial({ uniforms: { uC: col, uT: U.uTime, tM: { value: TX.moon } }, vertexShader: vs,
      fragmentShader: COMMON + `uniform vec3 uC; uniform float uT; uniform sampler2D tM; varying vec3 vP, vN, vW;
        void main(){ vec3 p = normalize(vP), n = normalize(vN), V = normalize(cameraPosition - vW);
          // two faces of the mapped world, blended about the seam
          vec2 uv = vec2(p.x, -p.y) * .46 + .5, uv2 = vec2(p.z, -p.y) * .46 + .5; float k = smoothstep(.35, .75, abs(p.z));
          vec3 t = mix(texture2D(tM, uv2).rgb, texture2D(tM, uv).rgb, k);
          vec3 L = normalize(vec3(-.5, .7, .5)); float l = sat(dot(normalize(n + vec3(t.gb - .5, 0.) * .8), L) * .8 + .2);
          float land = smoothstep(.4, .6, t.r);
          vec3 c = mix(uC * .08, mix(uC, vec3(.8, .9, 1.), .5) * (.25 + t.r * .7), land) * (.1 + .8 * l);
          float lon = atan(p.z, p.x) * 3.8197, lat = asin(clamp(p.y, -1., 1.)) * 3.8197;
          vec2 g = abs(fract(vec2(lon, lat)) - .5), w = fwidth(vec2(lon, lat));
          float grid = max(1. - smoothstep(0., w.x * 1.5 + .01, .5 - g.x), 1. - smoothstep(0., w.y * 1.5 + .01, .5 - g.y)) * (1. - smoothstep(.1, .4, w.x));
          float scan = .85 + .15 * sin(vW.y * 160. - uT * 4.), band = exp(-abs(fract(p.y * .5 - uT * .15) - .5) * 30.);
          float rim = pow(1. - sat(dot(n, V)), 2.5);
          c = c * scan + uC * (grid * .25 + band * .5 + rim * .9);
          gl_FragColor = vec4(c, 1.); }` });
    const s = new THREE.ShaderMaterial({ uniforms: { uC: col }, vertexShader: vs, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide,
      fragmentShader: 'uniform vec3 uC; varying vec3 vP, vN, vW; void main(){ float f = abs(dot(normalize(vN), normalize(cameraPosition - vW))); gl_FragColor = vec4(uC * pow(f, 3.) * .8, 1.); }' });
    const o = h.obj = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), m); o.name = 'fx';
    const halo = new THREE.Mesh(new THREE.SphereGeometry(1.18, 48, 32), s); halo.name = 'fx'; halo.renderOrder = 3; o.add(halo);
    o.scale.setScalar(r); o.position.set(x, y, z); o.rotation.z = 0.3; S.group.add(o);
    S.ticks.push(dt => { o.rotation.y += dt * 0.3; });
  });
  return h;
}
