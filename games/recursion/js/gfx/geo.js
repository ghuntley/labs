// Static geometry builder. Collects triangles per material, bakes lamp light
// into vertices and emits one mesh per material.
import * as THREE from './three.js';
import { SURFACES as MATS, surface } from './seam/materials.js';

const _c = new THREE.Color();
export const col = c => { if (Array.isArray(c)) return c; _c.set(c); return [_c.r, _c.g, _c.b]; };

// 0: grain runs along u. 1: along v.
const GRAIN = { wood: 0, planks: 1, floorw: 1 };

class Buf {
  constructor(key, gain) { this.key = key; this.gain = gain; this.p = []; this.n = []; this.uv = []; this.c = []; this.m = []; this.i = []; this.nv = 0; this.relief = !!MATS[key]?.tex; this.edged = this.relief || key === 'plain'; this.e = []; }
}

export class Geo {
  constructor(detail = 2) {
    this.bufs = new Map(); this.M = new THREE.Matrix4(); this.stack = []; this.N3 = new THREE.Matrix3();
    this.cur = null; this.color = [1, 1, 1]; this.mat = [0, 0.6, 0, 0]; this.size = 1; this.detail = detail;
    this.seg = detail === 0 ? 6 : detail === 1 ? 3 : 1.6; this.custom = {};
    this.solids = []; this.faces = []; this.props = []; this.hangs = []; this.shell = [0, 0, 1];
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
    const l = Math.hypot(X, Y, Z) || 1; b.n.push(X / l, Y / l, Z / l);
    b.uv.push(u, w);
    const g = b.gain * shade; b.c.push(this.color[0] * g, this.color[1] * g, this.color[2] * g);
    // scanned surfaces carry curvature along u and v and the most relief the solid can hold
    if (b.relief) b.m.push(this.mat[0], this.shell[0], this.shell[1], this.shell[2]);
    else b.m.push(this.mat[0], this.mat[1], this.mat[2], this.mat[3]);
    if (b.edged) b.e.push(-1e5, -1e5, 1e5, 1e5);
    return b.nv++;
  }
  tri(a, b, c) { this.cur.i.push(a, b, c); }

  // Quad from origin o along edges a and b (a x b = normal). uv in metres unless given.
  quad(o, a, b, { uv = null, seg = this.seg, ao = 0, shade = null, uo = 0, vo = 0, solid = null } = {}) {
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
      this.v(o[0] + a[0] * s1 + b[0] * t1, o[1] + a[1] * s1 + b[1] * t1, o[2] + a[2] * s1 + b[2] * t1, nx, ny, nz, u, w, sh);
    }
    for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const k = base + j * (na + 1) + i; this.tri(k, k + 1, k + na + 2); this.tri(k, k + na + 2, k + na + 1); }
    if (this.detail && !this.plainOnly && uv && this.cur.key !== 'decal' && this.cur.key !== 'propCut' && this.cur.key !== 'add') {
      const B = this.cur, P = b3(B.p, base), Q = b3(B.p, B.nv - 1); this.hangs.push([(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2, (P[2] + Q[2]) / 2, Math.max(la, lb) / 2]);
    }
    if (this.detail && !this.plainOnly && !uv && (solid || (la > 0.5 && lb > 0.5 && this.cur.key !== 'glow' && this.cur.key !== 'add' && this.cur.key !== 'decal'))) {
      const B = this.cur, P = k => new THREE.Vector3(...b3(B.p, k)), n = new THREE.Vector3(...b3(B.n, base));
      const p00 = P(base), p10 = P(base + na), p01 = P(base + nb * (na + 1)), p11 = P(B.nv - 1);
      if (solid) this.faces.push({ B, base, end: B.nv, c: [p00, p10, p01, p11], n, solid, open: solid.open, swap: this.swap });
      else { const box = new THREE.Box3().setFromPoints([p00, p10, p01, p11]).expandByScalar(0.03); this.solids.push({ box, sheet: true, n, key: B.key, c: this.color, gain: B.gain }); }
    }
    return this;
  }
  // Axis-aligned box. skip: string of faces to omit (x X y Y z Z)
  box(x0, y0, z0, x1, y1, z1, skip = '', o = {}) {
    const w = x1 - x0, h = y1 - y0, d = z1 - z0, key = this.cur.key, B = this.cur;
    const q = (Math.max(w, h, d) < this.seg * 1.5 && !o.ao) ? { ...o, seg: 1e9 } : o, f = { ...q, ao: 0 };
    const lo = Math.min(w, h, d), hi = Math.max(w, h, d);
    let me = null;
    if (this.detail && !this.plainOnly && key !== 'glow' && key !== 'glass' && lo > 0) {
      me = { box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)).applyMatrix4(this.M), key, c: this.color, gain: B.gain };
      this.solids.push(me);
    }
    // micro-bevels on everything within reach of the eye
    let bv = 0;
    if (me && B.edged && o.bevel !== 0 && lo >= (this.detail > 1 ? 0.025 : 0.06) && hi < 14 && hi / lo < 200 && this.near(me.box)) bv = o.bevel || Math.min(B.relief && /fabric|leather|velvet/.test(key) ? 0.03 : 0.012, lo * 0.2);
    const has = c => !skip.includes(c);
    // inset of each side; sides against a missing face stay square
    const I = c => (bv && has(c) ? bv : 0);
    const ax0 = x0 + I('x'), ax1 = x1 - I('X'), ay0 = y0 + I('y'), ay1 = y1 - I('Y'), az0 = z0 + I('z'), az1 = z1 - I('Z');
    const W = ax1 - ax0, H = ay1 - ay0, D = az1 - az0;
    // Each face knows how deep the block behind it is and which of its edges turn an outer corner.
    const grain = this.swap ? undefined : GRAIN[key];
    const face = (id, o_, a, b, opt, thick, nb) => {
      if (!has(id)) return;
      // timber runs its grain along the length of a beam or board
      if (grain !== undefined) { const la = Math.abs(a[0] + a[1] + a[2]), lb = Math.abs(b[0] + b[1] + b[2]); this.swap = grain ? la > lb * 2.5 : lb > la * 2.5; }
      if (!me || !B.edged || hi > 40) { this.quad(o_, a, b, opt); if (grain !== undefined) this.swap = false; return; }
      if (B.relief) this.shell = [0, 0, Math.min(thick, lo * 2) * 0.3];
      this.quad(o_, a, b, { ...opt, solid: { me, open: [...nb].map(has), bv } });
      this.shell = [0, 0, 1]; if (grain !== undefined) this.swap = false;
    };
    face('Z', [ax0, ay0, z1], [W, 0, 0], [0, H, 0], q, d, 'xXyY');
    face('z', [ax1, ay0, z0], [-W, 0, 0], [0, H, 0], q, d, 'XxyY');
    face('X', [x1, ay0, az1], [0, 0, -D], [0, H, 0], q, w, 'ZzyY');
    face('x', [x0, ay0, az0], [0, 0, D], [0, H, 0], q, w, 'zZyY');
    face('Y', [ax0, y1, az1], [W, 0, 0], [0, 0, -D], f, h, 'xXZz');
    face('y', [ax0, y0, az0], [W, 0, 0], [0, 0, D], f, h, 'xXzZ');
    if (bv) this.bevel([x0, y0, z0], [x1, y1, z1], [ax0, ay0, az0], [ax1, ay1, az1], has);
    return this;
  }
  near(b) { const c = this.focus; return !c || (b.max.x > c[0] - 30 && b.min.x < c[2] + 30 && b.max.z > c[1] - 30 && b.min.z < c[3] + 30 && b.min.y < 30); }
  // Chamfer strips along the twelve edges and caps on the eight corners, shaded round.
  bevel(L, H, l, h, has) {
    const ids = ['xX', 'yY', 'zZ'], on = (ax, s) => has(ids[ax][s]), B = this.cur, sc = 1 / this.size, keep = this.shell, m0 = this.mat;
    if (B.relief) this.shell = [0, 0, 0]; else this.mat = [m0[0], m0[1], m0[2], 16];
    const vert = (p, ax, s) => { const n = [0, 0, 0]; n[ax] = s ? 1 : -1; return this.v(p[0], p[1], p[2], n[0], n[1], n[2], (p[0] + p[2]) * sc, -(p[1] + p[2] * 0.5) * sc); };
    const at = (ax, s, s3) => [0, 1, 2].map(k => (k === ax ? (s ? H[k] : L[k]) : (s3[k] ? h[k] : l[k])));
    const tri = (a, b, c, out) => { // wind to face outward
      const P = B.p, A = [0, 1, 2].map(i => P[b * 3 + i] - P[a * 3 + i]), C = [0, 1, 2].map(i => P[c * 3 + i] - P[a * 3 + i]);
      const n = [A[1] * C[2] - A[2] * C[1], A[2] * C[0] - A[0] * C[2], A[0] * C[1] - A[1] * C[0]];
      n[0] * out[0] + n[1] * out[1] + n[2] * out[2] >= 0 ? this.tri(a, b, c) : this.tri(a, c, b);
    };
    const wn = (ax, s) => { const n = this.N3.elements; return [0, 1, 2].map(i => n[ax * 3 + i] * (s ? 1 : -1)); };
    for (let e = 0; e < 3; e++) {
      const i = (e + 1) % 3, j = (e + 2) % 3;
      for (let si = 0; si < 2; si++) for (let sj = 0; sj < 2; sj++) {
        if (!on(i, si) || !on(j, sj)) continue;
        const s0 = [0, 0, 0], s1 = [0, 0, 0]; s0[i] = s1[i] = si; s0[j] = s1[j] = sj; s1[e] = 1;
        const a = vert(at(i, si, s0), i, si), b = vert(at(j, sj, s0), j, sj), c = vert(at(j, sj, s1), j, sj), d = vert(at(i, si, s1), i, si);
        const o = wn(i, si).map((v, k) => v + wn(j, sj)[k]); tri(a, b, c, o); tri(a, c, d, o);
      }
    }
    for (let m = 0; m < 8; m++) {
      const s = [m & 1, (m >> 1) & 1, (m >> 2) & 1]; if (!s.every((v, k) => on(k, v))) continue;
      const [a, b, c] = [0, 1, 2].map(k => vert(at(k, s[k], s), k, s[k]));
      tri(a, b, c, [0, 1, 2].map(k => wn(0, s[0])[k] + wn(1, s[1])[k] + wn(2, s[2])[k]));
    }
    this.shell = keep; this.mat = m0;
  }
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
      if (this.cur.relief) {
        // convex shells bend the marched ray so the relief breaks their outline
        const rr = Math.max(r, 0.02); let kv = 0;
        if (j > 0 && j < m - 1) { const ax = r - p0[0], ay = h - p0[1], bx = p1[0] - r, by = p1[1] - h, la = Math.hypot(ax, ay) || 1, lb = Math.hypot(bx, by) || 1; kv = Math.max(0, Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) / ((la + lb) / 2); }
        this.shell = inside ? [0, 0, 1] : [Math.max(0, nr) / rr, Math.min(kv, 50), Math.min(1, Math.max(rr, R * 0.5) * 0.25)];
      }
      for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), sn = Math.sin(a); this.v(x + c * r, y + h, z + sn * r, c * nr, ny, sn * nr, a * R * s, -acc * s); }
    }
    this.shell = [0, 0, 1];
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
      const rr = r + (r2 - r) * j / (P.length - 1); this.shell = [1 / Math.max(rr, 0.02), 0, rr * 0.25];
      for (let i = 0; i <= n; i++) {
        const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = side.x * c + up.x * s, ny = side.y * c + up.y * s, nz = side.z * c + up.z * s;
        this.v(P[j].x + nx * rr, P[j].y + ny * rr, P[j].z + nz * rr, nx, ny, nz, i / n, acc / this.size);
      }
    }
    this.shell = [0, 0, 1];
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
    if (this.detail && !this.plainOnly && md.size && !o.rx && !o.rz) {
      const e = this.M.elements, sc = Math.hypot(e[0], e[1], e[2]), [w, h, d] = md.size, cx = md.lo ? (md.lo[0] + md.hi[0]) / 2 : 0, cz = md.lo ? (md.lo[2] + md.hi[2]) / 2 : 0;
      this.props.push({ name: md.name, x: e[12] + e[0] * cx + e[8] * cz, y: e[13] + (md.lo ? Math.max(0, md.lo[1]) * sc : 0), z: e[14] + e[2] * cx + e[10] * cz, w: w * sc, h: h * sc, d: d * sc, ry: Math.atan2(-e[2], e[0]), round: /stool|plant|barrel|bin|lamp|rock|hydrant|vase|keg|rtable|pine|saguaro|cactus/.test(md.name) });
    }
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
          const d = Math.sqrt(d2) + 1e-3; let w = 1 - d2 / R2; w *= w;
          let k = Math.max(0, (dx * nx + dy * ny + dz * nz) / d * 0.8 + 0.2);
          if (l.dir) { const c = -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]) / d; k *= Math.min(1, Math.max(0, (c - l.cone) / 0.25)); }
          k *= l.i * w / (1 + d2 * (l.f ?? 0.35));
          r += l.c[0] * k; g += l.c[1] * k; bl += l.c[2] * k;
        }
        L[i * 3] = r + amb; L[i * 3 + 1] = g + amb; L[i * 3 + 2] = bl + amb;
      }
      out.set(b.key, L);
    }
    return out;
  }

  // Marks the outer edges of blocks, where wear gathers and where a ray that misses the relief
  // passes clean through. Edges that butt against other geometry stay closed so no cracks open.
  outline() {
    const t = new THREE.Vector3(), grid = new Map(), big = [], C = 4;
    const cells = (b, f) => { for (let i = Math.floor(b.min.x / C); i <= Math.floor(b.max.x / C); i++) for (let j = Math.floor(b.min.z / C); j <= Math.floor(b.max.z / C); j++) f(i * 4096 + j); };
    for (const s of this.solids) { if ((s.box.max.x - s.box.min.x) * (s.box.max.z - s.box.min.z) > 400) big.push(s); else cells(s.box, k => { let l = grid.get(k); if (!l) grid.set(k, l = []); l.push(s); }); }
    for (const F of this.faces) {
      const [p00, p10, p01, p11] = F.c, A = p10.clone().sub(p00), Bv = p01.clone().sub(p00), la = A.length(), lb = Bv.length(), bv = F.solid.bv;
      A.normalize(); Bv.normalize();
      const bb = new THREE.Box3().setFromPoints(F.c).expandByScalar(0.2), near = big.filter(s => s !== F.solid.me && s.box.intersectsBox(bb));
      cells(bb, k => { for (const s of grid.get(k) || []) if (s !== F.solid.me && s.box.intersectsBox(bb) && !near.includes(s)) near.push(s); });
      const free = (from, along, len, out) => {
        for (const u of [0.15, 0.5, 0.85]) {
          t.copy(from).addScaledVector(along, len * u).addScaledVector(out, 0.02 + bv).addScaledVector(F.n, -0.02 - bv);
          if (near.some(s => s.box.containsPoint(t))) return false;
        }
        return true;
      };
      const sides = [[p00, Bv, lb, A.clone().negate()], [p10, Bv, lb, A], [p00, A, la, Bv.clone().negate()], [p01, A, la, Bv]].map((s, i) => F.open[i] && free(...s));
      const uv = F.B.uv, u0 = uv[F.base * 2], v0 = uv[F.base * 2 + 1], u1 = uv[(F.end - 1) * 2], v1 = uv[(F.end - 1) * 2 + 1];
      const plain = !F.B.relief, E = plain ? [Math.min(u0, u1), Math.min(v0, v1), Math.max(u0, u1), Math.max(v0, v1)] : [-1e5, -1e5, 1e5, 1e5]; let mask = 0;
      const put = (axis, val, other, on) => { if (!on) return; const k = axis + (val > other ? 2 : 0); E[k] = val; mask |= 1 << k; };
      // a runs along +u and b along -v, or swapped
      const ax = F.swap ? 1 : 0, bx = 1 - ax, A0 = ax ? v0 : u0, A1 = ax ? v1 : u1, B0 = bx ? v0 : u0, B1 = bx ? v1 : u1;
      put(ax, A0, A1, sides[0]); put(ax, A1, A0, sides[1]); put(bx, B0, B1, sides[2]); put(bx, B1, B0, sides[3]);
      for (let k = F.base; k < F.end; k++) { for (let i = 0; i < 4; i++) F.B.e[k * 4 + i] = E[i]; if (plain) F.B.m[k * 4 + 3] = mask + 32; }
    }
    this.faces = [];
  }

  async build(lamps = [], { shadow = true } = {}) {
    if (this.faces.length) this.outline();
    const baked = this.bake(lamps), group = new THREE.Group();
    const keys = [...this.bufs.keys()].filter(k => this.bufs.get(k).nv);
    const mats = await Promise.all(keys.map(k => this.custom[k] || surface(k)));
    keys.forEach((k, j) => {
      const b = this.bufs.get(k), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute('aMat', new THREE.Float32BufferAttribute(b.m, 4));
      g.setAttribute('aBake', new THREE.BufferAttribute(baked.get(k), 3));
      if (b.edged) g.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.e, 4));
      g.setIndex(b.nv > 65535 ? new THREE.Uint32BufferAttribute(b.i, 1) : new THREE.Uint16BufferAttribute(b.i, 1));
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, mats[j]); m.name = k;
      const mode = MATS[k]?.mode;
      m.receiveShadow = shadow && k !== 'glow'; m.castShadow = shadow && !['glow', 'glass', 'water', 'win', 'decal'].includes(k) && !mats[j].transparent;
      if (['wet', 'floor', 'water', 'sand', 'mirror'].includes(mode)) m.userData.floor = true;
      if (k === 'decal') m.renderOrder = 2;
      m.matrixAutoUpdate = false; m.updateMatrix();
      group.add(m);
    });
    return group;
  }
}

export const lamp = (x, y, z, c, i = 4, r = 8, o = {}) => ({ x, y, z, c: col(c), i, r, ...o });
const b3 = (a, k) => [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]];
