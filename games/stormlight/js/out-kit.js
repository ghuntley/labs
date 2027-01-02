// Building kit for outdoor places: noise, a fast mesh writer, and the frame each outdoor builder works in.
import * as THREE from './three.js';
import { Batch, lib, model, bevelBox } from './models.js';
import { rng, clamp, lerp } from '../core/util.js';
export { rng, clamp, lerp };

// ------------------------------------------------------------------ noise
const perm = new Uint8Array(512), grad = new Float32Array(512);
{
  const r = rng(4177), p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = (i / 256) * 6.2832 + r(); grad[i * 2] = Math.cos(a); grad[i * 2 + 1] = Math.sin(a); }
}
export const hash1 = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Value noise in 0..1. */
export function vn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = perm[xi & 255], b = perm[(xi + 1) & 255], j = yi & 255;
  const p = perm[a + j], q = perm[b + j], r = perm[a + j + 1], s = perm[b + j + 1];
  return (p + (q - p) * u + (r - p) * v + (p - q - r + s) * u * v) / 255;
}
/** Gradient noise in about -1..1. */
export function gn(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const a = perm[xi & 255], b = perm[(xi + 1) & 255], j = yi & 255;
  let g = perm[a + j] * 2; const n00 = grad[g] * xf + grad[g + 1] * yf;
  g = perm[b + j] * 2; const n10 = grad[g] * (xf - 1) + grad[g + 1] * yf;
  g = perm[a + j + 1] * 2; const n01 = grad[g] * xf + grad[g + 1] * (yf - 1);
  g = perm[b + j + 1] * 2; const n11 = grad[g] * (xf - 1) + grad[g + 1] * (yf - 1);
  const t0 = n00 + (n10 - n00) * u, t1 = n01 + (n11 - n01) * u; return (t0 + (t1 - t0) * v) * 1.5;
}
/** Fractal noise in about -1..1. */
export function fb(x, y, o = 4) {
  let s = 0, a = 0.5, n = 0;
  for (let i = 0; i < o; i++) { s += gn(x, y) * a; n += a; a *= 0.5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 3.1; x = t + 7.7; }
  return (s / n) * 1.6;
}
/** Ridged fractal noise in 0..1, sharp crests. */
export function rg(x, y, o = 5) {
  let s = 0, a = 0.5, w = 1, n = 0;
  for (let i = 0; i < o; i++) { let r = 1 - Math.abs(gn(x, y)); r *= r; r *= w; w = clamp(r * 1.8, 0, 1); s += r * a; n += a; a *= 0.5; const t = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6 + 5.3; x = t + 1.7; }
  return s / n;
}
/** Noise in three dimensions, about -1..1. */
export const n3 = (x, y, z) => (gn(x + y * 0.71, z - y * 0.53) + gn(z * 0.9 + 31.7, y + x * 0.37)) * 0.8;
export const fb3 = (x, y, z, o = 3) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += n3(x, y, z) * a; a *= 0.5; x = x * 2.03 + 11; y = y * 2.03 + 7; z = z * 2.03 + 3; } return s * 1.3; };
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** Steps a height into terraces of `h` metres; `k` is how sheer the risers are. */
export const terrace = (y, h, k = 0.7) => { const t = y / h, i = Math.floor(t), f = t - i; return (i + lerp(f, ss(0.5 - (1 - k) * 0.5, 0.5 + (1 - k) * 0.5, f), 0.85)) * h; };

const cols = new Map();
/** Linear colour for a hex string, a THREE.Color or [r, g, b]. */
export function col(c) {
  if (c === undefined || c === null) return WHITE;
  if (c.isColor) return c;
  if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
  let v = cols.get(c); if (!v) cols.set(c, (v = new THREE.Color(c))); return v;
}
const WHITE = new THREE.Color(1, 1, 1);
export const tint = (c, k = 1) => col(c).clone().multiplyScalar(k);
export const mixc = (a, b, t) => col(a).clone().lerp(col(b), t);

// ------------------------------------------------------------------ mesh writer
const V = new THREE.Vector3(), N3 = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), M4 = new THREE.Matrix4(), S3 = new THREE.Vector3();
const cache = new Map();
const memo = (k, f) => { let v = cache.get(k); if (!v) cache.set(k, (v = f())); return v; };

/**
 * Writes generated geometry straight into a Batch. Shapes are given in the current frame,
 * which `at` places and `push`/`pop` nest. Colour alpha carries occlusion.
 */
export class Geo {
  constructor(B = new Batch(), o = {}) {
    this.B = B; this.m = new THREE.Matrix4(); this.nm = new THREE.Matrix3(); this.stack = []; this.ao = 1; this.foot = o.foot ?? 0; this.fine = o.fine ?? true; this.mats = o.mats || {}; this.ground = 0; this.mul = null;
  }
  mat(k) { return typeof k === 'string' ? this.mats[k] || lib.mats[k] : k; }
  /** Sets the frame outright. */
  at(x, y, z, ry = 0, s = 1, rx = 0, rz = 0) {
    if (typeof s === 'number') S3.set(s, s, s); else S3.set(s[0], s[1], s[2]);
    this.m.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S3); this.nm.getNormalMatrix(this.m); this.ground = y; return this;
  }
  /** Runs `fn` in a frame nested inside the current one. */
  in(x, y, z, ry, fn, s = 1, rx = 0, rz = 0) {
    const keep = this.m.clone(); if (typeof s === 'number') S3.set(s, s, s); else S3.set(s[0], s[1], s[2]);
    this.m.multiply(M4.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S3)); this.nm.getNormalMatrix(this.m);
    fn(this); this.m.copy(keep); this.nm.getNormalMatrix(this.m); return this;
  }
  /** World position of a point in the frame. */
  w(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.m); }
  buf(k) { const m = this.mat(k); const b = this.B.get(m); b.t = 1 / (m.userData.tile || 2); b.raw = !!m.userData.raw; return b; }
  /** One vertex. */
  v(b, x, y, z, nx, ny, nz, c, ao = 1, u = 0, w = 0, e0 = 1000, e1 = 1000, e2 = 1000, e3 = 1000, lim = -0.02, wear = 0) {
    const e = this.m.elements, n = this.nm.elements;
    const wy = e[1] * x + e[5] * y + e[9] * z + e[13];
    b.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], wy, e[2] * x + e[6] * y + e[10] * z + e[14]);
    let a = n[0] * nx + n[3] * ny + n[6] * nz, bb = n[1] * nx + n[4] * ny + n[7] * nz, cc = n[2] * nx + n[5] * ny + n[8] * nz; const l = Math.hypot(a, bb, cc) || 1;
    b.nor.push(a / l, bb / l, cc / l);
    let o = ao * this.ao; if (this.foot) o *= 0.55 + 0.45 * ss(0, this.foot, wy - this.ground);
    const k = this.mul; if (k) b.col.push(c.r * k.r, c.g * k.g, c.b * k.b, o); else b.col.push(c.r, c.g, c.b, o);
    if (b.raw) b.uv.push(u, w); else b.uv.push(u * b.t, w * b.t);
    b.edge.push(e0, e1, e2, e3); b.form.push(0, 0, lim, wear);
    return b.n++;
  }
  /** A flat four-sided face, corners anticlockwise seen from outside. */
  quad(k, p0, p1, p2, p3, c, ao = 1, ao1 = ao) {
    const b = this.buf(k), C = col(c);
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p3[0] - p0[0], vy = p3[1] - p0[1], vz = p3[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), o = b.n;
    const lu = Math.hypot(ux, uy, uz), lv = Math.hypot(vx, vy, vz);
    [p0, p1, p2, p3].forEach((p, i) => {
      const [u, w] = ay > ax && ay > az ? [p[0], p[2]] : ax > az ? [p[2], -p[1]] : [p[0], -p[1]];
      const su = i === 1 || i === 2 ? lu : 0, sv = i > 1 ? lv : 0;
      this.v(b, p[0], p[1], p[2], nx, ny, nz, C, i > 1 ? ao1 : ao, u, w, su, lv - sv, lu - su, sv, Math.min(lu, lv) * 0.2);
    });
    b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3); return this;
  }
  tri(k, p0, p1, p2, c, ao = 1) {
    const b = this.buf(k), C = col(c);
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), o = b.n;
    for (const p of [p0, p1, p2]) { const [u, w] = ay > ax && ay > az ? [p[0], p[2]] : ax > az ? [p[2], -p[1]] : [p[0], -p[1]]; this.v(b, p[0], p[1], p[2], nx, ny, nz, C, ao, u, w); }
    b.idx.push(o, o + 1, o + 2); return this;
  }
  /** Box standing on y, centred on x, z. `o.bev` chamfer, `o.ry`, `o.rx`, `o.rz`, `o.skip` faces to leave out ('b' bottom, 'k' back). */
  box(k, w, h, d, x, y, z, c, o) {
    const b = this.buf(k), C = col(c), thin = Math.min(w, h, d), ao = o?.ao ?? 1;
    let bev = o?.bev ?? (this.fine && thin > 0.06 ? Math.min(0.04, thin * 0.08) : 0);
    const rot = o && (o.ry || o.rx || o.rz);
    if (rot) { const keep = this.m.clone(); this.m.multiply(M4.compose(V.set(x, y + h / 2, z), Q.setFromEuler(E.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), S3.set(1, 1, 1))); this.nm.getNormalMatrix(this.m); this.box(k, w, h, d, 0, -h / 2, 0, c, { bev, ao, skip: o.skip }); this.m.copy(keep); this.nm.getNormalMatrix(this.m); return this; }
    const cy = y + h / 2, lim = thin * 0.25, skip = o?.skip || '';
    if (bev > 0) {
      const G = memo(`b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${bev.toFixed(3)}`, () => bevelBox(w, h, d, bev)), base = b.n, hw = w / 2, hh = h / 2, hd = d / 2;
      for (let i = 0; i < 96; i++) {
        const a = (i / 16) >> 1, px = G.pos[i * 3], py = G.pos[i * 3 + 1], pz = G.pos[i * 3 + 2];
        let u, v, hu, hv, U, W;
        if (a === 0) { u = pz; v = -py; hu = hd; hv = hh; U = z; W = -cy; } else if (a === 1) { u = px; v = pz; hu = hw; hv = hd; U = x; W = z; } else { u = px; v = -py; hu = hw; hv = hh; U = x; W = -cy; }
        this.v(b, x + px, cy + py, z + pz, G.nor[i * 3], G.nor[i * 3 + 1], G.nor[i * 3 + 2], C, ao, u + U, v + W, u + hu, v + hv, hu - u, hv - v, lim);
      }
      for (let i = 0; i < G.idx.length; i++) b.idx.push(base + G.idx[i]);
      return this;
    }
    const hw = w / 2, hh = h / 2, hd = d / 2;
    const face = (nx, ny, nz, ux, uy, uz, vx, vy, vz, hu, hv, off, U, W) => {
      const o0 = b.n;
      for (let i = 0; i < 4; i++) {
        const su = i === 1 || i === 2 ? 1 : -1, sv = i > 1 ? 1 : -1, pu = su * hu, pv = sv * hv;
        this.v(b, x + nx * off + ux * pu + vx * pv, cy + ny * off + uy * pu + vy * pv, z + nz * off + uz * pu + vz * pv, nx, ny, nz, C, ao, pu + U, -pv + W, pu + hu, hv - pv, hu - pu, pv + hv, lim);
      }
      b.idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
    };
    if (!skip.includes('f')) face(0, 0, 1, 1, 0, 0, 0, 1, 0, hw, hh, hd, x, -cy);
    if (!skip.includes('k')) face(0, 0, -1, -1, 0, 0, 0, 1, 0, hw, hh, hd, x, -cy);
    if (!skip.includes('r')) face(1, 0, 0, 0, 0, -1, 0, 1, 0, hd, hh, hw, z, -cy);
    if (!skip.includes('l')) face(-1, 0, 0, 0, 0, 1, 0, 1, 0, hd, hh, hw, z, -cy);
    if (!skip.includes('t')) face(0, 1, 0, 1, 0, 0, 0, 0, -1, hw, hd, hh, x, z);
    if (!skip.includes('b')) face(0, -1, 0, 1, 0, 0, 0, 0, 1, hw, hd, hh, x, z);
    return this;
  }
  /**
   * A sheet over a grid of points. P[j][i] = [x, y, z]; faces look along (i x j).
   * o: close (wrap i), flat, c(i, j, p) colour, ao(i, j, p), uv(i, j, p), flip, n(i, j, p) normal.
   */
  grid(k, P, c, o = {}) {
    const b = this.buf(k), R = P.length, Cn = P[0].length, close = !!o.close, W = close ? Cn + 1 : Cn, base = b.n, C = col(c);
    const at = (i, j) => P[clamp(j, 0, R - 1)][close ? ((i % Cn) + Cn) % Cn : clamp(i, 0, Cn - 1)];
    let acc = 0; const us = [0], vs = [0];
    for (let i = 1; i < W; i++) { const p = at(i - 1, R >> 1), q = at(i, R >> 1); us.push((acc += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))); }
    acc = 0; for (let j = 1; j < R; j++) { const p = at(Cn >> 1, j - 1), q = at(Cn >> 1, j); vs.push((acc += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]))); }
    const sg = o.flip ? -1 : 1;
    if (o.flat) {
      for (let j = 0; j < R - 1; j++) for (let i = 0; i < W - 1; i++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]; if (o.flip) q.reverse();
        const [p0, p1, p2, p3] = q.map(([a, d]) => at(a, d));
        const ux = p2[0] - p0[0], uy = p2[1] - p0[1], uz = p2[2] - p0[2], vx = p3[0] - p1[0], vy = p3[1] - p1[1], vz = p3[2] - p1[2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, o0 = b.n;
        q.forEach(([a, d], n) => { const p = [p0, p1, p2, p3][n], ii = a % Cn, uv = o.uv ? o.uv(a, d, p) : [us[a], -vs[d]]; this.v(b, p[0], p[1], p[2], nx, ny, nz, o.c ? o.c(ii, d, p) : C, o.ao ? o.ao(ii, d, p) : 1, uv[0], uv[1]); });
        b.idx.push(o0, o0 + 1, o0 + 2, o0, o0 + 2, o0 + 3);
      }
      return this;
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < W; i++) {
      const ii = i % Cn, p = P[j][ii]; let n;
      if (o.n) n = o.n(ii, j, p);
      else {
        const a = at(i + 1, j), bb = at(i - 1, j), d = at(i, j + 1), e = at(i, j - 1);
        let ux = a[0] - bb[0], uy = a[1] - bb[1], uz = a[2] - bb[2];
        if (Math.abs(ux) + Math.abs(uy) + Math.abs(uz) < 1e-6) { const jj = j ? j - 1 : 1, a2 = at(i + 1, jj), b2 = at(i - 1, jj); ux = a2[0] - b2[0]; uy = a2[1] - b2[1]; uz = a2[2] - b2[2]; }
        const vx = d[0] - e[0], vy = d[1] - e[1], vz = d[2] - e[2];
        n = [(uy * vz - uz * vy) * sg, (uz * vx - ux * vz) * sg, (ux * vy - uy * vx) * sg];
      }
      const uv = o.uv ? o.uv(i, j, p) : [us[i], -vs[j]];
      this.v(b, p[0], p[1], p[2], n[0], n[1], n[2], o.c ? o.c(ii, j, p) : C, o.ao ? o.ao(ii, j, p) : 1, uv[0], uv[1]);
    }
    for (let j = 0; j < R - 1; j++) for (let i = 0; i < W - 1; i++) {
      const a = base + j * W + i, d = a + W;
      if (o.flip) b.idx.push(a, d + 1, a + 1, a, d, d + 1); else b.idx.push(a, a + 1, d + 1, a, d + 1, d);
    }
    return this;
  }
  /** Turned solid from a profile [[r, y], ...] running upward. Creases sharper than ~40 degrees stay crisp. */
  lathe(k, prof, x, y, z, c, seg = 12, o = {}) {
    const b = this.buf(k), C = col(c), n = prof.length, a0 = o.a0 || 0, a1 = o.a1 ?? Math.PI * 2, sx = o.sx || 1, sz = o.sz || 1;
    const fn = []; for (let i = 0; i < n - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; fn.push([dy / l, -dr / l]); }
    let rmax = 0; for (const p of prof) rmax = Math.max(rmax, p[0]);
    const circ = rmax * (a1 - a0); let run = 0; const lens = [0]; for (let i = 1; i < n; i++) lens.push((run += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1])));
    const nAt = (i, s) => { const A = fn[Math.max(0, i - 1)], B = fn[Math.min(n - 2, i)]; if (o.smooth || A[0] * B[0] + A[1] * B[1] > 0.75) return [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; return fn[s]; };
    const ring = (i, s) => {
      const [r, h] = prof[i], [nr, ny] = nAt(i, s), base = b.n, cc = o.c ? o.c(i) : C, ao = o.ao ? o.ao(i) : 1;
      for (let q = 0; q <= seg; q++) { const a = a0 + ((a1 - a0) * q) / seg, ca = Math.cos(a), sa = Math.sin(a); this.v(b, x + ca * r * sx, y + h, z + sa * r * sz, ca * nr, ny, sa * nr, cc, ao, (q / seg) * circ, -lens[i], 1000, 1000, 1000, 1000, -0.02); }
      return base;
    };
    let prev = ring(0, 0);
    for (let i = 0; i < n - 1; i++) {
      const cur = ring(i + 1, i);
      for (let q = 0; q < seg; q++) { const a = prev + q, d = cur + q; b.idx.push(a, d, d + 1, a, d + 1, a + 1); }
      prev = i < n - 2 && !o.smooth && fn[i][0] * fn[i + 1][0] + fn[i][1] * fn[i + 1][1] <= 0.75 ? ring(i + 1, i + 1) : cur;
    }
    return this;
  }
  cyl(k, r0, r1, h, x, y, z, c, seg = 10, cap = true) { return this.lathe(k, cap ? [[r0, 0], [r1, h], [0, h]] : [[r0, 0], [r1, h]], x, y, z, c, seg); }
  ball(k, r, x, y, z, c, s = [1, 1, 1], seg = 8) {
    const rings = Math.max(3, seg >> 1), P = [];
    for (let j = 0; j <= rings; j++) { const t = (j / rings - 0.5) * Math.PI, row = []; for (let i = 0; i < seg; i++) { const a = (-i / seg) * 6.2832; row.push([x + Math.cos(a) * Math.cos(t) * r * s[0], y + Math.sin(t) * r * s[1], z + Math.sin(a) * Math.cos(t) * r * s[2]]); } P.push(row); }
    return this.grid(k, P, c, { close: true, n: (i, j, p) => [(p[0] - x) / (s[0] * s[0]), (p[1] - y) / (s[1] * s[1]), (p[2] - z) / (s[2] * s[2])] });
  }
  /** A tube along points; `r` a number, a list or a function of t. */
  tube(k, pts, r, c, seg = 6, o = {}) {
    const n = pts.length, rad = typeof r === 'function' ? r : Array.isArray(r) ? t => { const f = t * (r.length - 1), i = Math.min(r.length - 2, Math.floor(f)); return lerp(r[i], r[i + 1], f - i); } : () => r;
    const P = []; let side = null; const T = new THREE.Vector3();
    for (let j = 0; j < n; j++) {
      const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n - 1, j + 1)]; T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      if (!side) side = Math.abs(T.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(T).normalize() : new THREE.Vector3(1, 0, 0).cross(T).normalize();
      else side.addScaledVector(T, -side.dot(T)).normalize();
      const up = new THREE.Vector3().crossVectors(T, side), rr = rad(j / (n - 1)), row = [], sq = o.sq || 1;
      for (let i = 0; i < seg; i++) { const t = (i / seg) * 6.2832, ca = Math.cos(t) * rr, sa = Math.sin(t) * rr * sq; row.push([pts[j][0] + side.x * ca + up.x * sa, pts[j][1] + side.y * ca + up.y * sa, pts[j][2] + side.z * ca + up.z * sa]); }
      P.push(row);
    }
    if (o.cap) P.push(P[n - 1].map(() => pts[n - 1]));
    return this.grid(k, P, c, { close: true, ...o });
  }
  /** Straight rod between two points. */
  rod(k, a, b, r, c, seg = 5, r1 = r) { return this.tube(k, [a, b], [r, r1], c, seg); }
  /** Squared beam between two points. */
  beam(k, a, b, w, h, c, o) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); d.normalize();
    const up = Math.abs(d.y) > 0.98 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), X = new THREE.Vector3().crossVectors(up, d).normalize(), Y = new THREE.Vector3().crossVectors(d, X);
    const keep = this.m.clone(); M4.makeBasis(X, Y, d).setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); this.m.multiply(M4); this.nm.getNormalMatrix(this.m);
    this.box(k, w, h, L, 0, -h / 2, 0, c, o || { bev: 0 }); this.m.copy(keep); this.nm.getNormalMatrix(this.m); return this;
  }
  /** A solid prism: outline [[x, y], ...] anticlockwise, extruded from z0 to z1. */
  prism(k, poly, z0, z1, c, o = {}) {
    const pts = poly.map(p => new THREE.Vector2(p[0], p[1])); if (THREE.ShapeUtils.isClockWise(pts)) pts.reverse();
    const tris = THREE.ShapeUtils.triangulateShape(pts, []), b = this.buf(k), C = col(c), ao = o.ao ?? 1;
    for (const [z, s] of [[z1, 1], [z0, -1]]) {
      if (s < 0 && o.open) continue; const base = b.n;
      for (const p of pts) this.v(b, p.x, p.y, z, 0, 0, s, C, ao, p.x, -p.y);
      for (const t of tris) s > 0 ? b.idx.push(base + t[0], base + t[1], base + t[2]) : b.idx.push(base + t[0], base + t[2], base + t[1]);
    }
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; this.quad(k, [p.x, p.y, z1], [p.x, p.y, z0], [q.x, q.y, z0], [q.x, q.y, z1], o.side || c, ao); }
    return this;
  }
  /** Copies a built model in, turned and scaled by the frame. */
  model(name, c, filter) {
    const M = typeof name === 'string' ? model(name) : name, maps = new Map(), C = col(c), e = this.m.elements, sc = Math.hypot(e[0], e[1], e[2]);
    for (let i = 0; i < M.idx.length; i += 3) {
      const v0 = M.idx[i]; if (filter && !filter(v0, M)) continue;
      const mi = M.mat[v0]; let en = maps.get(mi);
      if (!en) { const src = lib.mats[mi]; maps.set(mi, (en = { b: this.buf(this.mats[src.name] || src), re: new Map(), t: src.userData.tile })); }
      for (let q = 0; q < 3; q++) {
        const j = M.idx[i + q]; let o = en.re.get(j);
        if (o === undefined) {
          const tc = c && (mi === 9 || mi === 12 || mi === 15 || c.all) ? C : WHITE;
          tmpc.setRGB(M.col[j * 4] * tc.r, M.col[j * 4 + 1] * tc.g, M.col[j * 4 + 2] * tc.b);
          const t = mi === 24 ? 1 : en.t;
          o = this.v(en.b, M.pos[j * 3], M.pos[j * 3 + 1], M.pos[j * 3 + 2], M.nor[j * 3], M.nor[j * 3 + 1], M.nor[j * 3 + 2], tmpc, M.col[j * 4 + 3], M.uv[j * 2] * t, M.uv[j * 2 + 1] * t,
            Math.min(1000, M.edge[j * 4] * sc), Math.min(1000, M.edge[j * 4 + 1] * sc), Math.min(1000, M.edge[j * 4 + 2] * sc), Math.min(1000, M.edge[j * 4 + 3] * sc), M.form[j * 4 + 2] * sc, M.form[j * 4 + 3]);
          en.b.form[o * 4] = M.form[j * 4] / sc; en.b.form[o * 4 + 1] = M.form[j * 4 + 1] / sc; en.re.set(j, o);
        }
        en.b.idx.push(o);
      }
    }
    return this;
  }
  /** Stamps a template made by `template`. */
  stamp(T, c, ao = 1) {
    const C = col(c), e = this.m.elements, n = this.nm.elements;
    for (const s of T) {
      const b = this.buf(s.mat), base = b.n, P = s.pos, N = s.nor, K = s.col, U = s.uv;
      for (let i = 0; i < s.n; i++) {
        const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
        b.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
        const a = n[0] * nx + n[3] * ny + n[6] * nz, bb = n[1] * nx + n[4] * ny + n[7] * nz, cc = n[2] * nx + n[5] * ny + n[8] * nz, l = Math.hypot(a, bb, cc) || 1;
        b.nor.push(a / l, bb / l, cc / l); b.col.push(K[i * 4] * C.r, K[i * 4 + 1] * C.g, K[i * 4 + 2] * C.b, K[i * 4 + 3] * ao * this.ao);
        b.uv.push(U[i * 2], U[i * 2 + 1]); b.edge.push(s.edge[i * 4], s.edge[i * 4 + 1], s.edge[i * 4 + 2], s.edge[i * 4 + 3]); b.form.push(s.form[i * 4], s.form[i * 4 + 1], s.form[i * 4 + 2], s.form[i * 4 + 3]);
      }
      for (let i = 0; i < s.idx.length; i++) b.idx.push(base + s.idx[i]); b.n += s.n;
    }
    return this;
  }
}
const tmpc = new THREE.Color();

const temps = new Map();
/** Builds a shape once for stamping many times. Materials named in `mats` stay as names. */
export function template(key, fn, o = {}) {
  let T = temps.get(key); if (T) return T;
  const B = new Batch(), g = new Geo(B, o), names = new Map();
  g.mat = k => { if (typeof k !== 'string') return k; if (lib.mats[k] && !o.raw?.includes(k)) return lib.mats[k]; let m = names.get(k); if (!m) names.set(k, (m = { name: k, userData: { raw: true, tile: 1 }, named: true })); return m; };
  fn(g);
  T = [...B.b].map(([m, b]) => ({ mat: m.named ? m.name : m, ...b })); temps.set(key, T); return T;
}

/** Smooth curve through points. */
export function curve(pts, n = 8) { return new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))).getPoints(n - 1).map(p => [p.x, p.y, p.z]); }
/** A sagging line between two points. */
export const sag = (a, b, d, n = 8) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1); return [lerp(a[0], b[0], t), lerp(a[1], b[1], t) - d * 4 * t * (1 - t), lerp(a[2], b[2], t)]; });

// ------------------------------------------------------------------ the frame of one outdoor build
export class Out {
  constructor(W, L, R, B, K) {
    Object.assign(this, { W, L, R, B, K }); this.q = W.q; this.hi = W.q.detail > 1; this.k = W.q.decor; this.kind = W.site.kind || '';
    this.mats = {}; this.g = new Geo(B, { fine: this.hi, mats: this.mats });
    this.far = new Geo(new Batch(), { fine: false, mats: this.mats }); this.far.B.still = true;
    this.low = new Geo(new Batch(), { fine: false, mats: this.mats }); this.low.B.still = true;
    this.taken = []; this.inst = new Map(); this.seed = (L.seed % 97) * 3.7; this.after = [];
  }
  n(v) { return Math.round(v * this.k); }
  h(x, z) { return this.W.h(x, z); }
  /** Metres outside the walkable area (negative inside). */
  out(x, z) { const L = this.L; return L.round ? (Math.hypot(x / L.hx, z / L.hz) - 1) * Math.min(L.hx, L.hz) : Math.max(Math.abs(x) - L.hx, Math.abs(z) - L.hz); }
  /** Claims a disc of ground; false when something already stands there. */
  claim(x, z, r) { for (const t of this.taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; this.taken.push([x, z, r]); return true; }
  free(x, z, r = 0) { for (const t of this.taken) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < (t[2] + r) ** 2) return false; return true; }
  /** Clear of the obstacles of the layout and of where the hero starts. */
  open(x, z, pad = 0.5) { const L = this.L; if (Math.hypot(x - L.start.x, z - L.start.z) < 2.5 + pad) return false; for (const s of L.solids) if ((s.x - x) ** 2 + (s.z - z) ** 2 < (s.r + pad) ** 2) return false; return true; }
  foot(x, z, hx, hz = hx, ry = 0, k = 0.55, round = false) { this.W.feet.push({ x, z, hx, hz, ry, k, round }); }
  lamp(x, y, z, c, I, d, always) { this.K.lamp(this.W, x, y, z, c, I, d, always); }
  fire(x, y, z, s = 1, o = {}) { this.W.fires.push({ x, y, z, s, ...(o.smoke ? { smoke: true } : {}) }); if (o.I !== 0) this.lamp(x, y + 1.2 + s * 0.6, z, o.c || '#ff7020', o.I || 24 * s, o.d || 14 + s * 8, true); }
  /** Takes over the drawing of some of the layout's obstacles and decoration. */
  take(...names) { this.W.swap = { ...(this.W.swap || {}) }; for (const n of names) this.W.swap[n] = 'none'; return this.L.solids.filter(s => names.includes(s.model)); }
  decor(...names) { return this.L.decor.slice(0, Math.floor(this.L.decor.length * Math.min(1, this.k))).filter(d => names.includes(d.model)); }
  /** Writer suited to the distance: near things cast shadows. */
  at(x, z, ry = 0, s = 1, dy = 0) { const g = Math.hypot(x, z) < 62 ? this.g : this.far; return g.at(x, this.h(x, z) + dy, z, ry, s); }
  decal(kind, x, z, s, o = {}) { const flat = this.W.flat || ['plains', 'city', 'market'].includes(this.L.env); this.W.decals.floor(kind, x, z, s, o.ry ?? this.R() * 6.28, { h: flat ? null : this.W.h, seg: flat ? 1 : 4, y: flat ? 0.014 : 0.035, ...o }); }
  /** Queues one copy of an instanced template. */
  put(key, T, x, y, z, ry = 0, s = 1, c, o = {}) {
    // small things of several materials cost fewer draws merged than instanced family by family
    if (o.merge ?? (T.length > 1 && !o.keep)) { const g = o.shadow ? this.g : this.low; g.at(x, y, z, ry, Array.isArray(s) ? s : [s, s * (o.sy || 1), s], o.tilt ? o.tilt[0] : 0, o.tilt ? o.tilt[1] : 0).stamp(T, c); g.at(0, 0, 0); return; }
    let e = this.inst.get(key); if (!e) this.inst.set(key, (e = { T, list: [], o })); e.list.push({ x, y, z, ry, s, c, sy: o.sy, tilt: o.tilt });
  }
  done() {
    for (const f of this.after) f();
    this.paint?.flush();
    const M = this.mats, wide = this.q.cascades?.length > 2 && !this.L.def.sky;
    // instances of one material that are cheap to copy are merged, saving a draw for each family
    const fold = (dst, src) => { const d = dst.get(src[0]), b = src[1], o = d.n; for (const k of ['pos', 'nor', 'col', 'uv', 'edge', 'form']) { const A = b[k], D = d[k]; for (let i = 0; i < A.length; i++) D.push(A[i]); } for (let i = 0; i < b.idx.length; i++) d.idx.push(b.idx[i] + o); d.n += b.n; };
    const live = [];
    let budget = this.hi ? 90000 : 40000;
    for (const [key, e] of this.inst) {
      const tris = e.T.reduce((t, q) => t + q.idx.length / 3, 0) * e.list.length, leafy = e.T.some(q => q.mat === 'turf' || q.mat === 'flora');
      if (!leafy && !e.o.inst && tris < (this.hi ? 30000 : 12000) && tris < budget) {
        budget -= tris; const g = e.o.shadow ? this.g : this.low;
        for (const o of e.list) g.at(o.x, o.y, o.z, o.ry, Array.isArray(o.s) ? o.s : [o.s, o.s * (o.sy || 1), o.s], o.tilt ? o.tilt[0] : 0, o.tilt ? o.tilt[1] : 0).stamp(e.T, o.c);
      } else live.push([key, e]);
    }
    // small batches ride along with the main one
    for (const B of [this.far.B, this.low.B]) for (const en of [...B.b]) if (!en[0].userData.flat && (en[1].idx.length < 3 * 6000 || (!this.hi && en[1].idx.length < 3 * 15000) || (wide && B === this.far.B && en[1].idx.length < 3 * 20000))) { fold(this.B, en); B.b.delete(en[0]); }
    // shapes that need a shadow pass of their own leave the shared batch
    const own = new Batch(); own.still = true;
    for (const [m, b] of this.B.b) if (m.userData.depth) { own.b.set(m, b); this.B.b.delete(m); }
    const mine = own.build(true); mine.traverse(o => { if (o.isMesh) o.customDepthMaterial = o.material.userData.depth; }); this.W.add(mine);
    // with cascades reaching across the land, the bulkier middle distance casts shadows too
    const far = this.far.B.build(wide); far.traverse(o => { if (o.isMesh) { o.receiveShadow = wide; if (wide) o.castShadow = o.material === M.crag || o.material === M.facade || o.material === M.crem || (o.material.side !== THREE.DoubleSide && o.material !== M.pane); } }); this.W.add(far);
    const low = this.low.B.build(false); low.traverse(o => { o.userData.noBake = true; }); this.W.add(low);
    for (const [key, e] of live) this.W.add(instances(key, e, M, wide));
    this.g.at(0, 0, 0);
  }
}

const igeo = new Map();
function instances(key, e, mats, wide) {
  const grp = new THREE.Group(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const coloured = e.list.some(o => o.c);
  e.T.forEach((src, i) => {
    const mat = typeof src.mat === 'string' ? mats[src.mat] || lib.mats[src.mat] : src.mat;
    let g = igeo.get(key + i);
    if (!g) {
      g = new THREE.BufferGeometry(); const A = (a, n) => new THREE.Float32BufferAttribute(a, n);
      g.setAttribute('position', A(src.pos, 3)); g.setAttribute('normal', A(src.nor, 3)); g.setAttribute('color', A(src.col, 4)); g.setAttribute('uv', A(src.uv, 2));
      if (mat.userData.o?.form) { g.setAttribute('aEdge', A(src.edge, 4)); g.setAttribute('aForm', A(src.form, 4)); }
      g.setIndex(src.idx); igeo.set(key + i, g);
    }
    const im = new THREE.InstancedMesh(g, mat, e.list.length);
    e.list.forEach((o, j) => {
      q.setFromEuler(eu.set(o.tilt ? o.tilt[0] : 0, o.ry, o.tilt ? o.tilt[1] : 0, 'YXZ'));
      if (Array.isArray(o.s)) s.set(...o.s); else s.set(o.s, o.s * (o.sy || 1), o.s);
      im.setMatrixAt(j, m4.compose(p.set(o.x, o.y, o.z), q, s)); if (coloured) im.setColorAt(j, col(o.c));
    });
    im.castShadow = !!e.o.shadow || (wide && key.startsWith('tree-') && mat.userData.leafy); if (mat.userData.depth) im.customDepthMaterial = mat.userData.depth; im.receiveShadow = wide || (e.o.receive ?? true); im.computeBoundingSphere(); im.userData.shared = true; grp.add(im);
  });
  return grp;
}

/** Runs `fn(scene)` before each frame this mesh is drawn, to follow the mood. */
export function follow(mesh, fn) { mesh.onBeforeRender = (r, scene, cam) => fn(scene, cam, r); return mesh; }
