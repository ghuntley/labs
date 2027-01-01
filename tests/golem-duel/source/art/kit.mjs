// Shared sculpting helpers over engine/art/sculpt.mjs: distance fields, casting them onto sheets,
// packing sheets into one picture, and carrying the fine shape of a cast into the relief picture.
import fs from 'node:fs';
import path from 'node:path';
import { Model, noise, billows, dice, clamp, mix, ease, blend, hex, add, sub, mul, unit, cross, dot, turned, tau, through, loft, ball, lathe } from '../engine/art/sculpt.mjs';
import { jpeg } from '../engine/art/jpeg.mjs';
export { Model, noise, billows, dice, clamp, mix, ease, blend, hex, add, sub, mul, unit, cross, dot, turned, tau, through, loft, ball, lathe };

const { sin, cos, abs, min, max, floor, sqrt, PI, round } = Math;
const hypot = (a, b, c = 0) => sqrt(a * a + b * b + c * c);
export const len = (a) => hypot(a[0], a[1], a[2]);
export const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
export const fract = (x) => x - floor(x);
export const hash = (x, y = 0, z = 0) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x1b873593); h = Math.imul(h ^ h >>> 15, 0x85ebca6b); h = Math.imul(h ^ h >>> 13, 0xc2b2ae35); return ((h ^ h >>> 16) >>> 0) / 4294967296; };

/** Cells: [distance to nearest, distance to the border, id]. */
export function cells(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z);
  let d1 = 9, d2 = 9, id = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const X = i + a, Y = j + b, Z = k + c;
    const dx = X + 0.15 + 0.7 * hash(X, Y, Z) - x, dy = Y + 0.15 + 0.7 * hash(Y, Z, X + 7) - y, dz = Z + 0.15 + 0.7 * hash(Z, X + 3, Y) - z;
    const d = dx * dx + dy * dy + dz * dz;
    if (d < d1) { d2 = d1; d1 = d; id = hash(X + 11, Y, Z); } else if (d < d2) d2 = d;
  }
  d1 = sqrt(d1); d2 = sqrt(d2);
  return [d1, (d2 - d1) * 0.5, id];
}
export function cells2(x, y, s = 0) {
  const i = floor(x), j = floor(y);
  let d1 = 9, d2 = 9, id = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    const X = i + a, Y = j + b;
    const dx = X + 0.15 + 0.7 * hash(X, Y, s) - x, dy = Y + 0.15 + 0.7 * hash(Y, X, s + 5) - y, d = dx * dx + dy * dy;
    if (d < d1) { d2 = d1; d1 = d; id = hash(X, Y, s + 9); } else if (d < d2) d2 = d;
  }
  d1 = sqrt(d1); d2 = sqrt(d2);
  return [d1, (d2 - d1) * 0.5, id];
}

// ------------------------------------------------------------------ distance fields, (x, y, z) => metres
export const smin = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const union = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; };
export const minus = (k, a, ...fs) => (x, y, z) => { let d = a(x, y, z); for (const f of fs) d = smax(d, -f(x, y, z), k); return d; };
export const both = (k, ...fs) => (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smax(d, fs[i](x, y, z), k); return d; };
export const sphere = (c, r) => (x, y, z) => hypot(x - c[0], y - c[1], z - c[2]) - r;
export const egg = (c, r) => (x, y, z) => {
  const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2];
  const k0 = hypot(a, b, d), k1 = hypot(a / r[0], b / r[1], d / r[2]) || 1e-6;
  return k0 * (k0 - 1) / k1;
};
export const box = (c, h, r = 0) => (x, y, z) => {
  const a = abs(x - c[0]) - h[0] + r, b = abs(y - c[1]) - h[1] + r, d = abs(z - c[2]) - h[2] + r;
  return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - r;
};
export const limb = (a, b, r0, r1 = r0) => {
  const ab = sub(b, a), l2 = dot(ab, ab) || 1e-9;
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * ab[0] + py * ab[1] + pz * ab[2]) / l2);
    return hypot(px - ab[0] * t, py - ab[1] * t, pz - ab[2] * t) - mix(r0, r1, t);
  };
};
/** Inside where dot(n, p) < d. */
export const plane = (n, d) => { const u = unit(n); return (x, y, z) => u[0] * x + u[1] * y + u[2] * z - d; };
/** A convex body from planes [nx, ny, nz, d]. */
export const hull = (planes, k = 0.03) => {
  const P = planes.map(([a, b, c, d]) => [...unit([a, b, c]), d]);
  return (x, y, z) => { let d = -1e9; for (let i = 0; i < P.length; i++) { const q = P[i]; d = smax(d, q[0] * x + q[1] * y + q[2] * z - q[3], k); } return d; };
};
/** Turned about its own origin, then moved. */
export function placed(f, at = [0, 0, 0], rot = [0, 0, 0]) {
  const X = turned([1, 0, 0], rot), Y = turned([0, 1, 0], rot), Z = turned([0, 0, 1], rot);
  return (x, y, z) => { x -= at[0]; y -= at[1]; z -= at[2]; return f(x * X[0] + y * X[1] + z * X[2], x * Y[0] + y * Y[1] + z * Y[2], x * Z[0] + y * Z[1] + z * Z[2]); };
}
export const rough = (f, amp, freq, seed = 0, n = 3) => (x, y, z) => f(x, y, z) + (billows(x * freq + seed, y * freq + seed * 0.7, z * freq, n) - 0.5) * 2 * amp;
export const mirrored = (f) => (x, y, z) => f(abs(x), y, z);

/** A hewn block: a box with slanted sides, chamfered edges and chipped corners, about the origin. */
export function hewn(h, { seed = 1, taper = 1, taperZ = taper, chamfer = 0.12, chips = 3, chip = 0.18, jitter = 0.06, k = 0.03, sides = 0, lean = 0 } = {}) {
  const r = dice(seed * 977 + 13), P = [], [hx, hy, hz] = h, m = min(hx, hy, hz);
  const j = () => r.of(-jitter, jitter);
  // side planes leaning so that the top is `taper` times the bottom
  const side = (nx, nz, d, t) => { const slope = (d * (1 - t)) / (2 * hy); const n = unit([nx + j() * 0.5, slope + j() * 0.5, nz + j() * 0.5]); P.push([...n, d * (1 + t) / 2 * hypot(n[0], n[2])]); };
  const count = sides || 4;
  for (let i = 0; i < count; i++) {
    const a = i / count * tau, nx = cos(a), nz = sin(a);
    if (sides) side(nx, nz, 1 / hypot(nx / hx, nz / hz), taper); else side(round(nx), round(nz), abs(nx) > 0.5 ? hx : hz, abs(nx) > 0.5 ? taper : taperZ);
  }
  P.push([...unit([j() + lean, 1, j()]), hy], [...unit([j(), -1, j()]), hy]);
  const c = chamfer * m;
  const corners = [];
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) / count * tau, nx = cos(a), nz = sin(a);
    const reach = (t, tz) => sides ? 1 / hypot(nx / (hx * t), nz / (hz * t)) / cos(PI / count) : hypot(hx * t, hz * tz);
    const ux = sides ? nx : Math.sign(nx) * hx / hypot(hx, hz), uz = sides ? nz : Math.sign(nz) * hz / hypot(hx, hz);
    const dx = sides ? nx : Math.sign(nx) * 0.7071, dz = sides ? nz : Math.sign(nz) * 0.7071;
    const tm = (1 + taper) / 2, tzm = (1 + taperZ) / 2;
    if (!sides) P.push([dx, (reach(1, 1) - reach(taper, taperZ)) / (2 * hy) * 0.8, dz, (hx * tm + hz * tzm) * 0.7071 - c * r.of(0.7, 1.4)]);
    corners.push([ux, uz, reach]);
    const b = i / count * tau, bx = cos(b), bz = sin(b), d = sides ? 1 / hypot(bx / hx, bz / hz) : (abs(bx) > 0.5 ? hx : hz), t = sides ? taper : (abs(bx) > 0.5 ? taper : taperZ);
    for (const s of [1, -1]) {
      const n = unit([bx + j(), s + j(), bz + j()]), e = [bx * d * (s > 0 ? t : 1), s * hy, bz * d * (s > 0 ? t : 1)];
      P.push([...n, dot(n, e) - c * r.of(0.6, 1.3)]);
    }
  }
  for (let i = 0; i < chips; i++) {
    const [ux, uz, reach] = corners[floor(r() * corners.length)], s = r() < 0.6 ? 1 : -1, R = s > 0 ? reach(taper, taperZ) : reach(1, 1);
    const e = [ux * R, s * hy, uz * R], n = unit([ux + r.of(-0.4, 0.4), s * r.of(0.5, 1.3), uz + r.of(-0.4, 0.4)]);
    P.push([...n, dot(n, e) - chip * m * r.of(0.8, 2.0)]);
  }
  return hull(P, k * m + 0.004);
}

export function grad(f, x, y, z, e = 0.004) {
  return unit([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);
}
/** How far out along a ray from inside the surface lies (the outermost crossing). */
function castRay(f, o, d, far) {
  // march inward from outside, so that the outermost surface is found
  let t = far;
  for (let i = 0; i < 90; i++) {
    const s = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t);
    if (s < 0.0008) return max(t, 0.002);
    t -= max(s * 0.9, 0.002);
    if (t <= 0) return 0.002;
  }
  return max(t, 0.002);
}

/** A dense, cached sampling of a sheet. */
export function cached(f, nu, nv, wrap = false) {
  const g = new Float32Array((nu + 1) * (nv + 1) * 3);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) g.set(f(wrap && i === nu ? 0 : i / nu, j / nv), (j * (nu + 1) + i) * 3);
  const at = (u, v) => {
    u = wrap ? u - floor(u) : clamp(u); v = clamp(v);
    const a = u * nu, b = v * nv, i = min(floor(a), nu - 1), j = min(floor(b), nv - 1), s = a - i, t = b - j;
    const o = (j * (nu + 1) + i) * 3, q = o + (nu + 1) * 3;
    return [mix(mix(g[o], g[o + 3], s), mix(g[q], g[q + 3], s), t), mix(mix(g[o + 1], g[o + 4], s), mix(g[q + 1], g[q + 4], s), t), mix(mix(g[o + 2], g[o + 5], s), mix(g[q + 2], g[q + 5], s), t)];
  };
  at.middle = f.middle; at.wrap = wrap; at.grid = g; at.nu = nu; at.nv = nv;
  return at;
}

/**
 * Casts a distance field onto sheets. Rays leave a core segment from `a` to `b`.
 * Returns sheets: one wrapped sheet (round) or six box faces (faces: true).
 */
export function cast(f, { c = [0, 0, 0], a = c, b = c, far = 3, res = 96, faces = false, ext = [1, 1, 1], rot = null, skip = [], pole = 0.02, up = null, r: opts_r = 0.4 } = {}) {
  const axis = sub(b, a), L = len(axis);
  const W = L > 1e-6 ? mul(axis, 1 / L) : (up ?? [0, 1, 0]);
  const mid = blend(a, b, 0.5);
  const core = (t) => blend(a, b, clamp(t));
  const out = [];
  if (!faces) {
    const X = unit(abs(W[0]) < 0.9 ? cross(W, [0, 0, 1]) : cross(W, [0, 1, 0])), Z = cross(X, W);
    const cap = L > 1e-6 ? clamp(0.5 * (opts_r / (opts_r + L * 0.5)), 0.12, 0.4) : 0.5;
    const ray = (u, v) => {
      const ang = u * tau + PI / 2;
      let o, el;
      if (v < cap) { o = a; el = mix(-PI / 2 + pole, 0, v / cap); }
      else if (v > 1 - cap) { o = b; el = mix(0, PI / 2 - pole, (v - 1 + cap) / cap); }
      else { o = cap < 0.5 ? core((v - cap) / (1 - 2 * cap)) : a; el = 0; }
      const ce = cos(el), se = sin(el), cu = cos(ang) * ce, su = sin(ang) * ce;
      return [o, [X[0] * cu + Z[0] * su + W[0] * se, X[1] * cu + Z[1] * su + W[1] * se, X[2] * cu + Z[2] * su + W[2] * se]];
    };
    const g = (u, v) => { const [o, d] = ray(u, v); return add(o, mul(d, castRay(f, o, d, far))); };
    g.middle = (v) => core((v - cap) / max(1 - 2 * cap, 1e-6));
    if (L <= 1e-6) g.middle = () => a;
    const s = cached(g, res, round(res * 0.75), true); s.sdf = f; out.push(s);
    return out;
  }
  const F = { px: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], nx: [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], py: [[0, 1, 0], [1, 0, 0], [0, 0, -1]], ny: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], pz: [[0, 0, 1], [1, 0, 0], [0, 1, 0]], nz: [[0, 0, -1], [-1, 0, 0], [0, 1, 0]] };
  const T = (p) => rot ? turned(p, rot) : p;
  for (const [name, [N, U, V]] of Object.entries(F)) {
    if (skip.includes(name)) continue;
    const g = (u, v) => {
      const s = tan1(u * 2 - 1), t = tan1(v * 2 - 1);
      const q = [0, 1, 2].map((k) => (N[k] + U[k] * s + V[k] * t) * ext[k]);
      const w = T(q);
      let o = mid;
      if (L > 1e-6) o = core(0.5 + dot(w, W) / L);
      const d = unit(sub(add(mid, w), o));
      return add(o, mul(d, castRay(f, o, d, far)));
    };
    g.middle = () => mid;
    const s = cached(g, res, res, false); s.sdf = f; s.face = name; out.push(s);
  }
  return out;
}
const tan1 = (x) => Math.tan(x * PI / 4);

/** Moves a sheet. */
export function moved(s, fn, back) {
  const at = (u, v) => fn(s(u, v));
  at.middle = (v, u) => fn(s.middle(v, u)); at.wrap = s.wrap;
  return at;
}

// ------------------------------------------------------------------ packing
function measure(at) {
  let w = 0, h = 0; const n = 8;
  for (let j = 0; j <= n; j++) { let l = 0, p = at(0, j / n); for (let i = 1; i <= n; i++) { const q = at(i / n, j / n); l += len(sub(q, p)); p = q; } w += l; }
  for (let i = 0; i <= n; i++) { let l = 0, p = at(i / n, 0); for (let j = 1; j <= n; j++) { const q = at(i / n, j / n); l += len(sub(q, p)); p = q; } h += l; }
  return [max(w / (n + 1), 0.01), max(h / (n + 1), 0.01)];
}

/**
 * A model whose sheets share one picture automatically.
 * `origin`: the joint, subtracted from every place when saved; looks still see whole-figure places.
 */
export class Piece {
  constructor(name, size = 1024, { origin = [0, 0, 0], mat = 'baked', high = size } = {}) {
    this.name = name; this.m = new Model('models/' + name); this.size = size; this.high = high; this.origin = origin;
    this.skin = this.m.skin(mat, size, high); this.list = [];
  }
  /** grid: [nu, nv] or a number of cells per metre. */
  sheet(at, look, { grid = 12, detail = 1, open = at.wrap === false, sdf = at.sdf, weight = 1, aspect = null } = {}) {
    const [w, h] = aspect ?? measure(at);
    let g = Array.isArray(grid) ? grid : [max(3, round(w * grid)), max(2, round(h * grid))];
    this.list.push({ at, look, g, w: w * detail * weight, h: h * detail * weight, open, sdf });
    return this;
  }
  cast(f, opts, look, o = {}) { for (const s of cast(f, opts)) this.sheet(s, look, { ...o, grid: Array.isArray(o.grid) ? o.grid : (o.grid ?? 10) }); return this; }
  stuff(name, o) {
    const s = this.m.stuff(name, o), O = this.origin, me = { ...s };
    const sh = (p) => sub(p, O);
    me.tri = (a, b, c, ca, cb, cc, n) => s.tri(sh(a), sh(b), sh(c), ca, cb, cc, n);
    me.quad = (a, b, c, d, col, n) => s.quad(sh(a), sh(b), sh(c), sh(d), col, n);
    me.sheet = (at, nu, nv, paint, out = at.middle) => s.sheet((u, v) => sh(at(u, v)), nu, nv, (p, u, v, n) => paint(add(p, O), u, v, n), typeof out === 'function' ? (v, u) => sh(out(v, u)) : sh(out));
    return me;
  }
  beside(at, nu, nv) { const O = this.origin; const f = (u, v) => sub(at(u, v), O); f.middle = (v, u) => sub(at.middle(v, u), O); this.m.beside(f, nu, nv); }

  save(opts = {}, { rebake = true, crease = 0.6, quality = 90, edit = null } = {}) {
    const W = this.size, H = this.high, O = this.origin, GAP = 6;
    const fit = (k) => {
      const px = this.list.map((s) => [max(8, min(W - GAP, round(s.w * k))), max(8, min(H - GAP, round(s.h * k)))]);
      let x = 0, y = 0, row = 0;
      for (const [w, h] of [...px].sort((a, b) => b[1] - a[1])) { if (x + w + GAP > W) { x = 0; y += row; row = 0; } if (y + h + GAP > H) return null; x += w + GAP; row = max(row, h + GAP); }
      return px;
    };
    if (this.list.length) {
      let lo = 1, hi = 20000; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (fit(m)) lo = m; else hi = m; }
      const px = fit(lo); this.density = lo;
      if (px.some((q) => !(q[0] > 0 && q[1] > 0))) throw Error(JSON.stringify(this.list.map((s) => [s.w, s.h])));
      this.list.forEach((s, i) => {
        const at = (u, v) => sub(s.at(u, v), O), out = (v, u) => sub(s.at.middle(v, u), O);
        s.px = px[i]; s.rec = new Float32Array((px[i][0] + GAP) * (px[i][1] + GAP) * 4); s.n = 0;
        this.skin.sheet(at, s.g, px[i], (u, v, p, n) => {
          const q = add(p, O);
          let N = n;
          if (rebake && s.sdf) { const g = grad(s.sdf, q[0], q[1], q[2], max(0.6 / lo, 0.002)); if (dot(g, n) > 0.2) N = g; }
          const l = s.look(q, N, u, v);
          const o = s.n++ * 4; s.rec[o] = N[0]; s.rec[o + 1] = N[1]; s.rec[o + 2] = N[2]; s.rec[o + 3] = l.h ?? 0;
          return l;
        }, { out, open: s.open });
      });
    } else this.m.skins = [];
    const o2 = { ...opts }; if (o2.ground != null) o2.ground -= O[1];
    this.m.save(process.cwd(), o2);
    if ((rebake && this.list.length) || edit) this.finish({ rebake, crease, quality, edit });
  }

  /** Smooths normals over seams, keeps hard creases, and writes the relief against the normals the mesh really has. */
  finish({ rebake, crease, quality, edit }) {
    const file = path.join(process.cwd(), 'assets', 'models', this.name + '.glb');
    const glb = readGlb(file);
    if (rebake && this.list.length) {
      const k = this.m.skins[0], W = this.size, H = this.high;
      const prim = glb.doc.meshes[0].primitives.at(-1), mat = glb.doc.materials[prim.material];
      const pos = glb.read(prim.attributes.POSITION), nor = glb.read(prim.attributes.NORMAL), uv = glb.read(prim.attributes.TEXCOORD_0), idx = glb.read(prim.indices);
      // per-patch vertex ranges
      let first = 0; const ranges = k.patches.map((p) => { const r = [first, p.grid.p.length]; first += r[1]; return r; });
      // weld by place
      const key = (i) => `${round(pos[i * 3] * 2000)},${round(pos[i * 3 + 1] * 2000)},${round(pos[i * 3 + 2] * 2000)}`;
      const groups = new Map();
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        const fn = cross(sub(P(b), P(a)), sub(P(c), P(a))), l = len(fn); if (l < 1e-12) continue;
        const un = mul(fn, 1 / l);
        for (const i of [a, b, c]) { const kk = key(i); let g = groups.get(kk); if (!g) groups.set(kk, g = []); g.push([un, sqrt(l)]); }
      }
      const fixed = new Float32Array(nor.length);
      // first pass: the smooth normal of each vertex from its own faces
      const own = new Float32Array(nor.length);
      for (let t = 0; t < idx.length; t += 3) {
        const [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]], P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
        const fn = cross(sub(P(b), P(a)), sub(P(c), P(a))), l = len(fn); if (l < 1e-12) continue;
        for (const i of [a, b, c]) for (let q = 0; q < 3; q++) own[i * 3 + q] += fn[q] / sqrt(l);
      }
      for (let i = 0; i < pos.length / 3; i++) {
        let base = unit([own[i * 3], own[i * 3 + 1], own[i * 3 + 2]]);
        if (len(base) < 0.5) base = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
        const g = groups.get(key(i)) ?? []; let s = [0, 0, 0];
        for (const [n, w] of g) if (dot(n, base) > crease) s = add(s, mul(n, w));
        s = len(s) > 0 ? unit(s) : base;
        fixed.set(s, i * 3);
      }
      // never let a triangle run against its normals
      for (let t = 0; t < idx.length; t += 3) {
        const T = [idx[t], idx[t + 1], idx[t + 2]], P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], N = (i) => [fixed[i * 3], fixed[i * 3 + 1], fixed[i * 3 + 2]];
        const fn = unit(cross(sub(P(T[1]), P(T[0])), sub(P(T[2]), P(T[0]))));
        if (T.reduce((s, i) => s + dot(N(i), fn), 0) < 0.3) for (const i of T) fixed.set(unit(add(N(i), mul(fn, 1.5))), i * 3);
      }
      const img = Buffer.alloc(W * H * 3); for (let i = 0; i < img.length; i += 3) { img[i] = 128; img[i + 1] = 128; img[i + 2] = 255; }
      const byte = (v) => max(0, min(255, round(v * 255)));
      k.patches.forEach((p, pi) => {
        const s = this.list[pi], [w, h] = p.px, PW = w + 6, PH = h + 6, g = p.grid, base = ranges[pi][0];
        const hi = new Float32Array(PW * PH * 3), at = new Float32Array(PW * PH * 3);
        const where = (i, j) => { let u = (i - 3 + 0.5) / w; if (p.open) u = clamp(u); return [u, clamp((j - 3 + 0.5) / h, 0.001, 0.999)]; };
        for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
          const o = j * PW + i, q = p.at(...where(i, j)), r = s.rec;
          at.set(q, o * 3); hi[o * 3] = q[0] + r[o * 4] * r[o * 4 + 3]; hi[o * 3 + 1] = q[1] + r[o * 4 + 1] * r[o * 4 + 3]; hi[o * 3 + 2] = q[2] + r[o * 4 + 2] * r[o * 4 + 3];
        }
        const get = (A, i, j) => { const o = (clamp(j, 0, PH - 1) * PW + clamp(i, 0, PW - 1)) * 3; return [A[o], A[o + 1], A[o + 2]]; };
        const V = (A, i) => [A[(base + i) * 3], A[(base + i) * 3 + 1], A[(base + i) * 3 + 2]];
        const sg = g.flip ? -1 : 1;
        for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
          const o = j * PW + i, jj = clamp(j, 3, PH - 4), ii = p.open ? clamp(i, 3, PW - 4) : i;
          const [u, v] = where(i, j), gu = (((u % 1) + 1) % 1) * p.nu, gv = v * p.nv;
          const gu2 = p.open && u >= 1 ? p.nu : gu;
          const a = min(floor(gu2), p.nu - 1), c = min(floor(gv), p.nv - 1), fu = gu2 - a, fv = gv - c;
          const A = c * (p.nu + 1) + a, B = A + 1, C = A + p.nu + 1, D = C + 1;
          let mn, du, dv;
          if (fu + fv <= 1) {
            const na = V(fixed, A), nb = V(fixed, B), nc = V(fixed, C);
            mn = unit([0, 1, 2].map((q) => na[q] + (nb[q] - na[q]) * fu + (nc[q] - na[q]) * fv));
            const pa = V(pos, A); du = sub(V(pos, B), pa); dv = sub(V(pos, C), pa);
          } else {
            const nd = V(fixed, D), nb = V(fixed, B), nc = V(fixed, C);
            mn = unit([0, 1, 2].map((q) => nd[q] + (nc[q] - nd[q]) * (1 - fu) + (nb[q] - nd[q]) * (1 - fv)));
            const pd = V(pos, D); du = sub(pd, V(pos, C)); dv = sub(pd, V(pos, B));
          }
          const N = [s.rec[o * 4], s.rec[o * 4 + 1], s.rec[o * 4 + 2]];
          const g0 = mul(unit(cross(sub(get(at, ii + 1, jj), get(at, ii - 1, jj)), sub(get(at, ii, jj + 1), get(at, ii, jj - 1)))), sg);
          const g1 = mul(unit(cross(sub(get(hi, ii + 1, jj), get(hi, ii - 1, jj)), sub(get(hi, ii, jj + 1), get(hi, ii, jj - 1)))), sg);
          let target = N;
          if (len(g0) > 0.5 && len(g1) > 0.5) { const d = sub(g1, g0); target = unit(add(N, sub(d, mul(N, dot(d, N))))); }
          const t = unit(sub(du, mul(mn, dot(mn, du))));
          let b = cross(mn, t); if (dot(b, dv) > 0) b = mul(b, -1);
          const e = unit([dot(target, t), dot(target, b), max(dot(target, mn), 0.15)]);
          const T3 = ((p.y - 3 + j) * W + p.x - 3 + i) * 3;
          img[T3] = byte(e[0] * 0.498 + 0.502); img[T3 + 1] = byte(e[1] * 0.498 + 0.502); img[T3 + 2] = byte(e[2] * 0.498 + 0.502);
        }
      });
      glb.write(prim.attributes.NORMAL, fixed);
      const im = glb.doc.images[glb.doc.textures[mat.normalTexture.index].source];
      glb.views[im.bufferView] = Buffer.from(jpeg(img, W, H, quality));
    }
    if (edit) edit(glb);
    glb.save(file);
  }
}

export function readGlb(file) {
  const b = fs.readFileSync(file), n = b.readUInt32LE(12), doc = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
  const views = doc.bufferViews.map((v) => Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength)));
  const g = {
    doc, views,
    read(i) { const a = doc.accessors[i], v = views[a.bufferView], c = v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength); return a.componentType === 5126 ? new Float32Array(c) : a.componentType === 5123 ? new Uint16Array(c) : new Uint32Array(c); },
    write(i, arr) { const a = doc.accessors[i]; views[a.bufferView] = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength); },
    save(f) {
      let size = 0; const chunks = [];
      doc.bufferViews.forEach((v, i) => { const d = views[i], pad = -d.length & 3; v.byteOffset = size; v.byteLength = d.length; chunks.push(d, Buffer.alloc(pad)); size += d.length + pad; });
      doc.buffers[0].byteLength = size;
      const text = Buffer.from(JSON.stringify(doc)), json = Buffer.concat([text, Buffer.alloc(-text.length & 3, ' ')]), head = Buffer.alloc(20), mid = Buffer.alloc(8);
      head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + json.length + size, 8); head.writeUInt32LE(json.length, 12); head.write('JSON', 16);
      mid.writeUInt32LE(size, 0); mid.write('BIN\0', 4);
      fs.writeFileSync(f, Buffer.concat([head, json, mid, ...chunks]));
    },
  };
  return g;
}

// ------------------------------------------------------------------ carving
export function seg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1e-9));
  return hypot(px - ax - dx * t, py - ay - dy * t);
}
export function strokes(px, py, list) { let d = 1e9; for (const s of list) for (let i = 0; i + 1 < s.length; i++) d = min(d, seg(px, py, s[i][0], s[i][1], s[i + 1][0], s[i + 1][1])); return d; }
/** Angular runes in a cell from -0.5..0.5 wide and -1..1 high. */
export const RUNES = [
  [[[0, -1], [0, 1]], [[0, 0.2], [0.5, 0.8]], [[0, -0.3], [0.5, 0.3]]],
  [[[-0.4, -1], [-0.4, 1], [0.4, 0.4], [0.4, -1]]],
  [[[-0.3, -1], [-0.3, 1]], [[-0.3, 0.5], [0.4, 0], [-0.3, -0.5]]],
  [[[0, -1], [0, 1]], [[-0.5, 0.9], [0, 0.3], [0.5, 0.9]]],
  [[[0, 1], [0.5, 0.3], [-0.5, -1]], [[0, 1], [-0.5, 0.3], [0.5, -1]]],
  [[[-0.4, -1], [-0.4, 1], [0.4, 0.2], [-0.4, 0.2]], [[-0.1, 0.2], [0.45, -1]]],
  [[[-0.4, -1], [-0.4, 1]], [[0.4, -1], [0.4, 1]], [[-0.4, 0.4], [0.4, -0.2]]],
  [[[0, -1], [0, 1]], [[-0.45, 0.5], [0, 1], [0.45, 0.5]]],
  [[[-0.45, -1], [0.45, 1]], [[0.45, -1], [-0.45, 1]], [[-0.45, -1], [-0.45, 1]], [[0.45, -1], [0.45, 1]]],
  [[[0.3, 1], [-0.35, 0.3], [0.35, -0.3], [-0.3, -1]]],
];
export const rune = (i, x, y) => strokes(x, y, RUNES[((i % RUNES.length) + RUNES.length) % RUNES.length]);

/** Curvature of a field at a surface point: > 0 on outer edges, < 0 in hollows. */
export function bend(f, p, n, r = 0.08) {
  const [x, y, z] = p;
  const o = f(x + n[0] * r, y + n[1] * r, z + n[2] * r) / r, i = -f(x - n[0] * r, y - n[1] * r, z - n[2] * r) / r;
  return clamp((o - i) * 2.2 + (1 - i) * 0.8 - (1 - o) * 0.8, -1, 1);
}
/** A look for a cast stone that knows its edges and hollows. */
export const carved = (f, mat, extra = () => ({}), r = 0.08) => (p, n, u, v) => {
  const b = bend(f, p, n, r), e = extra(p, n, u, v) ?? {};
  if (e.c) return e;
  return mat(p, n, { ...e, edge: max(e.edge ?? 0, ease(0.15, 0.7, b)), hollow: max(e.hollow ?? 0, ease(0.1, 0.6, -b)) });
};
/** Projects a carving onto the side of a body that faces `dir`. Returns [x, y, facing]. */
export function facing(p, n, c, dir, upv = [0, 1, 0]) {
  const D = unit(dir), R = unit(cross(upv, D)), U = cross(D, R), q = sub(p, c);
  return [dot(q, R), dot(q, U), dot(n, D), dot(q, D)];
}

/** A body of elliptical rings. rows: [y, rx, rzFront, rzBack, zc, xc]. `warp(a, v, row)` scales the radius. */
export function rings(rows, { warp = null, square = 2, turn = 0 } = {}) {
  const R = rows.map((r) => [r[0], r[1], r[2], r[3] ?? r[2], r[4] ?? 0, r[5] ?? 0]);
  const pw = (v) => Math.sign(v) * abs(v) ** (2 / square);
  const at = (u, v) => {
    const r = through(R, v), a = u * tau + turn, sx = pw(sin(a)), sz = pw(cos(a));
    const k = warp ? warp(a, v, r) : 1;
    return [r[5] + sx * max(r[1], 0.001) * k, r[0], r[4] + sz * max(sz > 0 ? r[3] : r[2], 0.001) * k];
  };
  at.middle = (v) => { const r = through(R, v); return [r[5], r[0], r[4]]; };
  at.wrap = true;
  return at;
}
/** A tube through points [[x,y,z,r],...]. */
export function tube(rows, o = {}) { const f = loft(rows.map((r) => [r[0], r[1], r[2], r[3], r[4] ?? r[3], r[5] ?? r[4] ?? r[3]]), o); f.wrap = true; return f; }
/** Both sides of a cloth sheet. f(u,v) and an outward hint. */
export function clothSheet(P, f, inside, look, lookIn, o = {}) {
  const a = (u, v) => f(u, v); a.middle = (v, u) => inside(u, v); a.wrap = false;
  const b = (u, v) => { const p = f(u, v), q = inside(u, v); return add(p, mul(unit(sub(q, p)), o.thick ?? 0.006)); };
  b.middle = (v, u) => { const p = f(u, v), q = inside(u, v); return sub(p, sub(q, p)); }; b.wrap = false;
  P.sheet(a, look, o); P.sheet(b, lookIn ?? look, { ...o, detail: (o.detail ?? 1) * 0.5 });
}
