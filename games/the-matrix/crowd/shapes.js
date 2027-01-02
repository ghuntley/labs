// Geometry of the things people carry and wear. Pure apart from three's vector maths; built once per shape.
import * as THREE from '../vendor/three.module.min.js';

// Layers of assets/crowd/props.webp, in the order of tests/the-matrix/crowd/surfaces.py.
export const SURF = { leather: 0, canvas: 1, nylon: 2, paper: 3, news: 4, film: 5, wicker: 6, wool: 7, wood: 8, plain: 9 };
// metres covered by one tile
const SCALE = [0.3, 0.22, 0.35, 0.4, 0.36, 0.4, 0.2, 0.2, 0.5, 1];
const TAU = Math.PI * 2, PI = Math.PI;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const spow = (v, e) => Math.sign(v) * Math.abs(v) ** e;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = n => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// smooth value noise in 3D, about -1..1
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const h = (a, b, c) => hash((i + a) * 1.0 + (j + b) * 57.0 + (k + c) * 113.0);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w) * 2 - 1;
}

let Q = 1; // detail of the shape being built
const seg = (n, lo = 3) => (Q < 1 ? Math.max(Math.min(lo, n), Math.round(n * Q)) : n);

// ------------------------------------------------------------------ primitives. Each returns {p: [], i: [], uv?: []}
/** A grid surface. f(u, v, out) with u, v in 0..1. wrap closes u. */
function grid(nu, nv, f, wrap = true, flip = false) {
  const p = [], i = [], o = V3(), W = wrap ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let a = 0; a < W; a++) { f(a / nu, j / nv, o); p.push(o.x, o.y, o.z); }
  for (let j = 0; j < nv; j++) for (let a = 0; a < nu; a++) {
    const b = wrap ? (a + 1) % nu : a + 1, A = j * W + a, B = j * W + b, C = A + W, D = B + W;
    if (flip) i.push(A, B, C, B, D, C); else i.push(A, C, B, B, C, D);
  }
  return { p, i };
}

/**
 * A rounded solid centred on the origin: half sizes x, y, z. e: squareness (1 round, 0.2 boxy).
 * o.shape(v, t) may bend each point; t runs 0 at the bottom to 1 at the top.
 */
function blob(x, y, z, o = {}) {
  const e = o.e ?? 0.5, ev = o.ev ?? e, nu = seg(o.n || 20, 6), nv = seg(o.m || 10, 3);
  return grid(nu, nv, (u, v, out) => {
    // cluster rings toward the rims
    const a = u * TAU, b = (v - 0.5) * PI, cb = Math.cos(b), r = spow(cb, ev);
    out.set(spow(Math.cos(a), e) * r * x, spow(Math.sin(b), ev) * y, spow(Math.sin(a), e) * r * z);
    if (o.shape) o.shape(out, (out.y / y + 1) / 2, a);
  });
}

/** Stack of rounded-rectangle rings. rings: [[y, hx, hz, e?, cx?, cz?]]. cap: close bottom and top. */
function loft(rings, o = {}) {
  const nu = seg(o.n || 20, 6), R = rings.slice();
  if (o.cap !== false && o.bottom !== false) R.unshift([R[0][0], 0.001, 0.001, 1, R[0][4], R[0][5]]);
  if (o.cap !== false && o.top !== false) { const L = R[R.length - 1]; R.push([L[0], 0.001, 0.001, 1, L[4], L[5]]); }
  return grid(nu, R.length - 1, (u, v, out) => {
    const k = Math.round(v * (R.length - 1)), [y, hx, hz, e = o.e ?? 0.4, cx = 0, cz = 0] = R[k], a = u * TAU;
    out.set(cx + spow(Math.cos(a), e) * hx, y, cz + spow(Math.sin(a), e) * hz);
    if (o.shape && hx > 0.002) o.shape(out, k / (R.length - 1), a);
  });
}
/** Rings for a bevelled slab between y0 and y1. */
function slab(hx, y0, y1, hz, b = 0.01, e = 0.25, o = {}) {
  if (Math.max(hx, hz, (y1 - y0) / 2) < 0.035 && !(o.n > 12)) {
    // small fittings are plain blocks
    return boxy(hx, y0, y1, hz);
  }
  if (Q < 0.6) return loft([[y0, hx, hz, e], [y1, hx, hz, e]], o);
  return loft([[y0, hx - b, hz - b, e], [y0 + b * 0.3, hx - b * 0.3, hz - b * 0.3, e], [y0 + b, hx, hz, e], [y1 - b, hx, hz, e], [y1 - b * 0.3, hx - b * 0.3, hz - b * 0.3, e], [y1, hx - b, hz - b, e]], o);
}
function boxy(hx, y0, y1, hz) {
  const p = [], i = [];
  const F = [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]], H = [hx, (y1 - y0) / 2, hz], c = [0, (y0 + y1) / 2, 0];
  for (const [a, s] of F) {
    const u = (a + 1) % 3, v = (a + 2) % 3, n = p.length / 3;
    for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = [0, 0, 0]; q[a] = c[a] + s * H[a]; q[u] = c[u] + su * H[u]; q[v] = c[v] + sv * H[v]; p.push(...q); }
    if (s > 0) i.push(n, n + 1, n + 2, n, n + 2, n + 3); else i.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  return { p, i };
}
const lathe = (prof, n = 14, o = {}) => loft(prof.map(([r, y]) => [y, Math.max(r, 0.001), Math.max(r, 0.001), 1]), { n, ...o });

/** A tube or flat band swept along a smooth path. w: half width, t: half thickness. side hints the width direction. */
function sweep(pts, w, t = w, o = {}) {
  const C = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), !!o.closed, 'centripetal');
  const n = seg(o.n || 12, 4), m = seg(o.m || 6, 4), hint = V3(...(o.side || [1, 0, 0]));
  const F = []; let prev = null;
  for (let j = 0; j <= n; j++) {
    const u = j / n, c = C.getPoint(u), T = C.getTangent(u);
    let S = (prev || hint).clone().addScaledVector(T, -(prev || hint).dot(T));
    if (S.lengthSq() < 1e-4) S = V3(0, 0, 1).addScaledVector(T, -T.z);
    if (S.lengthSq() < 1e-4) S = V3(0, 1, 0).addScaledVector(T, -T.y);
    S.normalize(); prev = S; F.push([c, S, V3().crossVectors(T, S)]);
  }
  const e = t < w * 0.6 ? 0.5 : 1;
  return grid(m, n, (u, v, out) => {
    const [c, S, N] = F[Math.round(v * n)], a = u * TAU, k = o.taper ? o.taper(v) : 1;
    out.copy(c).addScaledVector(S, spow(Math.cos(a), e) * w * k).addScaledVector(N, spow(Math.sin(a), e) * t * k);
  }, true, true);
}
/** A leaf or petal: a bent strip from the origin along +Y. */
function leaf(len, wid, bend = 0.3, cup = 0.2) {
  return grid(seg(2, 2), seg(5, 2), (u, v, out) => {
    const s = u * 2 - 1, w = wid * Math.sin(PI * Math.min(0.98, v * 0.95 + 0.04)) ** 0.7;
    out.set(s * w, v * len, bend * len * v * v + Math.abs(s) * w * cup);
  }, false);
}

// ------------------------------------------------------------------ assembly
function kit() {
  const parts = [];
  const M = new THREE.Matrix4(), E = new THREE.Euler(), N3 = new THREE.Matrix3();
  /**
   * Add a part. mat: {c: colour or tint factor, r: roughness, s: surface, m: metal}. at: [x,y,z, rx,ry,rz, scale]
   */
  function add(g, mat, at = [], sc) {
    const [x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0] = at;
    M.makeRotationFromEuler(E.set(rx, ry, rz, 'YXZ'));
    if (sc) M.scale(Array.isArray(sc) ? V3(...sc) : V3(sc, sc, sc));
    M.setPosition(x, y, z); N3.getNormalMatrix(M);
    // normals in the part's own frame, for projection
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); geo.setIndex(g.i); geo.computeVertexNormals();
    const n = g.p.length / 3, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), ln = geo.attributes.normal.array;
    const s = SURF[mat.s || 'plain'], k = 1 / (SCALE[s] * (mat.k || 1)), v = V3();
    const off = hash(parts.length + 3) * 7;
    for (let i = 0; i < n; i++) {
      const px = g.p[i * 3], py = g.p[i * 3 + 1], pz = g.p[i * 3 + 2], ax = Math.abs(ln[i * 3]), ay = Math.abs(ln[i * 3 + 1]), az = Math.abs(ln[i * 3 + 2]);
      // sheared projection keeps one mapping over the whole part, so nothing tears
      if (mat.uv) { const [a, b, w, h] = mat.uv; U[i * 2] = (g.p[i * 3 + a] / w) + 0.5; U[i * 2 + 1] = 0.5 - g.p[i * 3 + b] / h; }
      else if (mat.wrap) { U[i * 2] = (px + pz) * k * 0.8 + off; U[i * 2 + 1] = py * k; }
      else { U[i * 2] = (pz + px * 0.7) * k + off; U[i * 2 + 1] = (py + px * 0.3 + pz * 0.2 * (ay > ax && ay > az ? 1 : 0)) * k; }
      v.set(px, py, pz).applyMatrix4(M); P.set([v.x, v.y, v.z], i * 3);
      v.set(ln[i * 3], ln[i * 3 + 1], ln[i * 3 + 2]).applyMatrix3(N3).normalize(); N.set([v.x, v.y, v.z], i * 3);
    }
    const tint = mat.c === undefined || typeof mat.c === 'number';
    const c = tint ? [mat.c ?? 1, mat.c ?? 1, mat.c ?? 1] : new THREE.Color(mat.c).toArray();
    parts.push({ P, N, U, i: g.i, n, c, tint, r: mat.r ?? 0.6, s, m: mat.m || 0, vary: mat.vary || 0 });
  }
  function done(o = {}) {
    let n = 0, ni = 0; for (const q of parts) { n += q.n; ni += q.i.length; }
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3), col = new Float32Array(n * 3), tint = new Uint8Array(n), uv = new Float32Array(n * 4), idx = new Uint16Array(ni);
    let a = 0, b = 0;
    for (const q of parts) {
      pos.set(q.P, a * 3); nrm.set(q.N, a * 3);
      for (let i = 0; i < q.n; i++) {
        const f = q.vary ? 1 + noise(q.P[i * 3] * 30, q.P[i * 3 + 1] * 30, q.P[i * 3 + 2] * 30) * q.vary : 1;
        for (let c = 0; c < 3; c++) col[(a + i) * 3 + c] = q.c[c] * f;
        tint[a + i] = q.tint ? 1 : 0;
        // w packs roughness and metalness
        uv.set([q.U[i * 2], q.U[i * 2 + 1], q.s, q.r + (q.m ? 2 : 0)], (a + i) * 4);
      }
      for (const i of q.i) idx[b++] = a + i;
      a += q.n;
    }
    occlude(pos, nrm, col, n, o.ao ?? 1);
    return { pos, nrm, col, tint, uv, idx, n };
  }
  return { add, done };
}

/** Darken creases and undersides: each vertex is shaded by how much of the model lies in front of it. */
function occlude(P, N, C, n, k) {
  if (!k) return;
  const step = Math.max(1, Math.floor(n / 160)), S = [];
  let lo = 1e9, hi = -1e9; for (let i = 0; i < n; i++) { lo = Math.min(lo, P[i * 3 + 1]); hi = Math.max(hi, P[i * 3 + 1]); }
  for (let i = 0; i < n; i += step) S.push(i * 3);
  const R = Math.min(0.12, Math.max(0.03, (hi - lo) * 0.35));
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    let o = 0;
    for (const j of S) {
      const dx = P[j] - x, dy = P[j + 1] - y, dz = P[j + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > R * R || d2 < 1e-6) continue;
      const d = Math.sqrt(d2), c = (dx * nx + dy * ny + dz * nz) / d;
      if (c > 0.15) o += c * (1 - d / R);
    }
    const f = 1 - k * Math.min(0.6, o * 0.09) - k * 0.12 * Math.max(0, -ny);
    C[i * 3] *= f; C[i * 3 + 1] *= f; C[i * 3 + 2] *= f;
  }
}

// materials
const L = (c, r = 0.45) => ({ c, r, s: 'leather' });
const CL = (c, r = 0.9) => ({ c, r, s: 'canvas' });
const NY = (c, r = 0.6) => ({ c, r, s: 'nylon' });
const PA = (c, r = 0.85) => ({ c, r, s: 'paper' });
const FI = (c, r = 0.35) => ({ c, r, s: 'film' });
const PL = (c, r = 0.5) => ({ c, r, s: 'plain' });
const BRASS = { c: '#b89a5a', r: 0.32, m: 1 }, STEEL = { c: '#a0a4a8', r: 0.3, m: 1 }, DARKM = { c: '#3a3c40', r: 0.4, m: 1 };
const food = (c, r = 0.5) => ({ c, r, s: 'leather', k: 0.5, vary: 0.3 });

const arch = (span, rise, y, x = 0, lean = 0) => [[x, y, -span], [x + lean * 0.5, y + rise * 0.6, -span * 0.85], [x + lean, y + rise * 0.95, -span * 0.4], [x + lean, y + rise, 0], [x + lean, y + rise * 0.95, span * 0.4], [x + lean * 0.5, y + rise * 0.6, span * 0.85], [x, y, span]];
const crumple = (amp, f = 14, seed = 0) => (v, t) => { const d = noise(v.x * f + seed, v.y * f, v.z * f) * amp * (0.4 + t); v.x += d * Math.sign(v.x || 1); v.z += d * 0.6 * Math.sign(v.z || 1); };
const fruit = (k, x, y, z, r, c, n = 8) => {
  const h = hash(x * 91 + z * 37 + y * 13);
  k.add(blob(r, r * 0.9, r * 0.97, { e: 1, n, m: n > 8 ? 7 : 5, shape: (v, t) => { const w = 1 + 0.12 * (t - 0.5); v.x *= w; v.z *= w; if (t > 0.8) v.y -= r * 0.3 * sm(0.8, 1, t); } }), food(c), [x, y, z, (h - 0.5) * 1.6, h * 6, (hash(h * 7) - 0.5) * 1.4]);
};
function greens(k, x, y, z, n = 5, len = 0.26, tilt = 0.3, seed = 1) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + seed, s = 0.7 + hash(i + seed) * 0.5;
    k.add(leaf(len * s, 0.022 + hash(i * 3 + seed) * 0.02, 0.25, 0.4), food(i % 2 ? '#46622e' : '#5c7638', 0.6), [x, y, z, tilt + hash(i + 9) * 0.3, a, 0]);
  }
}
function leeks(k, x, y, z, rz = 0.25) {
  for (let i = 0; i < 3; i++) {
    const o = (i - 1) * 0.025;
    k.add(sweep([[0, -0.1, o], [0, 0.08, o], [0.01, 0.14, o]], 0.012, 0.012, { n: 4, m: 6 }), food('#a8b08c', 0.5), [x, y, z, rz, 0, 0]);
    k.add(leaf(0.24, 0.018, 0.3, 0.5), food('#3c5a32', 0.55), [x, y + 0.1, z + o + 0.03, 0.3 + i * 0.12, i * 2, 0]);
  }
}
function baguette(k, x, y, z, rx = 0.35) {
  k.add(blob(0.03, 0.24, 0.026, { e: 1, ev: 0.8, n: 10, m: 12, shape: (v, t) => { const c = 1 - 0.12 * Math.max(0, Math.sin(t * 40)) * (v.x > 0 ? 1 : 0); v.x *= c; } }), food('#9a6c3c', 0.75), [x, y, z, rx, 0, 0]);
}
const PRODUCE = [['#8a2a20', '#9c4026', '#7c2a22'], ['#b06a24', '#b87a2c', '#a05e20'], ['#6e7e34', '#84883c', '#627232'], ['#4e2a40', '#5a3048', '#44263a']];
function produce(k, x, y, z, spread = 0.08, seed = 0) {
  const C = PRODUCE[seed % 4];
  for (let i = 0; i < 5; i++) { const a = i * 2.4 + seed, d = i ? spread : 0; fruit(k, x + Math.cos(a) * d * 0.6, y + (i ? 0 : 0.03) + hash(i + seed) * 0.015, z + Math.sin(a) * d, 0.036, C[i % 3]); }
}

// ------------------------------------------------------------------ the things
// Held props hang from the grip at the origin, +Z forward, +Y up, +X outward.
export const BUILD = {
  briefcase() {
    const k = kit(), y0 = -0.36, y1 = -0.05;
    // two shells meeting at a frame
    for (const s of [-1, 1]) k.add(slab(0.024, y0, y1, 0.215, 0.012, 0.12, { n: 28 }), L(1, 0.42), [s * 0.024, 0, 0]);
    k.add(slab(0.006, y0 - 0.002, y1 + 0.002, 0.217, 0.003, 0.12, { n: 28 }), L(0.45, 0.5));
    for (const s of [-1, 1]) k.add(slab(0.002, y0 + 0.03, y1 - 0.03, 0.185, 0.002, 0.15, { n: 20 }), L(0.85, 0.5), [s * 0.0475, 0, 0]);
    k.add(sweep(arch(0.055, 0.05, y1), 0.011, 0.008, { n: 12, side: [1, 0, 0] }), L(0.6, 0.5));
    for (const z of [-1, 1]) {
      k.add(slab(0.014, y1 - 0.004, y1 + 0.008, 0.014, 0.003, 0.4, { n: 8 }), BRASS, [0, 0, z * 0.058]);
      k.add(slab(0.012, y1 - 0.004, y1 + 0.007, 0.02, 0.003, 0.3, { n: 8 }), BRASS, [0.004, 0, z * 0.14]);
      k.add(slab(0.004, y1 - 0.035, y1, 0.016, 0.002, 0.3, { n: 8 }), BRASS, [0.049, 0, z * 0.14]);
    }
    return k.done();
  },
  // a soft leather satchel with a flap
  satchel() {
    const k = kit(), y0 = -0.35, y1 = -0.06;
    k.add(blob(0.05, 0.145, 0.2, { e: 0.3, ev: 0.35, n: 24, m: 12, shape: (v, t) => { v.x *= 1.15 - 0.45 * t; crumple(0.004, 12)(v, t); } }), L(1, 0.5), [0, (y0 + y1) / 2, 0]);
    k.add(grid(seg(10, 4), seg(8, 4), (u, v, o) => {
      const z = (u - 0.5) * 0.39;
      const x = v < 0.35 ? -0.03 + v / 0.35 * 0.075 : 0.045 + (v - 0.35) * 0.03, y = v < 0.35 ? y1 + 0.004 * Math.sin(v / 0.35 * PI) : y1 - (v - 0.35) * 0.24;
      o.set(x + 0.006, y + (v > 0.9 ? 0.02 * Math.abs(u - 0.5) * 2 * sm(0.9, 1, v) : 0), z * (1 - 0.03 * v));
    }, false), L(0.85, 0.5));
    for (const z of [-0.11, 0.11]) {
      k.add(sweep([[0.056, y1 - 0.08, z], [0.066, y1 - 0.16, z], [0.064, y1 - 0.24, z]], 0.012, 0.003, { n: 5, side: [0, 0, 1] }), L(0.6));
      k.add(slab(0.005, y1 - 0.185, y1 - 0.16, 0.016, 0.002, 0.4, { n: 8 }), BRASS, [0.068, 0, z]);
    }
    k.add(sweep(arch(0.06, 0.06, y1 - 0.005), 0.012, 0.007, { n: 12 }), L(0.6));
    return k.done();
  },
  handbag() {
    const k = kit();
    k.add(loft([[-0.37, 0.05, 0.14], [-0.36, 0.062, 0.155], [-0.3, 0.064, 0.155], [-0.22, 0.05, 0.14], [-0.16, 0.032, 0.125], [-0.15, 0.026, 0.12]], { e: 0.45, n: 24, shape: crumple(0.003, 16) }), L(1, 0.4));
    k.add(slab(0.03, -0.165, -0.145, 0.124, 0.006, 0.45, { n: 20 }), L(0.7, 0.4));
    for (const s of [-1, 1]) {
      k.add(sweep(arch(0.07, 0.17, -0.17, s * 0.036, -s * 0.03), 0.008, 0.006, { n: 14, side: [1, 0, 0] }), L(0.75, 0.45));
      for (const z of [-1, 1]) k.add(slab(0.005, -0.2, -0.165, 0.012, 0.003, 0.5, { n: 8 }), L(0.7), [s * 0.04, 0, z * 0.07]);
    }
        k.add(slab(0.006, -0.245, -0.215, 0.016, 0.003, 0.5, { n: 8 }), BRASS, [0.056, 0, 0]);
    k.add(slab(0.006, -0.245, -0.215, 0.016, 0.003, 0.5, { n: 8 }), BRASS, [-0.056, 0, 0]);
    return k.done();
  },
  // a slouchy hobo bag
  hobo() {
    const k = kit();
    k.add(blob(0.06, 0.12, 0.17, { e: 0.7, ev: 0.8, n: 22, m: 12, shape: (v, t) => { const m = 1 - (v.z / 0.17) ** 2; if (v.y > 0) v.y -= 0.07 * m * sm(0.4, 1, t); v.x *= 1.1 - 0.5 * t; crumple(0.006, 14, 3)(v, t); } }), L(1, 0.55), [0, -0.3, 0]);
    k.add(sweep([[0, -0.22, -0.14], [0, -0.08, -0.1], [0, 0, 0], [0, -0.08, 0.1], [0, -0.22, 0.14]], 0.014, 0.004, { n: 14 }), L(0.7, 0.5));
    for (const z of [-1, 1]) k.add(sweep(arch(0.014, 0.03, -0.235), 0.004, 0.004, { n: 8, m: 4 }), BRASS, [0, 0, z * 0.14]);
    return k.done();
  },
  // plastic carrier bag, filled
  shopping() { return carrier(0); },
  shopping2() { return carrier(1); },
  shopping3() { return carrier(2); },
  tote() { return tote(0); },
  tote2() { return tote(1); },
  // kraft paper shopper
  paperbag() {
    const k = kit(), y0 = -0.5, y1 = -0.14;
    k.add(loft([[y0, 0.065, 0.15], [y0 + 0.01, 0.07, 0.155], [-0.35, 0.072, 0.156], [-0.22, 0.064, 0.155], [y1, 0.058, 0.156], [y1, 0.054, 0.152], [-0.3, 0.06, 0.14]],
      { e: 0.18, n: 32, shape: (v, t, a) => { const g = Math.abs(Math.sin(a)); if (g > 0.97) v.z *= 0.9 + 0.1 * (1 - sm(0, 0.6, t)); crumple(0.004, 10)(v, t); } }), PA(1));
    for (const s of [-1, 1]) k.add(sweep(arch(0.05, 0.15, y1 - 0.01, s * 0.058, -s * 0.052), 0.004, 0.004, { n: 12, m: 4 }), PA(0.7));
    k.add(boxy(0.074, -0.37, -0.3, 0.06), PA(0.5));
    return k.done();
  },
  basket() {
    const k = kit(), W = { c: '#a07a48', r: 0.8, s: 'wicker' };
    k.add(loft([[-0.4, 0.07, 0.12], [-0.39, 0.085, 0.14], [-0.3, 0.105, 0.17], [-0.22, 0.115, 0.185], [-0.215, 0.105, 0.175], [-0.3, 0.09, 0.15]], { e: 0.8, n: 24 }), W);
    const rim = []; for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; rim.push([spow(Math.cos(a), 0.8) * 0.112, -0.218, spow(Math.sin(a), 0.8) * 0.182]); }
    k.add(sweep(rim, 0.01, 0.01, { closed: true, n: 20, side: [0, 1, 0] }), { ...W, c: '#8a6438' });
    k.add(sweep(arch(0.17, 0.22, -0.22), 0.011, 0.009, { n: 14 }), { ...W, c: '#8a6438' });
    produce(k, 0, -0.25, 0.05, 0.07, 1); greens(k, 0, -0.27, -0.08, 6, 0.16, 0.5);
    return k.done();
  },
  newspaper() {
    const k = kit(), N = { c: '#c8c4b8', r: 0.9, s: 'news', uv: [2, 1, 0.24, 0.32] };
    k.add(blob(0.014, 0.16, 0.12, { e: 0.25, ev: 0.2, n: 16, m: 8, shape: (v, t) => { v.x += 0.012 * (v.z / 0.12) ** 2; v.x *= 0.6 + 0.6 * (1 - t); } }), N, [0, -0.13, 0.02]);
    return k.done({ ao: 0.3 });
  },
  // rolled newspaper
  roll() {
    const k = kit();
    k.add(lathe([[0.022, -0.2], [0.024, 0], [0.026, 0.14]], 10), { c: '#c8c4b8', r: 0.9, s: 'news', k: 0.8 }, [0, -0.02, 0.04, -1.1, 0, 0]);
    return k.done({ ao: 0 });
  },
  folder() {
    const k = kit();
    for (const s of [-1, 1]) k.add(boxy(0.0025, -0.155, 0.155, 0.12), PA(1, 0.7), [s * 0.011, 0, 0]);
    k.add(boxy(0.008, -0.148, 0.15, 0.112), PL('#d0ccc0', 0.9), [0, 0.004, 0.006]);
    k.add(boxy(0.013, -0.155, 0.155, 0.004), PA(0.8, 0.7), [0, 0, -0.118]);
    return k.done({ ao: 0.3 });
  },
  folderH() {
    const s = BUILD.folder(); for (let i = 0; i < s.n; i++) { s.pos[i * 3 + 1] -= 0.13; s.pos[i * 3 + 2] += 0.03; } return s;
  },
  // in the hand frame: see inHand()
  phone() {
    const k = kit();
    k.add(slab(0.024, -0.065, 0.065, 0.011, 0.006, 0.5, { n: 12 }), PL('#22252a', 0.4));
    k.add(slab(0.016, 0.012, 0.04, 0.002, 0.001, 0.4, { n: 8 }), PL('#6a7a5a', 0.2), [0, 0, 0.0105]);
    for (let i = 0; i < 4; i++) k.add(slab(0.015, -0.05 + i * 0.013, -0.043 + i * 0.013, 0.002, 0.001, 0.5, { n: 8 }), PL('#55585e', 0.5), [0, 0, 0.0105]);
    k.add(lathe([[0.007, 0.06], [0.006, 0.095], [0.004, 0.1]], 6), PL('#151618', 0.5), [0.013, 0, 0]);
    return k.done({ ao: 0 });
  },
  cup() {
    const k = kit();
    k.add(lathe([[0.03, -0.06], [0.032, -0.058], [0.043, 0.058], [0.044, 0.06]], 14), PA('#d8d2c4', 0.6));
    k.add(lathe([[0.0365, -0.025], [0.0415, 0.025]], 14, { cap: false }), PA('#7a5a3c', 0.9));
    k.add(lathe([[0.046, 0.058], [0.046, 0.066], [0.04, 0.07], [0.038, 0.078]], 14), PL('#e4e4e0', 0.35));
    return k.done({ ao: 0.3 });
  },
  glass() {
    const k = kit();
    k.add(lathe([[0.03, -0.06], [0.036, 0.07], [0.033, 0.07], [0.028, -0.05]], 12), PL('#4a5a54', 0.1));
    k.add(lathe([[0.029, -0.05], [0.033, 0.03]], 12), PL('#8a5414', 0.15));
    return k.done({ ao: 0 });
  },
  bottle() {
    const k = kit();
    k.add(lathe([[0.028, -0.08], [0.03, -0.075], [0.03, 0.04], [0.014, 0.09], [0.012, 0.14], [0.014, 0.145]], 10), PL('#2a4a24', 0.12));
    k.add(lathe([[0.0305, -0.04], [0.0305, 0.01]], 10, { cap: false }), PA('#c8b890'));
    return k.done({ ao: 0 });
  },
  umbrella() {
    const k = kit(), R = 0.55, ribs = 8;
    const dome = (t, a, o) => {
      const f = ((a / TAU * ribs) % 1 + 1) % 1, sag = Math.sin(f * PI);
      const r = R * Math.sin(t * 1.3) / Math.sin(1.3) * (1 - 0.07 * sag * t * t), y = 0.92 - 0.3 * (1 - Math.cos(t * 1.3)) / (1 - Math.cos(1.3)) - 0.025 * sag * t;
      return o.set(Math.cos(a) * r, y, Math.sin(a) * r);
    };
    k.add(grid(seg(32, 16), seg(6, 3), (u, v, o) => dome(Math.max(v, 0.01), u * TAU, o), true, true), NY(1, 0.45));
    if (Q > 0.6) for (let i = 0; i < ribs; i++) {
      const a = i / ribs * TAU, pts = [0.05, 0.4, 0.7, 1].map(t => { const o = dome(t, a, V3()); return [o.x, o.y - 0.008, o.z]; });
      k.add(sweep(pts, 0.004, 0.004, { n: 5, m: 3 }), DARKM);
      k.add(sweep([[0, 0.62, 0], pts[1]], 0.003, 0.003, { n: 2, m: 3 }), DARKM);
    }
    k.add(lathe([[0.007, -0.02], [0.007, 0.98], [0.004, 1.0]], 6), STEEL);
    k.add(sweep([[0, 0.04, 0], [0, -0.08, 0], [0, -0.12, 0.02], [0, -0.12, 0.05], [0, -0.09, 0.065]], 0.014, 0.014, { n: 10 }), PL('#3a2416', 0.4));
    return k.done({ ao: 0 });
  },
  // carried in both hands in front of the body; origin between the hands
  parcel() {
    const k = kit(), C = { c: '#8a6c48', r: 0.9, s: 'paper', k: 1.5, vary: 0.08 }, T = PL('#a08a64', 0.4);
    k.add(slab(0.16, -0.08, 0.12, 0.12, 0.008, 0.1, { n: 24, shape: crumple(0.002, 12) }), C);
    k.add(boxy(0.025, 0.119, 0.123, 0.121), T);
    k.add(boxy(0.025, 0.06, 0.12, 0.002), T, [0, 0, 0.121]);
    k.add(boxy(0.04, -0.02, 0.035, 0.002), PL('#b8b4a8', 0.8), [0.09, 0, 0.121]);
    return k.done({ ao: 0.3 });
  },
  // a paper grocery sack hugged in front
  grocer() {
    const k = kit(), C = { c: '#8a6e4e', r: 0.9, s: 'paper', vary: 0.06 };
    k.add(loft([[-0.14, 0.13, 0.08], [-0.13, 0.14, 0.09], [0.0, 0.15, 0.1], [0.12, 0.145, 0.095], [0.2, 0.15, 0.1], [0.2, 0.145, 0.095], [0.1, 0.13, 0.08]], { e: 0.3, n: 28, shape: (v, t, a) => { crumple(0.006, 12)(v, t); if (t > 0.5 && t < 0.9) v.y += 0.012 * Math.sin(a * 5); } }), C);
    baguette(k, 0.07, 0.2, 0.02, 0.3); greens(k, -0.07, 0.14, 0.0, 7, 0.2, 0.45, 3); produce(k, 0.0, 0.17, 0.02, 0.05, 1);
    return k.done({ ao: 0.6 });
  },
  crate() {
    const k = kit(), T = ['#6e5a42', '#62503c', '#76624a', '#5c4a38']; let n = 0;
    const Wd = (along = 0) => ({ c: T[n++ % 4], r: 0.9, s: 'wood', uv: [1, along, 0.5, 0.5] });
    for (const y of [-0.08, -0.012]) for (const s of [-1, 1]) {
      k.add(boxy(0.172, y, y + 0.052, 0.006), Wd(0), [0, (hash(n) - 0.5) * 0.004, s * 0.122, 0, 0, (hash(n + 5) - 0.5) * 0.02]);
      k.add(boxy(0.006, y, y + 0.052, 0.118), Wd(2), [s * 0.164, 0, 0]);
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) k.add(boxy(0.014, -0.082, 0.046, 0.014), { c: '#54432f', r: 0.9, s: 'wood' }, [a * 0.146, 0, b * 0.104]);
    k.add(boxy(0.165, -0.085, -0.075, 0.12), Wd(0));
    k.add(boxy(0.155, -0.075, -0.01, 0.11), PL('#2a1c14', 0.9));
    // one kind of produce, packed in rows
    const C = ['#8a2e22', '#9a4428', '#7e2c22', '#a05a2c', '#8c3a24'];
    if (Q < 1) { produce(k, -0.07, 0.02, 0, 0.07, 0); produce(k, 0.07, 0.02, 0, 0.07, 0); return k.done(); }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const h = hash(i * 7 + j * 3);
      fruit(k, (i - 1.5) * 0.072 + (h - 0.5) * 0.012, 0.018 + h * 0.014, (j - 1) * 0.07 + (hash(h) - 0.5) * 0.012, 0.037 + h * 0.005, C[(i + j * 2) % 5], 10);
    }
    for (let i = 0; i < 3; i++) fruit(k, (i - 1) * 0.075 + 0.01, 0.062, (i % 2 ? 0.03 : -0.03), 0.038, C[(i + 1) % 5], 10);
    return k.done();
  },
  bouquet() {
    const k = kit();
    k.add(lathe([[0.02, -0.15], [0.05, 0.05], [0.11, 0.2], [0.1, 0.2], [0.04, 0.05]], 12, { shape: crumple(0.008, 20) }), PA('#a09478'), [0, 0.02, 0, 0.35, 0, 0]);
    const C = ['#9a3a48', '#b89a48', '#a8667a', '#c0b8a8', '#8e3e60'];
    for (let i = 0; i < 9; i++) { const a = i * 2.4, d = i ? 0.06 : 0; k.add(blob(0.03, 0.025, 0.03, { e: 1, n: 8, m: 5, shape: crumple(0.008, 60, i) }), food(C[i % 5], 0.7), [Math.cos(a) * d, 0.23 + (i ? 0 : 0.03) - Math.sin(a) * d * 0.35, 0.08 + Math.sin(a) * d]); }
    greens(k, 0, 0.17, 0.06, 6, 0.14, 0.7);
    return k.done({ ao: 0.5 });
  },
  // worn: modelled around the anchor, scaled to the body
  backpack() { // origin on the back surface, extends toward -Z
    const k = kit();
    k.add(blob(0.15, 0.21, 0.085, { e: 0.55, ev: 0.6, n: 24, m: 14, shape: (v, t) => { v.x *= 1.05 - 0.25 * sm(0.5, 1, t); if (v.z < 0) v.z *= 1.25 - 0.5 * t; else v.z *= 0.6; crumple(0.006, 10)(v, t); } }), NY(1, 0.7), [0, 0, -0.06]);
    k.add(blob(0.11, 0.08, 0.04, { e: 0.5, n: 16, m: 8 }), NY(0.8, 0.7), [0, -0.09, -0.16]);
    k.add(sweep([[-0.1, -0.04, -0.185], [0, -0.02, -0.2], [0.1, -0.04, -0.185]], 0.005, 0.004, { n: 8, m: 4, side: [0, 1, 0] }), PL('#151515'));
    k.add(sweep([[-0.14, 0.0, -0.1], [-0.11, 0.16, -0.1], [0, 0.205, -0.09], [0.11, 0.16, -0.1], [0.14, 0.0, -0.1]], 0.005, 0.005, { n: 12, m: 4, side: [0, 0, 1] }), PL('#151515'));
    k.add(sweep([[-0.03, 0.2, -0.04], [0, 0.25, -0.04], [0.03, 0.2, -0.04]], 0.01, 0.003, { n: 6, side: [0, 0, 1] }), NY(0.5));
    for (const s of [-1, 1]) {
      k.add(blob(0.02, 0.06, 0.04, { e: 0.7, n: 8, m: 6 }), NY(0.6), [s * 0.15, -0.12, -0.07]);
      // over the shoulder and down the chest
      k.add(sweep([[s * 0.07, 0.17, -0.03], [s * 0.1, 0.235, 0.06], [s * 0.115, 0.225, 0.16], [s * 0.125, 0.14, 0.245], [s * 0.135, 0.02, 0.265], [s * 0.16, -0.1, 0.22], [s * 0.17, -0.16, 0.1], [s * 0.13, -0.18, -0.02]], 0.026, 0.007, { n: 18, side: [1, 0, 0], taper: v => (v > 0.65 ? 0.5 : 1) }), NY(0.7, 0.8));
    }
    return k.done();
  },
  shoulder() { // origin at the hip on the left side; the strap runs over the same shoulder
    const k = kit();
    k.add(blob(0.045, 0.12, 0.15, { e: 0.4, ev: 0.45, n: 20, m: 10, shape: (v, t) => { v.x *= 1.1 - 0.4 * t; crumple(0.004, 14, 5)(v, t); } }), L(1, 0.55), [0.045, 0, 0]);
    k.add(grid(seg(8, 4), seg(6, 3), (u, v, o) => { const z = (u - 0.5) * 0.28; o.set(v < 0.3 ? 0.02 + v / 0.3 * 0.065 : 0.085 + (v - 0.3) * 0.02, v < 0.3 ? 0.118 : 0.118 - (v - 0.3) * 0.2 + 0.015 * Math.abs(u - 0.5) * 2 * sm(0.8, 1, v), z); }, false), L(0.8, 0.55));
    k.add(slab(0.005, -0.04, -0.01, 0.015, 0.002, 0.4, { n: 8 }), BRASS, [0.1, 0, 0]);
    k.add(sweep([[0.04, 0.1, -0.12], [0.0, 0.25, -0.12], [-0.03, 0.42, -0.11], [-0.05, 0.53, -0.06], [-0.05, 0.555, 0], [-0.05, 0.53, 0.07], [-0.055, 0.42, 0.135], [-0.03, 0.25, 0.14], [0.04, 0.1, 0.12]], 0.016, 0.004, { n: 20, side: [1, 0, 0] }), L(0.65, 0.6));
    return k.done();
  },
  cap() { // origin at the centre of the skull, head radius about 0.1
    const k = kit(), C = CL(1, 0.9);
    k.add(grid(seg(24, 12), seg(7, 4), (u, v, o) => { const a = u * TAU, b = v * PI / 2, r = Math.cos(b) ** 0.8, seam = 1 - 0.02 * Math.exp(-Math.abs(Math.sin(a * 3)) * 12); o.set(Math.cos(a) * r * 0.098 * seam, Math.sin(b) * 0.095 - 0.012, Math.sin(a) * r * 0.118 * seam); }), C);
    k.add(grid(seg(10, 5), seg(4, 2), (u, v, o) => { const a = (u - 0.5) * 2.3, r = 1 + v * 0.62 * Math.cos((u - 0.5) * PI) ** 0.6; o.set(Math.sin(a) * 0.096 * (1 + (r - 1) * 0.3), -0.004 - v * 0.012 - (u - 0.5) ** 2 * 0.08 * v + 0.004, Math.cos(a) * 0.115 * r); }, false), CL(0.85, 0.9));
    k.add(blob(0.01, 0.006, 0.01, { e: 1, n: 8, m: 4 }), CL(0.8), [0, 0.083, 0]);
    return k.done({ ao: 0.4 });
  },
  beanie() {
    const k = kit(), W = { r: 0.95, s: 'wool' };
    k.add(grid(seg(24, 12), seg(8, 4), (u, v, o) => { const a = u * TAU, b = v * PI / 2, r = Math.cos(b) ** 0.7, rib = 1 + 0.012 * Math.sin(a * 12); o.set(Math.cos(a) * r * 0.1 * rib, Math.sin(b) * 0.13 - 0.03, Math.sin(a) * r * 0.118 * rib - 0.01 * v); }), W);
    k.add(loft([[-0.035, 0.1, 0.118], [-0.03, 0.106, 0.124], [0.005, 0.106, 0.124], [0.01, 0.1, 0.118]], { e: 1, n: 24, cap: false }), { ...W, c: 0.85 });
    return k.done({ ao: 0.3 });
  },
  hat() { // fedora
    const k = kit(), F = { r: 0.95, s: 'wool', k: 0.6 };
    k.add(loft([[0, 0.092, 0.112], [0.04, 0.09, 0.108], [0.085, 0.08, 0.098], [0.105, 0.065, 0.085], [0.1, 0.04, 0.06], [0.085, 0.01, 0.04]], { e: 0.95, n: 28, bottom: false,
      shape: (v, t) => { if (v.z > 0.02) v.x *= 1 - 0.22 * sm(0.3, 0.8, t) * sm(0.02, 0.08, v.z); } }), F);
    k.add(grid(seg(28, 14), seg(4, 2), (u, v, o) => { const a = u * TAU, r = 1 + v * 0.5, c = Math.cos(a), s = Math.sin(a); o.set(c * 0.092 * r, 0.004 + v * v * (0.018 * c * c - 0.012 * Math.max(0, s) + 0.01 * Math.max(0, -s)), s * 0.112 * (1 + v * 0.48)); }, true, true), F);
    k.add(loft([[0.006, 0.0945, 0.1145], [0.032, 0.093, 0.112]], { e: 0.95, n: 28, cap: false }), PL('#141414', 0.6));
    return k.done({ ao: 0.5 });
  },
  shades() { // origin between the eyes
    const k = kit(), G = PL('#0a0b0c', 0.08);
    for (const s of [-1, 1]) {
      k.add(blob(0.026, 0.019, 0.004, { e: 0.6, ev: 0.7, n: 12, m: 6, shape: v => { v.z -= (v.x * s + 0.02) * 0.15; } }), G, [s * 0.033, 0, 0.03]);
      k.add(sweep([[s * 0.058, 0.008, 0.024], [s * 0.07, 0.01, 0.0], [s * 0.074, 0.008, -0.07]], 0.002, 0.004, { n: 5, m: 4 }), PL('#0a0b0c', 0.3));
    }
    k.add(sweep([[-0.01, 0.006, 0.032], [0, 0.01, 0.034], [0.01, 0.006, 0.032]], 0.002, 0.002, { n: 4, m: 4 }), PL('#0a0b0c', 0.3));
    return k.done({ ao: 0 });
  },
};

function carrier(kind) {
  const k = kit(), F = FI(1, 0.32);
  const lump = (v, t, a) => {
    const d = (noise(v.x * 11 + kind * 5, v.y * 11, v.z * 11) * 0.012 + 0.005 * Math.sin(a * 9 + t * 5)) * (0.5 + t);
    v.x += Math.cos(a) * d; v.z += Math.sin(a) * d;
  };
  const open = kind > 0;
  const R = [[-0.46, 0.04, 0.1], [-0.45, 0.065, 0.135], [-0.4, 0.08, 0.15], [-0.32, 0.082, 0.15], [-0.25, 0.072, 0.145], [-0.19, open ? 0.062 : 0.05, 0.13], [-0.15, open ? 0.058 : 0.03, open ? 0.12 : 0.09]];
  if (open) R.push([-0.15, 0.053, 0.114], [-0.24, 0.058, 0.12]); else R.push([-0.11, 0.014, 0.045]);
  k.add(loft(R, { e: 0.6, n: 24, shape: lump }), F);
  for (const s of [-1, 1]) {
    const w = open ? 0.056 : 0.028, sp = open ? 0.08 : 0.06;
    k.add(sweep([[s * w, -0.16, -sp], [s * w * 0.6, -0.08, -sp * 0.7], [s * 0.008, -0.005, -0.015], [s * 0.008, -0.005, 0.015], [s * w * 0.6, -0.08, sp * 0.7], [s * w, -0.16, sp]], 0.012, 0.003, { n: 12, side: [1, 0, 0] }), F);
  }
  if (kind === 1) { leeks(k, 0.01, -0.2, 0.05, 0.5); produce(k, 0, -0.18, -0.03, 0.045, 0); }
  if (kind === 2) { baguette(k, 0, -0.2, -0.06, -0.6); greens(k, 0, -0.2, 0.05, 6, 0.17, 0.6, 4); }
  return k.done({ ao: 0.6 });
}
function tote(kind) {
  const k = kit();
  k.add(loft([[-0.54, 0.04, 0.16], [-0.52, 0.065, 0.175], [-0.44, 0.075, 0.178], [-0.34, 0.065, 0.175], [-0.24, 0.045, 0.172], [-0.2, 0.04, 0.172], [-0.2, 0.035, 0.167], [-0.3, 0.05, 0.16]],
    { e: 0.5, n: 28, shape: (v, t) => { crumple(0.007, 12, kind)(v, t); if (t > 0.5 && t < 0.8) v.y -= 0.02 * (1 - Math.abs(v.z) / 0.18) * (Math.abs(v.x) > 0.02 ? 1 : 0); } }), CL(1));
  for (const s of [-1, 1]) k.add(sweep([[s * 0.045, -0.26, -0.08], [s * 0.04, -0.2, -0.08], [s * 0.02, -0.06, -0.05], [s * 0.006, 0, 0], [s * 0.02, -0.06, 0.05], [s * 0.04, -0.2, 0.08], [s * 0.045, -0.26, 0.08]], 0.014, 0.003, { n: 16, side: [0, 0, 1] }), CL(0.75));
  if (kind) { baguette(k, 0, -0.24, 0.1, 0.55); greens(k, 0, -0.25, -0.09, 6, 0.18, 0.5, 2); }
  else k.add(blob(0.03, 0.05, 0.1, { e: 0.5, n: 10, m: 6 }), CL('#6a4a3a'), [0, -0.24, 0]);
  return k.done({ ao: 0.7 });
}

const cache = {};
/** The built shape. far: a coarser version. */
export function shape(id, far = false) {
  const key = far ? id + '~' : id;
  if (!cache[key]) { Q = far ? 0.45 : 1; cache[key] = BUILD[id](); Q = 1; }
  return cache[key];
}
