// Modelled architecture for the outdoor sets. Builders work in the kit's current frame; fronts face +z.
import * as THREE from '../gfx/three.js';
import { skin, orn, meanOf, painted } from '../gfx/exteriors_assets.js';
import { ORN } from '../gfx/exteriors_orn.js';
import { ALBEDO } from '../gfx/albedo.js';
import { obb } from '../gfx/edges.js';
import { MEAN } from '../gfx/exteriors_index.js';
import { SURF } from '../gfx/mats.js';
import { rng, clamp, lerp, smooth } from '../util.js';
import { fbm, vn } from '../gfx/exteriors_land.js';

const PI = Math.PI, UP = new THREE.Vector3(0, 1, 0);
// Resolve a surface name; ours and the shared ones are used alike.
export const M = (k, n) => (n === 'painted' ? painted(k) : SURF[n] || !isNaN(+n) ? n : skin(k, n));

// Collects faces for one surface in local coordinates, with texture coordinates in metres.
export class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.k = 0; }
  v(x, y, z, nx, ny, nz, u, w, s = 1) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); if (typeof s === 'number') this.c.push(s, s, s); else this.c.push(s[0], s[1], s[2]); return this.k++; }
  // flat quad, counter-clockwise from the front
  q(a, b, c, d, s = 1, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) { const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; }
    const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const i = this.k, P = [a, b, c, d];
    for (let j = 0; j < 4; j++) {
      const p = P[j]; let t;
      if (uv) t = [uv[j * 2], uv[j * 2 + 1]];
      else if (Math.abs(ny) > 0.7) t = [p[0], p[2]];
      else { const h = Math.hypot(nx, nz) || 1; t = [(p[0] * nz - p[2] * nx) / h, -p[1]]; }
      this.v(p[0], p[1], p[2], nx, ny, nz, t[0], t[1], Array.isArray(s) && s.length === 4 ? s[j] : s);
    }
    this.i.push(i, i + 1, i + 2, i, i + 2, i + 3); return this;
  }
  t(a, b, c, s = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
    const i = this.k, h = Math.hypot(nx, nz) || 1;
    for (const p of [a, b, c]) this.v(p[0], p[1], p[2], nx, ny, nz, Math.abs(ny) > 0.7 ? p[0] : (p[0] * nz - p[2] * nx) / h, Math.abs(ny) > 0.7 ? p[2] : -p[1], s);
    this.i.push(i, i + 1, i + 2); return this;
  }
  // box by centre x,z and base y. skip letters as in the kit.
  box(x, y, z, w, h, d, s = 1, skip = 'b') {
    const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h;
    if (!skip.includes('f')) this.q([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1], s);
    if (!skip.includes('k')) this.q([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0], s);
    if (!skip.includes('r')) this.q([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1], s);
    if (!skip.includes('l')) this.q([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0], s);
    if (!skip.includes('t')) this.q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], s);
    if (!skip.includes('b')) this.q([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1], typeof s === 'number' ? s * 0.7 : s);
    return this;
  }
  // A grid surface f(u,v) -> [x,y,z]; normals from the grid. Faces toward du x dv.
  grid(nu, nv, f, { su = 1, sv = 1, shade, flip = false, uvf } = {}) {
    const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(f(i / nu, j / nv));
    const b = this.k, at = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const p = at(i, j), a = at(i - 1, j), c = at(i + 1, j), d = at(i, j - 1), e = at(i, j + 1);
      const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = e[0] - d[0], vy = e[1] - d[1], vz = e[2] - d[2], sg = flip ? -1 : 1;
      let nx = (uy * vz - uz * vy) * sg, ny = (uz * vx - ux * vz) * sg, nz = (ux * vy - uy * vx) * sg; const l = Math.hypot(nx, ny, nz) || 1;
      const t = uvf ? uvf(i / nu, j / nv, p) : [i / nu * su, -j / nv * sv];
      this.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, t[0], t[1], shade ? shade(i / nu, j / nv, p) : 1);
      if (i < nu && j < nv) { const q = b + j * (nu + 1) + i; if (flip) this.i.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); else this.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
    }
    return this;
  }
  // Revolve a profile [[r, y], ...] (bottom to top) about the y axis at x,z.
  lathe(x, y, z, prof, n = 16, { a0 = 0, a1 = PI * 2, s = 1, flat = false, sz = 1 } = {}) {
    let len = 0; const acc = [0]; for (let i = 1; i < prof.length; i++) acc.push(len += Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const R = Math.max(...prof.map(p => p[0]));
    const P = (i, j) => { const a = lerp(a0, a1, i / n); return [x + Math.sin(a) * prof[j][0], y + prof[j][1], z + Math.cos(a) * prof[j][0] * sz]; };
    if (flat) { for (let j = 0; j < prof.length - 1; j++) for (let i = 0; i < n; i++) { const w = R * (a1 - a0) / n; this.q(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), s, [i * w, -acc[j], (i + 1) * w, -acc[j], (i + 1) * w, -acc[j + 1], i * w, -acc[j + 1]]); } return this; }
    // split at sharp corners so that mouldings keep their edges
    let start = 0;
    const run = (j0, j1) => this.grid(n, j1 - j0, (u, v) => P(Math.round(u * n), j0 + Math.round(v * (j1 - j0))), { uvf: (u, v) => [u * R * (a1 - a0), -acc[j0 + Math.round(v * (j1 - j0))]], shade: () => s });
    for (let j = 1; j < prof.length; j++) {
      let cut = j === prof.length - 1;
      if (!cut) { const a = prof[j - 1], b = prof[j], c = prof[j + 1], d1 = Math.atan2(b[1] - a[1], b[0] - a[0]), d2 = Math.atan2(c[1] - b[1], c[0] - b[0]); cut = Math.abs(Math.atan2(Math.sin(d2 - d1), Math.cos(d2 - d1))) > 0.6; }
      if (cut) { run(start, j); start = j; }
    }
    return this;
  }
  // Extrude a 2D outline [[x,y],...] (counter-clockwise) from z0 to z1.
  prism(pts, z0, z1, s = 1, { front = true, back = true, sides = true } = {}) {
    const V = pts.map(p => new THREE.Vector2(p[0], p[1]));
    if (THREE.ShapeUtils.isClockWise(V)) { V.reverse(); pts = pts.slice().reverse(); }
    const T = THREE.ShapeUtils.triangulateShape(V, []);
    for (const [a, b, c] of T) {
      const A = pts[a], B = pts[b], C = pts[c], ccw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
      const [B2, C2] = ccw ? [B, C] : [C, B];
      if (front) this.t([A[0], A[1], z1], [B2[0], B2[1], z1], [C2[0], C2[1], z1], s);
      if (back) this.t([A[0], A[1], z0], [C2[0], C2[1], z0], [B2[0], B2[1], z0], s);
    }
    if (sides) for (let i = 0; i < pts.length; i++) { const A = pts[i], B = pts[(i + 1) % pts.length]; this.q([A[0], A[1], z1], [A[0], A[1], z0], [B[0], B[1], z0], [B[0], B[1], z1], typeof s === 'number' ? s * 0.85 : s); }
    return this;
  }
  // A wall face in the plane z, from x0..x1 and y0..y1, pierced by openings; reveals run back `depth`.
  // holes: [{x, y, w, h, arch: 0 flat | 1 round | 2 pointed}] with x centre and y sill.
  wall(x0, y0, x1, y1, z, holes, depth = 0.3, s = 1, seg = 8) {
    const outer = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(p => new THREE.Vector2(...p));
    const H = holes.map(o => outline(o, seg));
    const hv = H.map(h => h.map(p => new THREE.Vector2(p[0], p[1])).reverse());
    const all = outer.concat(...hv), T = THREE.ShapeUtils.triangulateShape(outer, hv);
    for (const [a, b, c] of T) {
      const A = all[a], B = all[b], C = all[c], ccw = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) > 0;
      const P = v => [v.x, v.y, z]; if (ccw) this.t(P(A), P(B), P(C), s); else this.t(P(A), P(C), P(B), s);
    }
    if (depth > 0) for (const h of H) for (let i = 0; i < h.length; i++) {
      const A = h[i], B = h[(i + 1) % h.length];
      this.q([A[0], A[1], z], [B[0], B[1], z], [B[0], B[1], z - depth], [A[0], A[1], z - depth], typeof s === 'number' ? s * 0.7 : s);
    }
    return this;
  }
  // Fill an opening's outline flat at z.
  fill(o, z, s = 1, seg = 8) { return this.prism(outline(o, seg), z, z, s, { back: false, sides: false }); }
  // A moulded band around an opening.
  surround(o, z, w, d, s = 1, seg = 8, sill = true) {
    const A = outline(o, seg), B = outline({ ...o, x: o.x, y: o.y - (sill ? w : 0), w: o.w + 2 * w, h: o.h + w * (sill ? 2 : 1) }, seg);
    for (let i = sill ? 0 : 1; i < A.length; i++) {
      const j = (i + 1) % A.length, a = A[i], b = A[j], c = B[j], e = B[i];
      this.q([a[0], a[1], z + d], [e[0], e[1], z + d], [c[0], c[1], z + d], [b[0], b[1], z + d], s);
      this.q([e[0], e[1], z + d], [e[0], e[1], z], [c[0], c[1], z], [c[0], c[1], z + d], s);
      this.q([a[0], a[1], z + d], [b[0], b[1], z + d], [b[0], b[1], z], [a[0], a[1], z], s * 0.8);
    }
    return this;
  }
  // Sweep a moulding profile [[out, up], ...] along a path of [x,z] points; `out` points to the right of travel... see below.
  sweep(path, prof, y = 0, s = 1, closed = false) {
    const n = path.length, N = [];
    for (let i = 0; i < n; i++) {
      const a = path[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], p = path[i];
      const d1 = norm2(p[0] - a[0], p[1] - a[1]) || norm2(b[0] - p[0], b[1] - p[1]), d2 = norm2(b[0] - p[0], b[1] - p[1]) || d1;
      // outward normal for a path running counter-clockwise seen from above (x right, z down => clockwise in x,z)
      const m = norm2(-(d1[1] + d2[1]), d1[0] + d2[0]), k = 1 / Math.max(0.5, m[0] * -d1[1] + m[1] * d1[0]);
      N.push([m[0] * k, m[1] * k]);
    }
    let len = 0;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n, A = path[i], B = path[j], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const P = (p, nn, q) => [p[0] + nn[0] * q[0], y + q[1], p[1] + nn[1] * q[0]];
      for (let q = 0; q < prof.length - 1; q++) this.q(P(A, N[i], prof[q]), P(B, N[j], prof[q]), P(B, N[j], prof[q + 1]), P(A, N[i], prof[q + 1]), s, [len, -prof[q][1] - prof[q][0], len + L, -prof[q][1] - prof[q][0], len + L, -prof[q + 1][1] - prof[q + 1][0], len, -prof[q + 1][1] - prof[q + 1][0]]);
      len += L;
    }
    return this;
  }
  // A moulding along a straight run in the plane z, facing +z.
  run(x0, x1, y, z, prof, s = 1) { this.sweep([[x0, z], [x1, z]], prof, y, s); const P = prof.map(p => [z + p[0], y + p[1]]); for (let i = 1; i < P.length - 1; i++) { this.tn([x1, P[0][1], P[0][0]], [x1, P[i][1], P[i][0]], [x1, P[i + 1][1], P[i + 1][0]], [1, 0, 0], s); this.tn([x0, P[0][1], P[0][0]], [x0, P[i][1], P[i][0]], [x0, P[i + 1][1], P[i + 1][0]], [-1, 0, 0], s); } return this; }
  // Moulding around a rectangle centred at x,z.
  ring(x, y, z, w, d, prof, s = 1) { return this.sweep([[x - w / 2, z + d / 2], [x + w / 2, z + d / 2], [x + w / 2, z - d / 2], [x - w / 2, z - d / 2]], prof, y, s, true); }
  // ---- further shapes
  // quad facing roughly along `n`, whatever the winding given
  qn(a, b, c, d, n, s = 1, uv) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    const f = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
    if (f >= 0) return this.q(a, b, c, d, s, uv);
    return this.q(d, c, b, a, Array.isArray(s) && s.length === 4 ? [s[3], s[2], s[1], s[0]] : s, uv && [uv[6], uv[7], uv[4], uv[5], uv[2], uv[3], uv[0], uv[1]]);
  }
  tn(a, b, c, n, s = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] >= 0 ? this.t(a, b, c, s) : this.t(a, c, b, s);
  }
  // A frustum between two rectangles: lower (w,d) at y and upper (w2,d2) at y+h, optionally shifted.
  taper(x, y, z, w, d, h, w2, d2, s = 1, { ox = 0, oz = 0, skip = 'b' } = {}) {
    const B = (i, j) => [x + i * w / 2, y, z + j * d / 2], T = (i, j) => [x + ox + i * w2 / 2, y + h, z + oz + j * d2 / 2];
    const sh = typeof s === 'number' ? s : s;
    if (!skip.includes('f')) this.qn(B(-1, 1), B(1, 1), T(1, 1), T(-1, 1), [0, 0, 1], sh);
    if (!skip.includes('k')) this.qn(B(1, -1), B(-1, -1), T(-1, -1), T(1, -1), [0, 0, -1], sh);
    if (!skip.includes('r')) this.qn(B(1, 1), B(1, -1), T(1, -1), T(1, 1), [1, 0, 0], sh);
    if (!skip.includes('l')) this.qn(B(-1, -1), B(-1, 1), T(-1, 1), T(-1, -1), [-1, 0, 0], sh);
    if (!skip.includes('t') && w2 > 0.001 && d2 > 0.001) this.q(T(-1, 1), T(1, 1), T(1, -1), T(-1, -1), sh);
    if (!skip.includes('b')) this.q(B(-1, -1), B(1, -1), B(1, 1), B(-1, 1), typeof s === 'number' ? s * 0.7 : s);
    return this;
  }
  // A box with chamfered upright and top edges.
  cbox(x, y, z, w, h, d, b = 0.03, s = 1) {
    b = Math.min(b, w / 3, h / 3, d / 3);
    const O = (e, yy) => { const X = w / 2 - e, Z = d / 2 - e, c = Math.max(b - e * 0.5, b * 0.3); return [[-X + c, Z], [X - c, Z], [X, Z - c], [X, -Z + c], [X - c, -Z], [-X + c, -Z], [-X, -Z + c], [-X, Z - c]].map(p => [x + p[0], yy, z + p[1]]); };
    const A = O(0, y), B = O(0, y + h - b), C = O(b, y + h);
    for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; this.q(A[i], A[j], B[j], B[i], s); this.q(B[i], B[j], C[j], C[i], s); }
    this.q(C[0], C[1], C[4], C[5], s); this.q(C[1], C[2], C[3], C[4], s); this.q(C[6], C[7], C[0], C[5], s);
    return this;
  }
  cyl(x, y, z, r, h, n = 12, s = 1, r2 = r) { return this.lathe(x, y, z, r2 > 0 ? [[r, 0], [r2, h], [0, h]] : [[r, 0], [0, h]], n, { s }); }
  ball(x, y, z, r, n = 10, s = 1, sy = 1) { const P = [], m = Math.max(3, n >> 1); for (let i = 0; i <= m; i++) { const a = -PI / 2 + i / m * PI; P.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r * sy]); } return this.lathe(x, y, z, P, n, { s }); }
  // A round member along a polyline.
  tube(pts, r, n = 6, s = 1, { r2 = r, cap = false } = {}) {
    const L = pts.length, b = this.k; let u = null, len = 0;
    for (let i = 0; i < L; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)], c = pts[Math.min(L - 1, i + 1)], t = n3(s3(c, a));
      if (i) len += Math.hypot(...s3(p, pts[i - 1]));
      if (!u) u = n3(x3(t, Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
      const w = n3(x3(t, u)); u = x3(w, t);
      const rr = typeof r === 'function' ? r(i / (L - 1)) : lerp(r, r2, i / (L - 1));
      for (let j = 0; j <= n; j++) { const an = j / n * PI * 2, co = Math.cos(an), si = Math.sin(an), N = [u[0] * co + w[0] * si, u[1] * co + w[1] * si, u[2] * co + w[2] * si]; this.v(p[0] + N[0] * rr, p[1] + N[1] * rr, p[2] + N[2] * rr, N[0], N[1], N[2], j / n * 6.28 * rr, -len, s); }
      if (i) for (let j = 0; j < n; j++) { const q = b + (i - 1) * (n + 1) + j; this.i.push(q, q + 1, q + n + 2, q, q + n + 2, q + n + 1); }
    }
    if (cap) for (let j = 1; j < n - 1; j++) { const e = b + (L - 1) * (n + 1); this.i.push(e, e + j, e + j + 1, b, b + j + 1, b + j); }
    return this;
  }
  rod(a, b, r, n = 6, s = 1, r2 = r) { return this.tube([a, b], r, n, s, { r2 }); }
  // A squared member along a polyline: w across, h up. `side` fixes the across direction.
  beam(pts, w, h, s = 1, { side, cap = true, w2 = w, h2 = h } = {}) {
    const L = pts.length; let prev = null, len = 0;
    for (let i = 0; i < L; i++) {
      const p = pts[i], t = n3(s3(pts[Math.min(L - 1, i + 1)], pts[Math.max(0, i - 1)]));
      const u = n3(side ? s3(side, t.map(v => v * (side[0] * t[0] + side[1] * t[1] + side[2] * t[2]))) : x3(t, Math.abs(t[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0])), v = x3(u, t);
      const W = lerp(w, w2, i / (L - 1)) / 2, H = lerp(h, h2, i / (L - 1)) / 2;
      const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [0, 1, 2].map(k => p[k] + u[k] * a * W + v[k] * b * H));
      if (prev) {
        const l2 = len + Math.hypot(...s3(p, pts[i - 1]));
        for (let j = 0; j < 4; j++) { const k = (j + 1) % 4, n = [v.map(q => -q), u, v, u.map(q => -q)][j], e = j % 2 ? H * 2 : W * 2; this.qn(prev[j], prev[k], C[k], C[j], n, s, [0, len, e, len, e, l2, 0, l2]); }
        len = l2;
      } else if (cap) this.qn(...C, t.map(q => -q), s);
      if (i === L - 1 && cap) this.qn(...C, t, s);
      prev = C;
    }
    return this;
  }
  bar(a, b, w, h = w, s = 1, o) { return this.beam([a, b], w, h, s, o); }
  // A flat picture from the ornament atlas, centred on x with its foot at y.
  pic(name, x, y, z, w, h, s = 1, flip = false) {
    const [u, v, du, dv] = ORN[name]; const u0 = flip ? u + du : u, u1 = flip ? u : u + du;
    return this.q([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], s, [u0, v + dv, u1, v + dv, u1, v, u0, v]);
  }
  // A picture fitted to any four corners (bottom left, bottom right, top right, top left).
  picq(name, a, b, c, d, s = 1) { const [u, v, du, dv] = ORN[name]; return this.q(a, b, c, d, s, [u, v + dv, u + du, v + dv, u + du, v, u, v]); }
  // A picture cut to the outline of an opening.
  picf(name, o, z, s = 1, seg = 8) {
    const [u, v, du, dv] = ORN[name], P = outline(o, seg), b = this.k;
    const put = (x, y) => this.v(x, y, z, 0, 0, 1, u + (x - o.x + o.w / 2) / o.w * du, v + (1 - (y - o.y) / o.h) * dv, s);
    put(o.x, o.y + o.h / 2); for (const p of P) put(p[0], p[1]);
    for (let i = 0; i < P.length; i++) this.i.push(b, b + 1 + i, b + 1 + (i + 1) % P.length);
    return this;
  }
  // A flat ring in the plane z, from angle a0 to a1.
  arc(x, y, z, r0, r1, d, a0 = 0, a1 = PI * 2, n = 16, s = 1) {
    const P = (r, a, zz) => [x + Math.cos(a) * r, y + Math.sin(a) * r, zz];
    for (let i = 0; i < n; i++) {
      const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n);
      this.q(P(r0, a, z + d), P(r1, a, z + d), P(r1, b, z + d), P(r0, b, z + d), s);
      if (d > 0) { this.q(P(r1, a, z + d), P(r1, a, z), P(r1, b, z), P(r1, b, z + d), s); if (r0 > 0) this.q(P(r0, a, z + d), P(r0, b, z + d), P(r0, b, z), P(r0, a, z), s); }
    }
    return this;
  }
  // A vertical prism over a plan of [x,z] points.
  slab(pts, y0, y1, s = 1, { top = true, bottom = false, k = 1, cx = 0, cz = 0 } = {}) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts.slice().reverse() : pts, U = P.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]);
    let len = 0;
    for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, a = P[i], b = P[j], c = U[j], d = U[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); this.q([a[0], y0, a[1]], [b[0], y0, b[1]], [c[0], y1, c[1]], [d[0], y1, d[1]], s, [len, -y0, len + l, -y0, len + l, -y1, len, -y1]); len += l; }
    if (top || bottom) for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), [])) {
      if (top) this.tn([U[a][0], y1, U[a][1]], [U[b][0], y1, U[b][1]], [U[c][0], y1, U[c][1]], [0, 1, 0], s);
      if (bottom) this.tn([P[a][0], y0, P[a][1]], [P[b][0], y0, P[b][1]], [P[c][0], y0, P[c][1]], [0, -1, 0], s);
    }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i);
    return g;
  }
}
const s3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const n3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const norm2 = (x, z) => { const l = Math.hypot(x, z); return l < 1e-6 ? null : [x / l, z / l]; };

// Outline of an opening, counter-clockwise from bottom left.
export function outline({ x, y, w, h, arch = 0 }, seg = 8) {
  const r = w / 2, P = [[x - r, y], [x + r, y]];
  if (arch === 4) { P.length = 0; for (let i = 0; i < seg; i++) { const a = i / seg * PI * 2 - PI / 2; P.push([x + Math.cos(a) * r, y + h / 2 + Math.sin(a) * h / 2]); } }
  else if (arch === 1) { const sy = y + h - r; for (let i = 0; i <= seg; i++) { const a = i / seg * PI; P.push([x + Math.cos(a) * r, sy + Math.sin(a) * r]); } }
  else if (arch === 2) { const rise = Math.min(h * 0.6, w * 0.8), sy = y + h - rise, n = seg >> 1; for (let i = 0; i <= n; i++) { const t = i / n; P.push([x + r * (1 - t * t * 0.6 - t * 0.4), sy + rise * Math.sin(t * PI / 2)]); } for (let i = n - 1; i >= 0; i--) { const t = i / n; P.push([x - r * (1 - t * t * 0.6 - t * 0.4), sy + rise * Math.sin(t * PI / 2)]); } }
  else if (arch === 3) { const rise = w * 0.18, sy = y + h - rise; for (let i = 0; i <= seg; i++) { const t = 1 - 2 * i / seg; P.push([x + r * t, sy + rise * (1 - t * t)]); } }
  else P.push([x + r, y + h], [x - r, y + h]);
  return P;
}

// Gathers geometry per surface while a building is modelled, then hands it to the kit.
const tints = new Map();
// The tint that brings a surface's mean colour to `hex`.
export function tint(mat, hex) {
  const key = mat + hex; if (tints.has(key)) return tints.get(key);
  const c = new THREE.Color(hex), m = ALBEDO[mat === 'painted' ? 'steel' : mat] || (MEAN[mat] || mat === 'glaze' || mat === 'citybrick' ? meanOf(mat) : null);
  const t = m ? [c.r / m[0], c.g / m[1], c.b / m[2]] : [c.r, c.g, c.b]; tints.set(key, t); return t;
}
export class Model {
  constructor(k) { this.k = k; this.parts = new Map(); this.lo = !!k.lo; this.stack = [new THREE.Matrix4()]; this.feet = []; }
  g(mat, c = 0xffffff) { const key = mat + '|' + c; let p = this.parts.get(key); if (!p) this.parts.set(key, p = { mat, c, g: new Geo() }); return this.wrap(p.g); }
  // Like g, but `hex` is the colour the surface ends up, and all colours of one surface share a part.
  c(mat, hex) { const g = this.g(mat, 0xffffff); g.tint = tint(mat, hex); return g; }
  // Ornament from the atlas.
  o(glow = 0) { return this.g(orn(this.k, glow)); }
  wrap(g) { return new Sub(g, this); }
  // Work in a moved and turned frame.
  at(x, y, z, ry, f, s = 1) { const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z); if (s !== 1) m.scale(typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)); return this.with(m, f); }
  with(m, f) { const M = this.stack[this.stack.length - 1].clone().multiply(m); M.nm = new THREE.Matrix3().getNormalMatrix(M).elements; this.stack.push(M); f(this); this.stack.pop(); return this; }
  // Visit the four faces of a w by d block, each in a frame where the face lies in z = 0 and looks along +z.
  faces(w, d, f, which = 'frkl', x = 0, y = 0, z = 0) {
    const F = { f: [0, d / 2, 0, w], r: [w / 2, 0, PI / 2, d], k: [0, -d / 2, PI, w], l: [-w / 2, 0, -PI / 2, d] };
    for (const s of which) { const [a, b, r, L] = F[s]; this.at(x + a, y, z + b, r, () => f(L, s)); }
    return this;
  }
  // Where a point of the current frame ends up in the kit.
  world(x, y, z) { const [ox, oy, oz, ry] = this.origin || [0, 0, 0, 0], v = new THREE.Vector3(x, y, z).applyMatrix4(this.stack[this.stack.length - 1]); return v.applyAxisAngle(UP, ry).add(new THREE.Vector3(ox, oy, oz)); }
  // Tell the lighting and dressing that something solid stands here.
  foot(x, y, z, w, h, d) { this.feet.push([this.stack[this.stack.length - 1], x, y + h / 2, z, w / 2, h / 2, d / 2]); return this; }
  done(x = 0, y = 0, z = 0, ry = 0) {
    for (const { mat, c, g } of this.parts.values()) if (g.k) this.k.geo(typeof mat === 'number' ? mat : mat.startsWith('x:') ? mat : M(this.k, mat), c, g.geo(), x, y, z, mat.startsWith?.('x:orn') ? { ry, keepUv: true } : { ry });
    if (this.feet.length) { this.k.push(x, y, z, ry); for (const [m, ...a] of this.feet) this.k.slabs.push(obb(this.k.M.clone().multiply(m).elements, ...a, { mat: 'concrete' })); this.k.pop(); }
    this.parts.clear(); this.feet = [];
  }
}
// Redirects a Geo's output through a transform.
class Sub extends Geo {
  constructor(g, m) { super(); this.G = g; this.M = m; this.tint = null; }
  get k() { return this.G ? this.G.k : 0; } set k(v) {}
  get i() { return this.G ? this.G.i : []; } set i(v) {}
  v(x, y, z, nx, ny, nz, u, w, s = 1) {
    const t = this.tint, G = this.G;
    if (t) { if (typeof s === 'number') G.c.push(t[0] * s, t[1] * s, t[2] * s); else G.c.push(t[0] * s[0], t[1] * s[1], t[2] * s[2]); }
    else if (typeof s === 'number') G.c.push(s, s, s); else G.c.push(s[0], s[1], s[2]);
    const st = this.M.stack;
    if (st.length > 1) { const F = st[st.length - 1], e = F.elements, n = F.nm; G.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); G.n.push(n[0] * nx + n[3] * ny + n[6] * nz, n[1] * nx + n[4] * ny + n[7] * nz, n[2] * nx + n[5] * ny + n[8] * nz); }
    else { G.p.push(x, y, z); G.n.push(nx, ny, nz); }
    const N = G.n, j = N.length - 3; if (!(Math.abs(N[j]) + Math.abs(N[j + 1]) + Math.abs(N[j + 2]) > 1e-6)) { N[j] = 0; N[j + 1] = 1; N[j + 2] = 0; }
    G.u.push(u, w); return G.k++;
  }
}
export const model = (k, x, y, z, ry, f) => { if (k.dry) return; const m = new Model(k); m.origin = [x, y, z, ry]; f(m); m.done(x, y, z, ry); };

// ---------------------------------------------------------------- the loess country
// Lattice window of a northern farmhouse, filling a rectangle in the plane z.
export function lattice(g, x, y, z, w, h, n = 6, m = 5, t = 0.035) {
  for (let i = 0; i <= n; i++) g.box(x - w / 2 + i * w / n, y, z, i % n ? t : t * 2, h, t * 1.5, 1, 'tbk');
  for (let j = 0; j <= m; j++) g.box(x, y + j * h / m - t / 2, z, w, j % m ? t : t * 2, t * 1.5, 1, 'k');
}

// Yaodong: vaulted rooms dug into a cut face of loess. The face runs along x, centred on the origin.
export function yaodong(k, x, y, z, ry, { n = 4, bay = 5.2, lit = 0, seed = 3 } = {}) {
  model(k, x, y, z, ry, m => {
    const R = rng(seed), W = n * bay, lo = m.lo, seg = lo ? 6 : 12;
    const face = m.c('adobe', 0xb8a07c), wood = m.g('satin', 0x5a3a26), paper = m.g('matte', 0xcfc4a8), dark = m.g('matte', 0x1c1612), stone = m.g('greybrick', 0xc8b8a0);
    const holes = []; for (let i = 0; i < n; i++) holes.push({ x: (i - (n - 1) / 2) * bay, y: 0.02, w: 3.3, h: 3.9, arch: 1 });
    face.wall(-W / 2 - 0.8, -0.5, W / 2 + 0.8, 5.2, 0, holes, 1.2, 1, seg);
    // the bluff itself: a fluted face of loess that wraps the cut and runs back into the hill
    const half = W / 2 + 0.8, span = half + 22, cl = m.c('earthwall', 0xb89a70);
    const flute = (x, y) => (fbm(x * 0.3 + seed, y * 0.04, 3) - 0.5) * 3.0 - Math.abs(vn(x * 0.9 + y * 0.03, 7.5) - 0.5) * 1.6 + (fbm(x * 1.5, y * 0.15 + 3, 2) - 0.5) * 0.6;
    const crest = x => 11 + (fbm(x * 0.09 + 4, 1.7, 3) - 0.5) * 4 + (fbm(x * 0.5, 3.1, 2) - 0.5) * 1.5 - smooth(half + 3, span, Math.abs(x)) * 11.5;
    const faceZ = (x, y) => {
      const out = Math.abs(x) - half, wing = smooth(-0.2, 2.5, out);
      // over the caves the face stands back from the parapet; beside them it bulges forward
      const back = -2.2 - Math.max(0, y - 5) * 0.28, side = 0.6 + smooth(0, 6, out) * 0.8 - smooth(3, 22, out) * 16 - Math.max(0, y) * 0.12 + Math.max(0, 1.5 - y) * 0.5;
      return lerp(back, side, wing) + flute(x, y) * (0.4 + 0.6 * Math.max(wing, smooth(5, 8, y)));
    };
    const P = (u, v) => {
      const x = (u - 0.5) * span * 2, top = Math.max(1, crest(x)), t = Math.min(1, v / 0.75), r = Math.max(0, (v - 0.75) / 0.25);
      const y = lerp(-0.6, top, t) + Math.sin(r * PI / 2) * 1.6 * smooth(1, 6, top) - r * 3 * smooth(6, 1, top);
      return [x, y, faceZ(x, Math.min(y, top)) - (1 - Math.cos(r * PI / 2)) * 2.5 - r * 14 + (r ? (fbm(x * 0.3, r * 6) - 0.5) : 0)];
    };
    cl.grid(lo ? 56 : 170, lo ? 12 : 28, P, { uvf: (u, v, p) => [p[0] * 0.6, (-p[1] + p[2] * 0.6) * 0.45], shade: (u, v, p) => { const f = flute(p[0], p[1]) + 0.4, band = 0.95 + 0.08 * Math.sin(p[1] * 1.3 + fbm(p[0] * 0.2, 0) * 4); return clamp((0.95 + f * 0.18) * band * (0.8 + 0.2 * smooth(0, 3, p[1])), 0.55, 1.2); } });
    // cheeks closing the gap between the cut face and the bluff
    for (const s of [-1, 1]) cl.qn([s * half, -0.5, 0], [s * half, -0.5, -4], [s * half, 5.2, -4], [s * half, 5.2, 0], [-s, 0, 0], 0.8);
    cl.q([-half, 5.2, 0], [half, 5.2, 0], [half, 5.2, -4], [-half, 5.2, -4], 0.9);
    // parapet and drip course
    stone.box(0, 5.0, 0.05, W + 1.8, 0.18, 0.5, 1, ''); stone.box(0, 5.18, -0.2, W + 1.6, 0.5, 0.3);
    if (!lo) for (let i = 0; i < W / 0.6; i++) stone.box(-W / 2 + i * 0.6 + 0.3, 5.68, -0.2, 0.3, 0.14, 0.3);
    holes.forEach((o, i) => {
      stone.surround(o, 0, 0.28, 0.08, 1, seg, false);
      const zf = -0.7, on = R() < lit, pane = on ? m.g(1.1, 0xffb060) : paper;
      pane.fill({ ...o, y: 0.9, h: 3.0 }, zf - 0.03, 1, seg);
      stone.box(o.x, 0, zf, 3.3, 0.9, 0.25, 0.9, 'bk');
      // door to one side
      const dx = o.x + (i % 2 ? 0.85 : -0.85);
      dark.box(dx, 0, zf + 0.13, 1.0, 2.1, 0.02, 1, 'bk');
      if (R() < 0.6) m.g('fabric', R.pick([0x3a4a6a, 0x6a3a30, 0x8a8070])).box(dx, 0.5, zf + 0.17, 0.95, 1.6, 0.04, 1, 'k'); else wood.box(dx - 0.25, 0, zf + 0.15, 0.48, 2.05, 0.05);
      wood.box(dx, 2.1, zf + 0.1, 1.2, 0.1, 0.2, 1, ''); for (const s of [-1, 1]) wood.box(dx + s * 0.55, 0, zf + 0.1, 0.1, 2.1, 0.2);
      const wx = o.x - (i % 2 ? 0.6 : -0.6);
      lattice(wood, wx, 0.95, zf, 1.9, 1.3, lo ? 3 : 8, lo ? 2 : 5);
      wood.box(o.x, 2.25, zf, 3.3, 0.1, 0.1, 1, '');
      // fan of glazing bars in the arch
      for (let j = 1; j < (lo ? 4 : 8); j++) { const a = j / (lo ? 4 : 8) * PI, c = Math.cos(a), s = Math.sin(a); wood.q([o.x + c * 0.5 - s * 0.02, 2.3 + s * 0.5 + c * 0.02, zf], [o.x + c * 0.5 + s * 0.02, 2.3 + s * 0.5 - c * 0.02, zf], [o.x + c * 1.62 + s * 0.02, 2.25 + s * 1.62 - c * 0.02, zf], [o.x + c * 1.62 - s * 0.02, 2.25 + s * 1.62 + c * 0.02, zf]); }
      if (!lo) for (let j = -6; j <= 6; j++) { const hh = Math.sqrt(Math.max(0, 1.6 ** 2 - (j * 0.25) ** 2)); wood.box(o.x + j * 0.25, 2.3, zf - 0.01, 0.03, hh, 0.03, 1, 'tbk'); }
      // strings of maize and chillies by the door, a chimney above
      if (!lo && R() < 0.7) for (let j = 0; j < 4; j++) m.g('satin', j % 2 ? 0xc89020 : 0x9a1a10).lathe(o.x + 2.1 + (j % 2) * 0.22 - 0.1 + (j > 1 ? -4.3 : 0), 1.5, 0.12, [[0.01, 0], [0.08, 0.15], [0.09, 0.8], [0.02, 1.0]], 6);
      if (i % 2 === 0) { stone.box(o.x + 1.5, 5, -1.0, 0.6, 2.0, 0.6); stone.box(o.x + 1.5, 7.0, -1.0, 0.75, 0.12, 0.75, 1, ''); }
    });
  });
}

// A rammed-earth farmhouse with a single-slope or gabled roof of grey tile or thatch.
export function farmhouse(k, x, y, z, ry, { w = 7, d = 4.5, h = 2.8, wall = 'adobe', wc = 0xffffff, roof = 'rooftile', rc = 0x8a8a88, lit = 0, seed = 1, rh = 1.6, chimney = true } = {}) {
  model(k, x, y, z, ry, m => {
    const R = rng(seed), lo = m.lo, W = m.g(wall, wc), wood = m.g('satin', 0x4e3626), base = m.g('ashlar', 0xa09888), rf = m.g(roof, rc);
    const door = { x: R.range(-0.3, 0.3) + w * 0.08, y: 0.02, w: 1.1, h: 2.05 }, wins = [{ x: -w * 0.27, y: 1.0, w: 1.5, h: 1.15 }];
    if (w > 6) wins.push({ x: w * 0.32, y: 1.0, w: 1.2, h: 1.15 });
    base.box(0, -1.2, 0, w + 0.16, 1.65, d + 0.16);
    W.wall(-w / 2, 0, w / 2, h, d / 2, [door, ...wins], 0.25);
    W.q([w / 2, 0, -d / 2], [-w / 2, 0, -d / 2], [-w / 2, h, -d / 2], [w / 2, h, -d / 2]);
    for (const s of [-1, 1]) { const X = s * w / 2; W.q([X, 0, s * d / 2], [X, 0, -s * d / 2], [X, h, -s * d / 2], [X, h, s * d / 2]); W.t([X, h, s * d / 2], [X, h, -s * d / 2], [X, h + rh, 0]); }
    wood.fill(door, d / 2 - 0.2); wood.box(door.x, 0, d / 2 - 0.17, 0.04, 2.05, 0.04); wood.box(door.x, 2.05, d / 2 + 0.02, 1.5, 0.14, 0.12, 1, '');
    if (R() < 0.6) for (const s of [-1, 1]) m.g('matte', 0x9a2a20).box(door.x + s * 0.72, 0.7, d / 2 + 0.01, 0.18, 1.2, 0.01, 1, 'k'); // faded couplets
    base.box(door.x, -0.3, d / 2 + 0.4, 1.8, 0.42, 0.7);
    for (const o of wins) { const on = R() < lit; if (on) m.g(1.2, 0xffb060).fill(o, d / 2 - 0.2); else if (wall === 'brick') m.o().picf('win1', o, d / 2 - 0.2); else m.g('matte', 0x8a8272).fill(o, d / 2 - 0.2); lattice(wood, o.x, o.y, d / 2 - 0.15, o.w, o.h, lo || wall === 'brick' ? 3 : 6, lo || wall === 'brick' ? 2 : 4); wood.box(o.x, o.y + o.h, d / 2 + 0.02, o.w + 0.3, 0.12, 0.1, 1, ''); base.box(o.x, o.y - 0.08, d / 2 + 0.03, o.w + 0.2, 0.08, 0.14, 1, ''); }
    // roof with thickness, a slight sag and rafter ends
    const o = 0.45, th = roof === 'thatch' ? 0.3 : 0.12, sag = R.range(0.03, 0.1);
    for (const s of [-1, 1]) {
      const P = (u, v, off = 0) => { const X = (u - 0.5) * (w + 2 * o) * s; return [X, h + rh * v - o * rh / (d / 2) * (1 - v) - Math.sin(u * PI) * sag + off + Math.sin(v * PI) * -0.08, s * (d / 2 + o) * (1 - v)]; };
      m.g(roof, rc).grid(lo ? 2 : 8, lo ? 1 : 4, (u, v) => P(u, v, th), { su: w + 1, sv: d / 2 + 1 });
      rf.grid(lo ? 2 : 8, 1, (u, v) => P(u, 0, v * th), { su: w, sv: th, shade: () => 0.7 });
      wood.grid(2, 1, (u, v) => P(u, v, 0), { flip: true, shade: () => 0.6 });
      for (const e of [0, 1]) rf.grid(4, 1, (u, v) => P(e, u, v * th), { flip: e === 0, su: 3, sv: th });
      if (!lo && roof !== 'thatch') for (let i = 0; i < w / 0.45; i++) wood.box(-w / 2 + 0.2 + i * 0.45, h - 0.12, s * (d / 2 + 0.18), 0.08, 0.08, 0.45, 0.8, '');
    }
    rf.box(0, h + rh + th - 0.12, 0, w + 2 * o + 0.05, 0.24, 0.36, 0.9, '');
    if (roof !== 'thatch') for (const s of [-1, 1]) rf.prism([[s * (w / 2 + o), 0], [s * (w / 2 + o + 0.1), 0.4], [s * (w / 2 + o - 0.5), 0]].map(p => [p[0], p[1] + h + rh + th + 0.08]), -0.12, 0.12);
    if (chimney) { W.box(-w * 0.3, h, -d * 0.2, 0.55, rh + 0.7, 0.55); base.box(-w * 0.3, h + rh + 0.7, -d * 0.2, 0.7, 0.1, 0.7, 1, ''); }
  });
}
