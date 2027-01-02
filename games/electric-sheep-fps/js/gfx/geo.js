// Static geometry builder. Collects triangles per material, bakes lamp light
// into vertices and emits one mesh per material.
import * as THREE from './three.js';
import { MATS, getMat } from './materials.js';

const _c = new THREE.Color();
export const col = c => { if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; };

const FAR = [1e3, 1e3, 1e3, 1e3], WORN = [-1, -1, -1, -1], _e = [0, 0, 0, 0];
const outward = (a, b, c, n) => { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] > 0; };

class Buf {
  constructor(key, gain) { this.key = key; this.gain = gain; this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; this.i = []; this.nv = 0; this.e = MATS[key]?.pom || key === 'plain' ? [] : null; }
}

export class Geo {
  constructor(detail = 2) {
    this.bufs = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.N3 = new THREE.Matrix3();
    this.cur = null; this.color = [1, 1, 1]; this.mat = [0, 0.6, 0, 0]; this.size = 1; this.detail = detail;
    this.seg = detail === 0 ? 6 : detail === 1 ? 3 : 1.6; this.custom = {};
    this.set('concrete', '#808080');
  }
  buf(key, gain = 1) { let b = this.bufs.get(key); if (!b) this.bufs.set(key, b = new Buf(key, gain)); return b; }
  // set(material, colour, {e: emission, r: roughness, m: metal, w: extra})
  set(key, color = '#ffffff', o = {}) {
    const d = MATS[key];
    this.cur = this.buf(key, d?.n ? 2 : 1); this.size = o.size || d?.size || 1;
    this.color = col(color); this.mat = [o.e || 0, o.r ?? 0.6, o.m || 0, o.w || 0];
    this.swap = !!o.swap; return this;
  }
  glow(color, e = 3, flick = 0) { return this.set('glow', color, { e, r: flick }); }
  plain(color, r = 0.6, m = 0, e = 0) { return this.set('plain', color, { r, m, e }); }
  chrome(color = '#d0d4d8', r = 0.15) { return this.plain(color, r, 1); }

  push(x = 0, y = 0, z = 0, ry = 0, s = 1, rx = 0, rz = 0) {
    this.stack.push(this.M.clone());
    const sc = Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s);
    this.M.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), sc));
    this.N3.getNormalMatrix(this.M); return this;
  }
  pop() { this.M = this.stack.pop(); this.N3.getNormalMatrix(this.M); return this; }

  v(x, y, z, nx, ny, nz, u, w, shade = 1) {
    const b = this.cur, e = this.M.elements, n = this.N3.elements;
    b.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    let X = n[0] * nx + n[3] * ny + n[6] * nz, Y = n[1] * nx + n[4] * ny + n[7] * nz, Z = n[2] * nx + n[5] * ny + n[8] * nz;
    const l = Math.hypot(X, Y, Z); if (l > 1e-9) b.n.push(X / l, Y / l, Z / l); else b.n.push(0, 1, 0);
    b.uv.push(u, w);
    const g = b.gain * shade; b.c.push(this.color[0] * g, this.color[1] * g, this.color[2] * g);
    if (b.e) { const q = this.edge || FAR; b.e.push(q[0], q[1], q[2], q[3]); if (b.key === 'plain') b.m.push(this.mat[0], this.mat[1], this.mat[2], this.mat[3]); else b.m.push(this.mat[0], this.mat[1], this.cap || 0, this.curv || 0); }
    else b.m.push(this.mat[0], this.mat[1], this.mat[2], this.mat[3]);
    return b.nv++;
  }
  tri(a, b, c) { this.cur.i.push(a, b, c); }

  // Quad from origin o along edges a and b (a x b = normal). uv in metres unless given.
  quad(o, a, b, { uv = null, seg = this.seg, ao = 0, shade = null, uo = 0, vo = 0, rim = 0, cap = 0 } = {}) {
    const la = Math.hypot(...a), lb = Math.hypot(...b); if (la < 1e-6 || lb < 1e-6) return this;
    let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0]; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const na = uv ? 1 : Math.min(48, Math.max(1, Math.ceil(la / seg))), nb = uv ? 1 : Math.min(48, Math.max(1, Math.ceil(lb / seg)));
    const base = this.cur.nv, s = 1 / this.size;
    // world-anchored uvs keep neighbouring faces continuous
    const e = this.M.elements, wx = e[0] * o[0] + e[4] * o[1] + e[8] * o[2] + e[12], wy = e[1] * o[0] + e[5] * o[1] + e[9] * o[2] + e[13], wz = e[2] * o[0] + e[6] * o[1] + e[10] * o[2] + e[14];
    const du = (wx * a[0] + wy * a[1] + wz * a[2]) / la + uo, dv = (wx * b[0] + wy * b[1] + wz * b[2]) / lb + vo;
    for (let j = 0; j <= nb; j++) for (let i = 0; i <= na; i++) {
      const s1 = i / na, t1 = j / nb;
      let u, w;
      if (uv) { u = uv[0] + (uv[2] - uv[0]) * s1; w = uv[3] + (uv[1] - uv[3]) * t1; }
      else { u = (du + s1 * la) * s; w = -(dv + t1 * lb) * s; if (this.swap) [u, w] = [w, u]; }
      let sh = 1;
      if (ao) sh = 1 - ao * Math.max(0, 1 - t1 * lb / 1.2);
      if (shade) sh *= shade(s1, t1);
      if (rim) { // distances to the open edges, for silhouette clipping: [u-, u+, v-, v+]
        const a0 = rim & 1 ? s1 * la * s : 1e3, a1 = rim & 2 ? (1 - s1) * la * s : 1e3, b0 = rim & 4 ? t1 * lb * s : 1e3, b1 = rim & 8 ? (1 - t1) * lb * s : 1e3;
        if (this.swap) { _e[0] = b1; _e[1] = b0; _e[2] = a0; _e[3] = a1; } else { _e[0] = a0; _e[1] = a1; _e[2] = b1; _e[3] = b0; }
        this.edge = _e; this.cap = cap;
      }
      this.v(o[0] + a[0] * s1 + b[0] * t1, o[1] + a[1] * s1 + b[1] * t1, o[2] + a[2] * s1 + b[2] * t1, nx, ny, nz, u, w, sh);
    }
    this.edge = null; this.cap = 0;
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const k = base + j * (na + 1) + i; this.tri(k, k + 1, k + na + 2); this.tri(k, k + na + 2, k + na + 1); }
    return this;
  }
  // Axis-aligned box. skip: string of faces to omit (x X y Y z Z)
  box(x0, y0, z0, x1, y1, z1, skip = '', o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    const q = (Math.max(w, h, d) < this.seg * 1.5 && !o.ao) ? { ...o, seg: 1e9 } : o, f = { ...q, ao: 0 };
    // Edges shared with another drawn face are open corners: they are chamfered, wear, and the relief may cut into them.
    const has = c => !skip.includes(c), thin = Math.min(w, h, d), open = this.cur.e && thin > 0.025 && !o.flat && Math.max(w, h, d) < 60;
    const b = open && this.detail && o.bevel !== 0 ? Math.min(o.bevel || 0.018, thin * 0.15) : 0;
    const R = (base, depth, A, B, C, D) => (open ? { ...base, cap: Math.min(depth, thin) * 0.3, rim: (has(A) ? 1 : 0) | (has(B) ? 2 : 0) | (has(C) ? 4 : 0) | (has(D) ? 8 : 0) } : base);
    const i = c => (has(c) ? b : 0), ix = i('x'), iX = i('X'), iy = i('y'), iY = i('Y'), iz = i('z'), iZ = i('Z');
    const W = w - ix - iX, H = h - iy - iY, Dp = d - iz - iZ, X0 = x0 + ix, X1 = x1 - iX, Y0 = y0 + iy, Y1 = y1 - iY, Z0 = z0 + iz, Z1 = z1 - iZ;
    if (has('Z')) this.quad([X0, Y0, z1], [W, 0, 0], [0, H, 0], R(q, d, 'x', 'X', 'y', 'Y'));
    if (has('z')) this.quad([X1, Y0, z0], [-W, 0, 0], [0, H, 0], R(q, d, 'X', 'x', 'y', 'Y'));
    if (has('X')) this.quad([x1, Y0, Z1], [0, 0, -Dp], [0, H, 0], R(q, w, 'Z', 'z', 'y', 'Y'));
    if (has('x')) this.quad([x0, Y0, Z0], [0, 0, Dp], [0, H, 0], R(q, w, 'z', 'Z', 'y', 'Y'));
    if (has('Y')) this.quad([X0, y1, Z1], [W, 0, 0], [0, 0, -Dp], R(f, h, 'x', 'X', 'Z', 'z'));
    if (has('y')) this.quad([X0, y0, Z0], [W, 0, 0], [0, 0, Dp], R(f, h, 'x', 'X', 'z', 'Z'));
    if (b > 0) {
      this.edge = WORN; this.cap = 1e-4; const s = 1 / this.size;
      const V = (p, n) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], (p[0] + p[2]) * s, -(p[1] + p[2] * 0.5) * s);
      const strip = (a0, a1, na, b0, b1, nb) => { const k = V(a0, na); V(a1, na); V(b1, nb); V(b0, nb); this.face(k, a0, a1, b1, na); };
      const SX = [['x', x0, X0, -1], ['X', x1, X1, 1]], SY = [['y', y0, Y0, -1], ['Y', y1, Y1, 1]], SZ = [['z', z0, Z0, -1], ['Z', z1, Z1, 1]];
      for (const [cx, ex, fx, sx] of SX) for (const [cz, ez, fz, sz] of SZ) if (has(cx) && has(cz)) strip([ex, Y0, fz], [ex, Y1, fz], [sx, 0, 0], [fx, Y0, ez], [fx, Y1, ez], [0, 0, sz]);
      for (const [cy, ey, fy, sy] of SY) {
        if (!has(cy)) continue;
        for (const [cx, ex, fx, sx] of SX) if (has(cx)) strip([ex, fy, Z0], [ex, fy, Z1], [sx, 0, 0], [fx, ey, Z0], [fx, ey, Z1], [0, sy, 0]);
        for (const [cz, ez, fz, sz] of SZ) if (has(cz)) strip([X0, fy, ez], [X1, fy, ez], [0, 0, sz], [X0, ey, fz], [X1, ey, fz], [0, sy, 0]);
        for (const [cx, ex, fx, sx] of SX) for (const [cz, ez, fz, sz] of SZ) if (has(cx) && has(cz)) {
          const A = [ex, fy, fz], B = [fx, ey, fz], C = [fx, fy, ez], k = V(A, [sx, 0, 0]); V(B, [0, sy, 0]); V(C, [0, 0, sz]);
          if (outward(A, B, C, [sx, sy, sz])) this.tri(k, k + 1, k + 2); else this.tri(k, k + 2, k + 1);
        }
      }
      this.edge = null; this.cap = 0;
    }
    return this;
  }
  face(k, a, b, c, n) { if (outward(a, b, c, n)) { this.tri(k, k + 1, k + 2); this.tri(k, k + 2, k + 3); } else { this.tri(k, k + 2, k + 1); this.tri(k, k + 3, k + 2); } }
  // centred box sitting on y
  cbox(x, y, z, w, h, d, skip = 'y') { return this.box(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, skip); }
  // inside of a room
  room(x0, y0, z0, x1, y1, z1, skip = 'yY', o = { ao: 0.35 }) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0;
    if (!skip.includes('z')) this.quad([x0, y0, z0], [w, 0, 0], [0, h, 0], o);
    if (!skip.includes('Z')) this.quad([x1, y0, z1], [-w, 0, 0], [0, h, 0], o);
    if (!skip.includes('x')) this.quad([x0, y0, z1], [0, 0, -d], [0, h, 0], o);
    if (!skip.includes('X')) this.quad([x1, y0, z0], [0, 0, d], [0, h, 0], o);
    if (!skip.includes('y')) this.quad([x0, y0, z1], [w, 0, 0], [0, 0, -d], {});
    if (!skip.includes('Y')) this.quad([x0, y1, z0], [w, 0, 0], [0, 0, d], {});
    return this;
  }
  floor(x0, z0, x1, z1, y = 0, o = {}) { return this.quad([x0, y, z1], [x1 - x0, 0, 0], [0, 0, z0 - z1], o); }
  ceil(x0, z0, x1, z1, y, o = {}) { return this.quad([x0, y, z0], [x1 - x0, 0, 0], [0, 0, z1 - z0], o); }
  // vertical panel centred at x,y,z facing ry (0 faces +z)
  panel(x, y, z, w, h, ry = 0, uv = null, o = {}) {
    const cx = Math.cos(ry), cz = -Math.sin(ry);
    return this.quad([x - cx * w / 2, y - h / 2, z - cz * w / 2], [cx * w, 0, cz * w], [0, h, 0], { uv, ...o });
  }
  // lathe around y. prof: [[r, y], ...] bottom to top
  lathe(x, y, z, prof, n = 16, { inside = false, a0 = 0, a1 = Math.PI * 2, uvs = 1 } = {}) {
    if (this.detail === 0) n = Math.max(6, n >> 1);
    const base = this.cur.nv, m = prof.length, s = uvs / this.size; let acc = 0;
    const R = Math.max(...prof.map(p => p[0]));
    for (let j = 0; j < m; j++) {
      const [r, h] = prof[j], p0 = prof[Math.max(0, j - 1)], p1 = prof[Math.min(m - 1, j + 1)];
      if (j) acc += Math.hypot(r - prof[j - 1][0], h - prof[j - 1][1]);
      let dr = p1[0] - p0[0], dh = p1[1] - p0[1]; const l = Math.hypot(dr, dh) || 1; let nr = dh / l, ny = -dr / l; if (inside) { nr = -nr; ny = -ny; }
      if (!inside && r > 0.05) { this.curv = Math.abs(nr) / r; this.cap = r * 0.25; }
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), sn = Math.sin(a); this.v(x + c * r, y + h, z + sn * r, c * nr, ny, sn * nr, a * R * s, -acc * s); }
    }
    this.curv = this.cap = 0;
    for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) {
      const k = base + j * (n + 1) + i;
      if (inside) { this.tri(k, k + 1, k + n + 2); this.tri(k, k + n + 2, k + n + 1); } else { this.tri(k, k + n + 1, k + n + 2); this.tri(k, k + n + 2, k + 1); }
    }
    return this;
  }
  cyl(x, y, z, r, h, n = 12, r2 = r, caps = true) {
    this.lathe(x, y, z, [[r, 0], [r2, h]], n);
    if (caps) { if (r2 > 0) this.disc(x, y + h, z, r2, n, 1); if (r > 0 && caps === 2) this.disc(x, y, z, r, n, -1); }
    return this;
  }
  disc(x, y, z, r, n = 16, up = 1) {
    const s = 1 / this.size, c = this.v(x, y, z, 0, up, 0, x * s, z * s);
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; this.v(px, y, pz, 0, up, 0, px * s, pz * s); }
    for (let i = 0; i < n; i++) up > 0 ? this.tri(c, c + 2 + i, c + 1 + i) : this.tri(c, c + 1 + i, c + 2 + i);
    return this;
  }
  sphere(x, y, z, r, n = 12, sy = 1) {
    const prof = []; for (let j = 0; j <= n / 2; j++) { const a = -Math.PI / 2 + j / (n / 2) * Math.PI; prof.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    return this.lathe(x, y, z, prof, n);
  }
  // tube along points
  tube(pts, r, n = 6, r2 = r) {
    if (this.detail === 0) n = Math.max(3, n >> 1);
    const base = this.cur.nv, P = pts.map(p => new THREE.Vector3(...p)); let acc = 0, side = null;
    for (let j = 0; j < P.length; j++) {
      const t = new THREE.Vector3().subVectors(P[Math.min(P.length - 1, j + 1)], P[Math.max(0, j - 1)]).normalize();
      if (j) acc += P[j].distanceTo(P[j - 1]);
      if (!side) side = new THREE.Vector3(0, 1, 0).cross(t); if (side.lengthSq() < 1e-4) side.set(1, 0, 0).cross(t);
      side.addScaledVector(t, -side.dot(t)).normalize(); const up = new THREE.Vector3().crossVectors(t, side);
      const rr = r + (r2 - r) * j / (P.length - 1);
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        this.v(P[j].x + nx * rr, P[j].y + ny * rr, P[j].z + nz * rr, nx, ny, nz, i / n, acc / this.size);
      }
    }
    for (let j = 0; j < P.length - 1; j++) for (let i = 0; i < n; i++) { const k = base + j * (n + 1) + i; this.tri(k, k + 1, k + n + 2); this.tri(k, k + n + 2, k + n + 1); }
    return this;
  }
  rod(a, b, r, n = 6) { return this.tube([a, b], r, n); }
  cable(a, b, sag, r = 0.015, n = 10) {
    const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
    return this.tube(pts, r, 4);
  }
  // heightfield grid
  grid(x0, z0, x1, z1, nx, nz, fn, shadeFn) {
    const base = this.cur.nv, s = 1 / this.size, dx = (x1 - x0) / nx, dz = (z1 - z0) / nz;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
      const x = x0 + i * dx, z = z0 + j * dz, y = fn(x, z), e = Math.max(dx, 0.2);
      this.v(x, y, z, fn(x - e, z) - fn(x + e, z), 2 * e, fn(x, z - e) - fn(x, z + e), x * s, z * s, shadeFn ? shadeFn(x, y, z) : 1);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = base + j * (nx + 1) + i; this.tri(k, k + nx + 1, k + nx + 2); this.tri(k, k + nx + 2, k + 1); }
    return this;
  }
  // arbitrary parametric surface fn(u,v)->[x,y,z]
  surf(nu, nv, fn, { su = 1, sv = 1, flip = false, shade } = {}) {
    const base = this.cur.nv, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), e = 0.01;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = fn(u, v);
      A.fromArray(fn(Math.min(1, u + e), v)).sub(C.fromArray(fn(Math.max(0, u - e), v)));
      B.fromArray(fn(u, Math.min(1, v + e))).sub(C.fromArray(fn(u, Math.max(0, v - e))));
      A.cross(B).normalize(); if (flip) A.negate();
      this.v(p[0], p[1], p[2], A.x, A.y, A.z, u * su / this.size, -v * sv / this.size, shade ? shade(u, v) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = base + j * (nu + 1) + i; if (flip) { this.tri(k, k + nu + 1, k + nu + 2); this.tri(k, k + nu + 2, k + 1); } else { this.tri(k, k + 1, k + nu + 2); this.tri(k, k + nu + 2, k + nu + 1); } }
    return this;
  }
  // extruded polygon in xz, from y0 to y1
  prism(pts, y0, y1, top = true) {
    let area = 0; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; area += a[0] * b[1] - b[0] * a[1]; }
    const P = area > 0 ? pts : [...pts].reverse();
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; this.quad([b[0], y0, b[1]], [a[0] - b[0], 0, a[1] - b[1]], [0, y1 - y0, 0]); }
    if (top) {
      const tris = THREE.ShapeUtils.triangulateShape(P.map(p => new THREE.Vector2(p[0], p[1])), []), base = this.cur.nv;
      for (const p of P) this.v(p[0], y1, p[1], 0, 1, 0, p[0] / this.size, p[1] / this.size);
      for (const t of tris) { const [a, b, c] = t.map(i => P[i]); const cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); cr > 0 ? this.tri(base + t[0], base + t[2], base + t[1]) : this.tri(base + t[0], base + t[1], base + t[2]); }
    }
    return this;
  }
  // stamp a decoded model {key, P, N, UV, M, idx}
  model(md, x, y, z, ry = 0, s = 1, o = {}) {
    if (!md) return this;
    const keep = [this.cur, this.color, this.mat];
    this.push(x, y, z, ry, s, o.rx || 0, o.rz || 0);
    const tint = col(o.tint || '#ffffff');
    for (const part of md.parts) {
      this.cur = this.buf(part.key); const b = this.cur, base = b.nv, { P, N, UV, C, M, idx } = part;
      for (let i = 0, n = P.length / 3; i < n; i++) {
        this.color = C ? [C[i * 3] * tint[0], C[i * 3 + 1] * tint[1], C[i * 3 + 2] * tint[2]] : tint;
        this.mat = [M ? M[i * 4] * (o.e ?? 1) : (o.e || 0), M ? M[i * 4 + 1] : 0.6, M ? M[i * 4 + 2] : 0, M ? M[i * 4 + 3] : 0];
        this.v(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], UV ? UV[i * 2] : 0, UV ? UV[i * 2 + 1] : 0);
      }
      for (let i = 0; i < idx.length; i++) b.i.push(base + idx[i]);
    }
    this.pop(); [this.cur, this.color, this.mat] = keep; return this;
  }

  // lamps: [{x,y,z,c:[r,g,b],i,r, dir?, cone?, box?}]
  bake(lamps, amb = 0) {
    const out = new Map();
    for (const b of this.bufs.values()) {
      const L = new Float32Array(b.nv * 3);
      if (b.key !== 'glow') for (let i = 0; i < b.nv; i++) {
        const x = b.p[i * 3], y = b.p[i * 3 + 1], z = b.p[i * 3 + 2], nx = b.n[i * 3], ny = b.n[i * 3 + 1], nz = b.n[i * 3 + 2];
        let r = 0, g = 0, bl = 0;
        for (const l of lamps) {
          const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R2 = l.r * l.r;
          if (d2 > R2) continue;
          if (l.box && (x < l.box[0] || z < l.box[1] || x > l.box[2] || z > l.box[3])) continue;
          if (l.yr && (y < l.yr[0] || y > l.yr[1])) continue;
          const d = Math.sqrt(d2) + 1e-3; let w = 1 - d2 / R2; w *= w;
          if (l.amb) { const k = l.i * (ny < -0.5 ? 0.8 : 1); r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k; continue; }
          let k = Math.max(0.12, (dx * nx + dy * ny + dz * nz) / d * 0.75 + 0.25);
          if (l.down && dy < 0) k *= 0.45; // ceiling fittings throw their light downward
          if (l.dir) { const c = -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]) / d; k *= Math.min(1, Math.max(0, (c - l.cone) / 0.25)); }
          k *= l.i * w / (1 + Math.max(d2, 0.5) * (l.f ?? 0.35));
          r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k;
        }
        L[i * 3] = r + amb; L[i * 3 + 1] = g + amb; L[i * 3 + 2] = bl + amb;
      }
      out.set(b.key, L);
    }
    return out;
  }

  async build(lamps = [], { shadow = true } = {}) {
    const baked = this.bake(lamps), group = new THREE.Group();
    const keys = [...this.bufs.keys()].filter(k => this.bufs.get(k).nv);
    const mats = await Promise.all(keys.map(k => this.custom[k] || getMat(k)));
    keys.forEach((k, j) => {
      const b = this.bufs.get(k), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute('aMat', new THREE.Float32BufferAttribute(b.m, 4));
      g.setAttribute('aBake', new THREE.BufferAttribute(baked.get(k), 3));
      if (b.e) g.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.e, 4));
      g.setIndex(b.nv > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mats[j]); m.name = k;
      const mode = MATS[k]?.mode;
      m.receiveShadow = shadow && k !== 'glow'; m.castShadow = shadow && !['glow', 'glass', 'water', 'win'].includes(k) && !mats[j].transparent;
      if (['wet', 'floor', 'water', 'ground', 'mirror'].includes(mode)) m.userData.floor = true;
      if (k === 'soft') { m.userData.noRefl = true; m.renderOrder = 1; } else if (k === 'beam') { m.userData.noRefl = true; m.renderOrder = 12; }
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
    });
    return group;
  }
}

export const lamp = (x, y, z, c, i = 4, r = 8, o = {}) => ({ x, y, z, c: col(c), i, r, ...o });
