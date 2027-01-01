// Accumulates coloured triangles into one buffer set.
import * as THREE from 'three';

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const cache = new Map();
export function rgb(hex) {
  if (Array.isArray(hex)) return hex;
  let c = cache.get(hex);
  if (!c) { c = [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255)]; cache.set(hex, c); }
  return c;
}
export const shade = (hex, k) => { const c = rgb(hex); return [c[0] * k, c[1] * k, c[2] * k]; };
export const mixc = (a, b, t) => { a = rgb(a); b = rgb(b); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };

// Surface modes read by the shared shader.
export const M = { PLAIN: 0, TINT: 1, NIGHT: 2, GLASS: 3, LEAF: 4, CLOTH: 5, TINT2: 6, SKIN: 7, HEAD: 8, BRAKE: 9, SIREN_R: 10, SIREN_B: 11, TINT3: 12, GLOW: 13, CHROME: 14, FACADE: 15 };

export const WHITE = { u0: 0, v0: 0, u1: 0, v1: 0 }; // filled in by the atlas

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();

export class Geo {
  constructor(cap = 1024) {
    this.n = 0; this.ni = 0;
    this.alloc(cap);
    this.idx = new Uint32Array(cap * 2);
    this.stack = [new THREE.Matrix4()];
    this.m = this.stack[0];
    this.ident = true;
    this.reset();
  }
  alloc(cap) {
    const grow = (old, k) => { const a = new Float32Array(cap * k); if (old) a.set(old); return a; };
    this.cap = cap;
    this.P = grow(this.P, 3); this.N = grow(this.N, 3); this.C = grow(this.C, 3); this.U = grow(this.U, 2); this.S = grow(this.S, 4);
  }
  reset() { this.col = [1, 1, 1]; this.emit = 0; this.gloss = 0.1; this.mode = 0; this.aux = 0; this.cell = null; this.ao = 0; this.wind = 0; return this; }
  /** Set paint for following primitives. */
  paint(col, o) {
    this.col = rgb(col);
    this.emit = o?.emit || 0; this.gloss = o?.gloss ?? 0.08; this.mode = o?.mode || 0; this.aux = o?.aux ?? this.part ?? 0;
    this.cell = o?.cell || null;
    return this;
  }
  get empty() { return this.n === 0; }

  // ---- transforms
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1, sy = s, sz = s) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(s, sy, sz));
    const m = this.m.clone().multiply(_m);
    this.stack.push(m); this.m = m; this.ident = false;
    return this;
  }
  pop() { this.stack.pop(); this.m = this.stack[this.stack.length - 1]; this.ident = this.stack.length === 1; return this; }

  vert(x, y, z, nx, ny, nz, u = 0, v = 0, k = 1, aux = this.aux) {
    if (this.n >= this.cap) this.alloc(this.cap * 2);
    const i = this.n++, i3 = i * 3, i4 = i * 4;
    if (!this.ident) {
      const e = this.m.elements;
      const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
      let A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz, C = e[2] * nx + e[6] * ny + e[10] * nz;
      const l = Math.hypot(A, B, C) || 1;
      x = X; y = Y; z = Z; nx = A / l; ny = B / l; nz = C / l;
    }
    this.P[i3] = x; this.P[i3 + 1] = y; this.P[i3 + 2] = z;
    this.N[i3] = nx; this.N[i3 + 1] = ny; this.N[i3 + 2] = nz;
    this.C[i3] = this.col[0] * k; this.C[i3 + 1] = this.col[1] * k; this.C[i3 + 2] = this.col[2] * k;
    const c = this.cell;
    if (c) { this.U[i * 2] = c.u0 + (c.u1 - c.u0) * u; this.U[i * 2 + 1] = c.v0 + (c.v1 - c.v0) * v; }
    else { this.U[i * 2] = WHITE.u0; this.U[i * 2 + 1] = WHITE.v0; }
    this.S[i4] = this.emit; this.S[i4 + 1] = this.gloss; this.S[i4 + 2] = this.mode; this.S[i4 + 3] = aux;
    return i;
  }
  tri(a, b, c) {
    if (this.ni + 3 > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  /** Quad from four corners counter-clockwise seen from the front: bl, br, tr, tl. */
  quad(a, b, c, d, k0 = 1, k1 = 1, uv) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    let l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) {
      const wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; l = Math.hypot(nx, ny, nz) || 1;
    }
    nx /= l; ny /= l; nz /= l;
    const t = uv || Q;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, t[0], t[1], k0);
    this.vert(b[0], b[1], b[2], nx, ny, nz, t[2], t[1], k0);
    this.vert(c[0], c[1], c[2], nx, ny, nz, t[2], t[3], k1);
    this.vert(d[0], d[1], d[2], nx, ny, nz, t[0], t[3], k1);
    this.tri(i, i + 1, i + 2); this.tri(i, i + 2, i + 3);
    return this;
  }
  tri3(a, b, c, k = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const i = this.vert(a[0], a[1], a[2], nx, ny, nz, 0, 0, k);
    this.vert(b[0], b[1], b[2], nx, ny, nz, 1, 0, k);
    this.vert(c[0], c[1], c[2], nx, ny, nz, 0.5, 1, k);
    this.tri(i, i + 1, i + 2);
    return this;
  }
  /** Upright panel centred at x,y,z facing direction ry (0 faces +z). */
  panel(x, y, z, w, h, ry = 0, uv) {
    const c = Math.cos(ry) * w / 2, s = -Math.sin(ry) * w / 2;
    return this.quad([x - c, y - h / 2, z - s], [x + c, y - h / 2, z + s], [x + c, y + h / 2, z + s], [x - c, y + h / 2, z - s], 1, 1, uv);
  }
  /** Flat horizontal rectangle facing up. */
  floor(x0, z0, x1, z1, y, k = 1) { return this.quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], k, k); }

  /** Axis box centred at x,y,z. skip: string of faces to omit (t b n s e w) n=-z s=+z e=+x w=-x. */
  box(x, y, z, w, h, d, skip = 'b', k0 = 1) {
    const x0 = x - w / 2, x1 = x + w / 2, y0 = y - h / 2, y1 = y + h / 2, z0 = z - d / 2, z1 = z + d / 2;
    return this.boxMM(x0, y0, z0, x1, y1, z1, skip, k0);
  }
  boxMM(x0, y0, z0, x1, y1, z1, skip = 'b', k0 = 1) {
    if (!skip.includes('s')) this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], k0);
    if (!skip.includes('n')) this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], k0);
    if (!skip.includes('e')) this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], k0);
    if (!skip.includes('w')) this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], k0);
    if (!skip.includes('t')) this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (!skip.includes('b')) this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], k0 * 0.8);
    return this;
  }

  /**
   * Loft between cross-sections. Each section: {z, w (half width), y0, y1, wt (top half width), r (roundness 0..1), x}
   * Produces a rounded-rectangle tube along z with smoothed normals.
   */
  loft(secs, { seg = 3, capA = true, capB = true } = {}) {
    const ring = (s) => {
      const w = s.w, wt = s.wt ?? s.w, h = s.y1 - s.y0, r = Math.min((s.r ?? 0.3) * Math.min(w, h / 2) * 1.0, h / 2, w);
      const rb = s.rb !== undefined ? Math.min(s.rb * Math.min(w, h / 2), h / 2) : r;
      const cx = s.x || 0, pts = [];
      // start bottom centre going toward +x, up, over the top, down -x
      const corner = (ccx, ccy, rad, a0) => {
        for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; pts.push([cx + ccx + Math.cos(a) * rad, ccy + Math.sin(a) * rad]); }
      };
      corner(w - rb, s.y0 + rb, rb, -Math.PI / 2);
      corner(wt - r, s.y1 - r, r, 0);
      corner(-wt + r, s.y1 - r, r, Math.PI / 2);
      corner(-w + rb, s.y0 + rb, rb, Math.PI);
      return pts;
    };
    const rings = secs.map(ring), n = rings[0].length;
    const P = (i, j) => { const p = rings[i][(j + n) % n]; return [p[0], p[1], secs[i].z]; };
    const base = this.n;
    for (let i = 0; i < secs.length; i++) {
      for (let j = 0; j < n; j++) {
        const p = P(i, j);
        const a = P(i, j - 1), b = P(i, j + 1);
        let a2 = a, b2 = b;
        if (Math.hypot(a[0] - p[0], a[1] - p[1]) < 1e-5) a2 = P(i, j - 2);
        if (Math.hypot(b[0] - p[0], b[1] - p[1]) < 1e-5) b2 = P(i, j + 2);
        const c = P(Math.max(0, i - 1), j), d = P(Math.min(secs.length - 1, i + 1), j);
        const ux = b2[0] - a2[0], uy = b2[1] - a2[1], uz = 0;
        const vx = d[0] - c[0], vy = d[1] - c[1], vz = d[2] - c[2];
        let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        const l = Math.hypot(nx, ny, nz) || 1;
        const k = secs[i].k ?? 1;
        const ao = this.ao ? 1 - this.ao * (1 - Math.min(1, Math.max(0, (p[1] - (this.aoBase || 0)) / (this.aoH || 1)))) : 1;
        this.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, j / n, i / (secs.length - 1), k * ao);
      }
    }
    for (let i = 0; i < secs.length - 1; i++)
      for (let j = 0; j < n; j++) {
        const a = base + i * n + j, b = base + i * n + ((j + 1) % n), c = b + n, d = a + n;
        this.tri(a, b, c); this.tri(a, c, d);
      }
    const cap = (i, dir) => {
      const s = secs[i], r = rings[i];
      const ci = this.vert(s.x || 0, (s.y0 + s.y1) / 2, s.z, 0, 0, dir, 0.5, 0.5);
      for (let j = 0; j < n; j++) this.vert(r[j][0], r[j][1], s.z, 0, 0, dir, 0.5, 0.5);
      for (let j = 0; j < n; j++) {
        const a = ci + 1 + j, b = ci + 1 + ((j + 1) % n);
        if (dir > 0) this.tri(ci, a, b); else this.tri(ci, b, a);
      }
    };
    if (capA) cap(0, -1);
    if (capB) cap(secs.length - 1, 1);
    return this;
  }

  /** Rounded box via loft. */
  rbox(x, y, z, w, h, d, r = 0.3, seg = 2, bevel = Math.min(w, h, d) * 0.18) {
    const hw = w / 2, y0 = y - h / 2, y1 = y + h / 2, b = bevel;
    return this.loft([
      { z: z - d / 2, w: hw - b, y0: y0 + b, y1: y1 - b, r, x },
      { z: z - d / 2 + b, w: hw, y0, y1, r, x },
      { z: z + d / 2 - b, w: hw, y0, y1, r, x },
      { z: z + d / 2, w: hw - b, y0: y0 + b, y1: y1 - b, r, x },
    ], { seg });
  }

  /** Surface of revolution around y. prof: [[r, y], ...] bottom to top. */
  lathe(x, y, z, prof, seg = 10, { sx = 1, sz = 1, a0 = 0, a1 = Math.PI * 2, k } = {}) {
    const base = this.n, rows = prof.length;
    for (let i = 0; i < rows; i++) {
      const [r, py] = prof[i];
      const p0 = prof[Math.max(0, i - 1)], p1 = prof[Math.min(rows - 1, i + 1)];
      let tr = p1[0] - p0[0], ty = p1[1] - p0[1];
      const l = Math.hypot(tr, ty) || 1; tr /= l; ty /= l;
      for (let j = 0; j <= seg; j++) {
        const a = a0 + ((a1 - a0) * j) / seg, c = Math.cos(a), s = Math.sin(a);
        this.vert(x + c * r * sx, y + py, z + s * r * sz, c * ty, -tr, s * ty, j / seg, i / (rows - 1), k ? k(i / (rows - 1)) : 1);
      }
    }
    for (let i = 0; i < rows - 1; i++)
      for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + 1, c = b + seg + 1, d = a + seg + 1;
        this.tri(a, c, b); this.tri(a, d, c);
      }
    return this;
  }
  cyl(x, y, z, r0, r1, h, seg = 8, caps = true) {
    // y is the base
    this.lathe(x, y, z, [[r0, 0], [r1, h]], seg);
    if (caps && r1 > 0) this.disc(x, y + h, z, r1, seg, 1);
    if (caps === 2 && r0 > 0) this.disc(x, y, z, r0, seg, -1);
    return this;
  }
  disc(x, y, z, r, seg = 10, dir = 1) {
    const c = this.vert(x, y, z, 0, dir, 0, 0.5, 0.5);
    for (let j = 0; j <= seg; j++) { const a = (j / seg) * Math.PI * 2; this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, dir, 0, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2); }
    for (let j = 0; j < seg; j++) dir > 0 ? this.tri(c, c + 2 + j, c + 1 + j) : this.tri(c, c + 1 + j, c + 2 + j);
    return this;
  }
  ball(x, y, z, rx, ry = rx, rz = rx, seg = 8, rings = 6, bump = 0, seed = 0) {
    const base = this.n;
    for (let i = 0; i <= rings; i++) {
      const v = i / rings, th = v * Math.PI, sy = -Math.cos(th), sr = Math.sin(th);
      for (let j = 0; j <= seg; j++) {
        const a = ((j % seg) / seg) * Math.PI * 2;
        const nx = Math.cos(a) * sr, nz = Math.sin(a) * sr;
        let k = 1;
        if (bump && i > 0 && i < rings) k = 1 + bump * Math.sin(j % seg * 12.9898 + i * 78.233 + seed * 3.7) ;
        const ao = this.ao ? 1 - this.ao * (0.5 - sy * 0.5) : 1;
        this.vert(x + nx * rx * k, y + sy * ry * k, z + nz * rz * k, nx, sy, nz, j / seg, v, ao);
      }
    }
    for (let i = 0; i < rings; i++)
      for (let j = 0; j < seg; j++) {
        const a = base + i * (seg + 1) + j, b = a + 1, c = b + seg + 1, d = a + seg + 1;
        if (i > 0) this.tri(a, c, b);
        if (i < rings - 1) this.tri(a, d, c);
      }
    return this;
  }
  /** Tube from point a to b. */
  rod(a, b, r0, r1 = r0, seg = 6, caps = false) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz) || 1;
    const tx = dx / L, ty = dy / L, tz = dz / L;
    let ux = 0, uy = 1, uz = 0;
    if (Math.abs(ty) > 0.9) { ux = 1; uy = 0; }
    // u = t × up
    let px = ty * uz - tz * uy, py = tz * ux - tx * uz, pz = tx * uy - ty * ux;
    const pl = Math.hypot(px, py, pz); px /= pl; py /= pl; pz /= pl;
    const qx = py * tz - pz * ty, qy = pz * tx - px * tz, qz = px * ty - py * tx;
    const base = this.n;
    for (let e = 0; e < 2; e++) {
      const c = e ? b : a, r = e ? r1 : r0;
      for (let j = 0; j <= seg; j++) {
        const an = (j / seg) * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an);
        const nx = px * cs + qx * sn, ny = py * cs + qy * sn, nz = pz * cs + qz * sn;
        this.vert(c[0] + nx * r, c[1] + ny * r, c[2] + nz * r, nx, ny, nz, j / seg, e);
      }
    }
    for (let j = 0; j < seg; j++) {
      const a0 = base + j, b0 = a0 + 1, c0 = b0 + seg + 1, d0 = a0 + seg + 1;
      this.tri(a0, c0, b0); this.tri(a0, d0, c0);
    }
    if (caps) for (let e = 0; e < 2; e++) {
      const c = e ? b : a, r = e ? r1 : r0, s = e ? 1 : -1;
      const ci = this.vert(c[0], c[1], c[2], tx * s, ty * s, tz * s);
      for (let j = 0; j <= seg; j++) {
        const an = (j / seg) * Math.PI * 2, cs = Math.cos(an), sn = Math.sin(an);
        this.vert(c[0] + (px * cs + qx * sn) * r, c[1] + (py * cs + qy * sn) * r, c[2] + (pz * cs + qz * sn) * r, tx * s, ty * s, tz * s);
      }
      for (let j = 0; j < seg; j++) e ? this.tri(ci, ci + 2 + j, ci + 1 + j) : this.tri(ci, ci + 1 + j, ci + 2 + j);
    }
    return this;
  }
  /** Wheel whose axle runs along x. */
  wheel(x, y, z, r, w, seg = 12, hub = 0xbfc3c7, tyre = 0x1b1b1d) {
    const keep = [this.col, this.gloss, this.mode, this.emit];
    this.push(x, y, z, 0, 0, Math.PI / 2);
    this.paint(tyre, { gloss: 0.15 });
    this.lathe(0, 0, 0, [[r * 0.62, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.3], [r, w * 0.3], [r * 0.93, w / 2], [r * 0.62, w / 2]], seg);
    this.paint(hub, { gloss: 0.7, mode: M.CHROME });
    this.lathe(0, 0, 0, [[0, -w * 0.42], [r * 0.3, -w * 0.42], [r * 0.64, -w * 0.36]], seg > 8 ? 8 : 6);
    this.lathe(0, 0, 0, [[r * 0.64, w * 0.36], [r * 0.3, w * 0.42], [0, w * 0.42]], seg > 8 ? 8 : 6);
    if (seg > 8) {
      this.paint(0x333338);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
        const a = i * 2.094;
        this.box(Math.cos(a) * r * 0.4, s * w * 0.41, Math.sin(a) * r * 0.4, r * 0.16, 0.02, r * 0.16, '');
      }
    }
    this.pop();
    [this.col, this.gloss, this.mode, this.emit] = keep;
    return this;
  }

  /** Stamp another builder's geometry in at the current transform, resolving its tints. */
  merge(o, tints = {}) {
    while (this.n + o.n > this.cap) this.alloc(this.cap * 2);
    while (this.ni + o.ni > this.idx.length) { const n = new Uint32Array(this.idx.length * 2); n.set(this.idx); this.idx = n; }
    const base = this.n, e = this.m.elements;
    for (let i = 0; i < o.n; i++) {
      const i3 = i * 3, i4 = i * 4, j = (base + i) * 3, j4 = (base + i) * 4;
      const x = o.P[i3], y = o.P[i3 + 1], z = o.P[i3 + 2], a = o.N[i3], b = o.N[i3 + 1], c = o.N[i3 + 2];
      this.P[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; this.P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; this.P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      this.N[j] = e[0] * a + e[4] * b + e[8] * c; this.N[j + 1] = e[1] * a + e[5] * b + e[9] * c; this.N[j + 2] = e[2] * a + e[6] * b + e[10] * c;
      const mode = o.S[i4 + 2], t = tints[mode];
      for (let k = 0; k < 3; k++) this.C[j + k] = o.C[i3 + k] * (t ? t[k] : 1);
      this.U[(base + i) * 2] = o.U[i * 2]; this.U[(base + i) * 2 + 1] = o.U[i * 2 + 1];
      this.S[j4] = mode === M.GLASS ? 0 : o.S[i4]; this.S[j4 + 1] = o.S[i4 + 1];
      this.S[j4 + 2] = mode === M.GLASS || mode === M.CHROME ? mode : 0; this.S[j4 + 3] = 0;
    }
    for (let i = 0; i < o.ni; i += 3) {
      if (o.S[o.idx[i] * 4 + 3] > 8.5) continue; // no riders in parked vehicles
      for (let k = 0; k < 3; k++) this.idx[this.ni++] = o.idx[i + k] + base;
    }
    this.n += o.n;
    return this;
  }

  build(instanced = false) {
    const g = instanced ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.P.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.N.slice(0, this.n * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.C.slice(0, this.n * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.U.slice(0, this.n * 2), 2));
    g.setAttribute('surf', new THREE.BufferAttribute(this.S.slice(0, this.n * 4), 4));
    const idx = this.n < 65536 ? Uint16Array.from(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const Q = [0, 0, 1, 1];
