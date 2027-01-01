// Coal you can hold: each lump is chiselled from the same cells it fills in the frame.
import * as THREE from 'three';
import { SHAPES, decode, rng, hash } from '../coal.js';
import { Builder, L } from './build.js';
import { noise3 } from './noise.js';

// tint, roughness, metal, glint colour
export const LOOK = [
  { tint: [0.8, 0.82, 0.88], rough: 0.62, metal: 0 },
  { tint: [0.75, 0.8, 0.95], rough: 0.52, metal: 0 },
  { tint: [1.5, 1.2, 0.95], rough: 1.0, metal: 0 },
  { tint: [0.9, 0.85, 0.75], rough: 0.6, metal: 0, fleck: [1.0, 0.72, 0.25] },
  { tint: [1.0, 1.1, 1.35], rough: 0.42, metal: 0.08 },
  { tint: [0.6, 0.6, 0.7], rough: 0.3, metal: 0.1 },
];

// Signed distance (in cells) to the union of a shape's cells, y up.
export function shapeField(shape) {
  const sh = SHAPES[shape], occ = new Uint8Array(sh.w * sh.h);
  for (const [x, y] of sh.cells) occ[(sh.h - 1 - y) * sh.w + x] = 1;
  const at = (i, j) => i >= 0 && j >= 0 && i < sh.w && j < sh.h && occ[j * sh.w + i];
  // list boundary-relevant cells
  const f = (x, y) => {
    let dOut = 1e9, dIn = 1e9;
    const inside = at(Math.floor(x), Math.floor(y));
    for (let j = -1; j <= sh.h; j++) for (let i = -1; i <= sh.w; i++) {
      const o = !!at(i, j);
      if (o === !!inside) continue;
      const dx = Math.max(i - x, 0, x - i - 1), dy = Math.max(j - y, 0, y - j - 1), d = Math.hypot(dx, dy);
      if (inside) dIn = Math.min(dIn, d); else dOut = Math.min(dOut, d);
    }
    return inside ? -dIn : dOut;
  };
  return { f, w: sh.w, h: sh.h, at };
}

const cache = new Map();
// Geometry in cell units, centred on the shape's box, y up, thickness along z.
export function lumpGeometry(code, detail = 5) {
  const d = decode(code), key = `${code}:${detail}`;
  if (cache.has(key)) return cache.get(key);
  const { f, w, h } = shapeField(d.shape);
  const look = LOOK[d.grade], r = rng(hash(d.shape, d.v, 31)), seed = r() * 50;
  const res = detail, pad = 0.3;
  const nx = Math.ceil((w + pad * 2) * res), ny = Math.ceil((h + pad * 2) * res);
  const X = (i) => -pad + (i / nx) * (w + pad * 2), Y = (j) => -pad + (j / ny) * (h + pad * 2);
  // rounded, chipped outline
  const sd = (x, y) => {
    // soften by averaging a few taps
    const e = 0.16;
    let s = (f(x, y) * 2 + f(x + e, y) + f(x - e, y) + f(x, y + e) + f(x, y - e)) / 6;
    return s + 0.07 + noise3(x * 1.7 + seed, y * 1.7, 0.5) * 0.13 + noise3(x * 4 + seed, y * 4, 3.5) * 0.05;
  };
  const thick = 0.42 + r() * 0.12;
  // fracture planes give broad flat facets on each side
  const planes = [0, 1].map(() => Array.from({ length: 5 + w * h }, () => [r() * w, r() * h, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, (r() - 0.5) * 0.16]));
  const height = (x, y, s, side) => {
    const k = Math.min(1, Math.max(0, -s / 0.42));
    const dome = Math.sqrt(1 - (1 - k) * (1 - k)) * 0.75 + 0.25 * Math.min(1, -s / 0.9);
    let best = 1e9, off = 0;
    for (const p of planes[side]) { const dd = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (dd < best) { best = dd; off = p[4] + ((x - p[0]) * p[2] + (y - p[1]) * p[3]) * 0.35; } }
    return Math.max(0, thick * dome + off * k);
  };
  const S = new Float32Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) S[j * (nx + 1) + i] = sd(X(i), Y(j));
  const b = new Builder();
  b.mat(L.coal, look.tint, look.rough, look.metal);
  const cx = w / 2, cy = h / 2;
  const P = (i, j, side) => {
    let x = X(i), y = Y(j), s = S[j * (nx + 1) + i];
    if (s > 0) {
      // pull outside corners onto the outline
      const e = 0.05;
      for (let it = 0; it < 2; it++) {
        const gx = sd(x + e, y) - sd(x - e, y), gy = sd(x, y + e) - sd(x, y - e), gl = Math.hypot(gx, gy) || 1;
        x -= (gx / gl) * s; y -= (gy / gl) * s; s = sd(x, y);
        if (Math.abs(s) < 0.01) break;
      }
      return [x - cx, y - cy, 0];
    }
    const z = height(x, y, s, side);
    return [x - cx, y - cy, side ? -z : z];
  };
  const G = [0, 1].map((side) => { const a = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) a.push(P(i, j, side)); return a; });
  const uo = r() * 10;
  const shade = (p) => 0.75 + 0.5 * Math.min(1, Math.abs(p[2]) / thick);
  for (let side = 0; side < 2; side++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const k = j * (nx + 1) + i, ids = [k, k + 1, k + nx + 2, k + nx + 1];
    if (ids.every((q) => S[q] > 0)) continue;
    const [a, bb, c, dd] = ids.map((q) => G[side][q]);
    const tri = (p, q, s) => {
      const ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], vx = s[0] - p[0], vy = s[1] - p[1], vz = s[2] - p[2];
      const n1 = uy * vz - uz * vy, n2 = uz * vx - ux * vz, n3 = ux * vy - uy * vx, l = Math.hypot(n1, n2, n3);
      if (l < 1e-9) return;
      const fl = 0.85 + 0.3 * (((Math.sin((p[0] * 12.9 + p[1] * 78.2 + side) * 3.1) * 43758.5) % 1 + 1) % 1);
      for (const v of [p, q, s]) b.idx.push(b.vert(v[0], v[1], v[2], n1 / l, n2 / l, n3 / l, v[0] * 0.45 + v[2] * 0.3 + uo, v[1] * 0.45 + uo, shade(v) * fl));
    };
    const flipDiag = (i + j) & 1;
    const T = flipDiag ? [[a, bb, c], [a, c, dd]] : [[a, bb, dd], [bb, c, dd]];
    for (const [p, q, s] of T) side ? tri(p, s, q) : tri(p, q, s);
  }
  const sh = SHAPES[d.shape];
  const cellC = (n) => { const [x, y] = sh.cells[n % sh.cells.length]; return [x + 0.5 - cx + (r() - 0.5) * 0.5, h - y - 0.5 - cy + (r() - 0.5) * 0.5]; };
  const surfZ = (x, y, side) => { const s = sd(x + cx, y + cy); return s < 0 ? height(x + cx, y + cy, s, side) : 0; };
  if (look.fleck) {
    b.mat(L.flat, look.fleck, 0.25, 1, 0.02);
    for (let i = 0; i < sh.n * 5; i++) { const [x, y] = cellC(i), side = i & 1, z = surfZ(x, y, side); if (z > 0.1) b.box(0.07 + r() * 0.07, 0.05 + r() * 0.05, 0.06, x, y, (side ? -1 : 1) * (z - 0.01), r() * 3, r() * 3, r() * 3); }
  }
  if (d.dirt) {
    b.mat(L.rock, [0.75, 0.68, 0.6], 1);
    for (let i = 0; i < sh.n * 2; i++) { const [x, y] = cellC(i), side = i & 1, z = surfZ(x, y, side); if (z > 0.1) b.rock(0.2 + r() * 0.12, x, y, (side ? -1 : 1) * (z - 0.06), { sy: 1, sz: 0.45, n: 6, m: 4, seed: i + seed, ry: 0, rz: r() * 3 }); }
  }
  if (d.fossil) {
    // an ammonite pressed into the face
    const [x0, y0] = sh.cells[sh.n >> 1], x = x0 + 0.5 - cx, y = h - y0 - 0.5 - cy, z = surfZ(x, y, 0);
    b.mat(L.rock, [1.5, 1.3, 1.0], 0.7);
    const pts = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 15, rr = 0.03 + t * t * 0.27; pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr, z + 0.01]); }
    b.tube(pts, (v) => 0.012 + v * 0.06, { n: 6, segs: 60 });
  }
  const g = b.geometry();
  g.userData.thick = thick;
  cache.set(key, g);
  return g;
}

// Matrix placing a lump geometry (built unrotated) so that it matches orientation `o`.
const _a = new THREE.Matrix4();
export function orientMatrix(o, m = new THREE.Matrix4()) {
  // screen-space y is down in the pack; here y is up, so a clockwise turn is -90° about z.
  m.makeRotationZ((-(o & 3) * Math.PI) / 2);
  if (o & 4) m.multiply(_a.makeRotationY(Math.PI)); // turning it over mirrors the outline
  return m;
}
