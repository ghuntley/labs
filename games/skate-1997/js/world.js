// Collision world: a base height field plus oriented prisms with shaped tops.
import { clamp } from './util.js';

const CELL = 8;

export class World {
  constructor(base = () => 0, surface = () => 'road') {
    this.base = base; this.surfaceAt = surface;
    this.solids = []; this.rails = []; this.posts = [];
    this.grid = new Map(); this.rgrid = new Map();
    this.bounds = { x0: -500, x1: 500, z0: -500, z1: 500 };
    this.hit = { y: 0, solid: null, surf: 'road', nx: 0, ny: 1, nz: 0 };
  }
  _ins(grid, o, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
        const k = (i + 512) * 1024 + j + 512;
        let a = grid.get(k); if (!a) grid.set(k, (a = [])); a.push(o);
      }
  }
  cell(x, z, grid = this.grid) { return grid.get((Math.floor(x / CELL) + 512) * 1024 + Math.floor(z / CELL) + 512) || EMPTY; }

  // shape: 'box' | 'ramp' (rises toward local +z from h0 to h1) | 'quarter' | 'hip' (pyramid-ish bank on all sides)
  // y0 bottom, y1 top (for ramps the high end), lo = low end height for ramps.
  add(o) {
    const s = { shape: 'box', rot: 0, y0: -50, surf: 'concrete', cam: true, ...o };
    s.c = Math.cos(s.rot); s.s = Math.sin(s.rot);
    if (s.lo === undefined) s.lo = s.y0;
    const ex = Math.abs(s.c) * s.hx + Math.abs(s.s) * s.hz, ez = Math.abs(s.s) * s.hx + Math.abs(s.c) * s.hz;
    s.x0 = s.x - ex; s.x1 = s.x + ex; s.z0 = s.z - ez; s.z1 = s.z + ez;
    s.id = this.solids.length;
    this.solids.push(s); this._ins(this.grid, s, s.x0, s.z0, s.x1, s.z1);
    return s;
  }
  box(x0, z0, x1, z1, y1, o = {}) {
    return this.add({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2, hz: Math.abs(z1 - z0) / 2, y1, ...o });
  }
  // Ramp over an axis-aligned rect rising in direction dir ('n'=-z,'s'=+z,'e'=+x,'w'=-x).
  ramp(x0, z0, x1, z1, lo, hi, dir, o = {}) {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hx = Math.abs(x1 - x0) / 2, hz = Math.abs(z1 - z0) / 2;
    const rot = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[dir];
    const swap = dir === 'e' || dir === 'w';
    return this.add({ shape: 'ramp', x: cx, z: cz, hx: swap ? hz : hx, hz: swap ? hx : hz, rot, lo, y1: hi, y0: o.y0 ?? lo - 1, ...o });
  }
  post(x, z, r, y1 = 50, o = {}) {
    const p = { post: true, x, z, r, y0: -50, y1, cam: false, ...o };
    this.posts.push(p); this._ins(this.grid, p, x - r, z - r, x + r, z + r);
    return p;
  }
  rail(a, b, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz), hl = Math.hypot(dx, dz);
    const r = { a, b, len, hl, dx: dx / hl, dz: dz / hl, dy: dy / hl, kind: 'rail', id: this.rails.length, ...o };
    this.rails.push(r);
    this._ins(this.rgrid, r, Math.min(a[0], b[0]) - 1.5, Math.min(a[2], b[2]) - 1.5, Math.max(a[0], b[0]) + 1.5, Math.max(a[2], b[2]) + 1.5);
    return r;
  }

  // local coords: lx = c*dx - s*dz ; lz = s*dx + c*dz  (matches three.js rotation.y)
  top(s, x, z) {
    if (s.shape === 'box') return s.y1;
    const dx = x - s.x, dz = z - s.z;
    const lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz;
    return this.topLocal(s, lx, lz);
  }
  topLocal(s, lx, lz) {
    switch (s.shape) {
      case 'box': return s.y1;
      case 'ramp': return s.lo + (s.y1 - s.lo) * clamp((lz + s.hz) / (2 * s.hz), 0, 1);
      case 'kicker': { const t = clamp((lz + s.hz) / (2 * s.hz), 0, 1); return s.lo + (s.y1 - s.lo) * t * (0.45 + 0.55 * t); }
      case 'quarter': { const t = clamp((lz + s.hz) / (2 * s.hz), 0, 1); return s.lo + (s.y1 - s.lo) * (1 - Math.sqrt(1 - t * t * 0.96)) / (1 - Math.sqrt(0.04)); }
      case 'hip': { // flat top inset by `inset`
        const d = Math.min(s.hx - Math.abs(lx), s.hz - Math.abs(lz));
        return s.lo + (s.y1 - s.lo) * clamp(d / s.inset, 0, 1);
      }
      case 'table': { // up, flat, down along z
        const d = s.hz - Math.abs(lz);
        return s.lo + (s.y1 - s.lo) * clamp(d / s.inset, 0, 1);
      }
    }
    return s.y1;
  }
  inside(s, x, z, pad = 0) {
    const dx = x - s.x, dz = z - s.z;
    return Math.abs(s.c * dx - s.s * dz) <= s.hx + pad && Math.abs(s.s * dx + s.c * dz) <= s.hz + pad;
  }

  // Highest walkable surface at or below yMax.
  ground(x, z, yMax = Infinity, out = this.hit) {
    let y = this.base(x, z), solid = null;
    const list = this.cell(x, z);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.post || s.off || !this.inside(s, x, z)) continue;
      const t = s.shape === 'box' ? s.y1 : this.top(s, x, z);
      if (t > y && t <= yMax) { y = t; solid = s; }
    }
    out.y = y; out.solid = solid; out.surf = solid ? solid.surf : this.surfaceAt(x, z);
    return out;
  }
  height(x, z, yMax = Infinity) { return this.ground(x, z, yMax).y; }

  normal(x, z, yMax, out) {
    const e = 0.25, s = this.ground(x, z, yMax).solid;
    if (s && s.shape === 'box') { out.x = 0; out.y = 1; out.z = 0; return out; }
    const f = this.base;
    let ax, az;
    if (s) {
      const dx = x - s.x, dz = z - s.z, lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz;
      const x0 = clamp(lx - e, -s.hx, s.hx), x1 = clamp(lx + e, -s.hx, s.hx), z0 = clamp(lz - e, -s.hz, s.hz), z1 = clamp(lz + e, -s.hz, s.hz);
      const gx = (this.topLocal(s, x1, lz) - this.topLocal(s, x0, lz)) / Math.max(1e-3, x1 - x0);
      const gz = (this.topLocal(s, lx, z1) - this.topLocal(s, lx, z0)) / Math.max(1e-3, z1 - z0);
      ax = s.c * gx + s.s * gz; az = -s.s * gx + s.c * gz;
    } else { ax = (f(x + e, z) - f(x - e, z)) / (2 * e); az = (f(x, z + e) - f(x, z - e)) / (2 * e); }
    const l = Math.hypot(ax, 1, az);
    out.x = -ax / l; out.y = 1 / l; out.z = -az / l;
    return out;
  }

  // Push a vertical cylinder out of anything too tall to step onto.
  // Returns the strongest contact normal or null. Mutates p.
  collide(p, r, step, height = 1.6) {
    let res = null;
    const seen = this._seen || (this._seen = new Set()); seen.clear();
    const i0 = Math.floor((p.x - r) / CELL), i1 = Math.floor((p.x + r) / CELL), j0 = Math.floor((p.z - r) / CELL), j1 = Math.floor((p.z + r) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const list = this.grid.get((i + 512) * 1024 + j + 512); if (!list) continue;
      for (const s of list) {
        if (seen.has(s) || s.off || s.ghost) continue; seen.add(s);
        if (s.y0 > p.y + height || s.y1 <= p.y + step) continue;
        const dx = p.x - s.x, dz = p.z - s.z;
        let nx, nz, pen;
        if (s.post) {
          const d = Math.hypot(dx, dz), m = r + s.r;
          if (d >= m) continue;
          nx = d > 1e-5 ? dx / d : 1; nz = d > 1e-5 ? dz / d : 0; pen = m - d;
        } else {
          const lx = s.c * dx - s.s * dz, lz = s.s * dx + s.c * dz;
          const qx = clamp(lx, -s.hx, s.hx), qz = clamp(lz, -s.hz, s.hz);
          let ox = lx - qx, oz = lz - qz; const d2 = ox * ox + oz * oz;
          if (d2 >= r * r) continue;
          if (s.shape !== 'box') {
            // sample just inside the footprint toward the centre of motion
            const t = this.topLocal(s, clamp(lx, -s.hx + 0.01, s.hx - 0.01), clamp(lz, -s.hz + 0.01, s.hz - 0.01));
            if (t <= p.y + step) continue;
            if (d2 === 0 && s.shape !== 'box') {
              // inside a shaped solid: only block if we came through a tall side
              if (t <= p.y + step + 0.25) continue;
            }
          }
          let lnx, lnz;
          if (d2 > 1e-10) { const d = Math.sqrt(d2); lnx = ox / d; lnz = oz / d; pen = r - d; }
          else {
            const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz);
            if (px < pz) { lnx = Math.sign(lx) || 1; lnz = 0; pen = px + r; } else { lnx = 0; lnz = Math.sign(lz) || 1; pen = pz + r; }
          }
          nx = s.c * lnx + s.s * lnz; nz = -s.s * lnx + s.c * lnz;
        }
        p.x += nx * pen; p.z += nz * pen;
        if (!res) { res = this._res || (this._res = { nx: 0, nz: 0, solid: null, n: 0 }); res.n = 0; }
        res.nx = nx; res.nz = nz; res.solid = s; res.n++;
        if (this.onContact) this.onContact(nx, nz, s);
      }
    }
    const b = this.bounds;
    if (p.x < b.x0 + r) { p.x = b.x0 + r; res = this._edge(1, 0); } else if (p.x > b.x1 - r) { p.x = b.x1 - r; res = this._edge(-1, 0); }
    if (p.z < b.z0 + r) { p.z = b.z0 + r; res = this._edge(0, 1); } else if (p.z > b.z1 - r) { p.z = b.z1 - r; res = this._edge(0, -1); }
    return res;
  }
  _edge(nx, nz) { const r = this._eres || (this._eres = { nx: 0, nz: 0, solid: EDGE, n: 1 }); r.nx = nx; r.nz = nz; if (this.onContact) this.onContact(nx, nz, EDGE); return r; }

  // Is the point inside something solid (taller than `minH` above ground)?
  blocked(x, y, z, pad = 0, camOnly = false) {
    if (y < this.base(x, z)) return true;
    const list = this.cell(x, z);
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.off || s.ghost) continue;
      if (camOnly && !s.cam) continue;
      if (y < s.y0 - pad || y > s.y1 + pad) continue;
      if (s.post) { if (Math.hypot(x - s.x, z - s.z) < s.r + pad) return s; continue; }
      if (this.inside(s, x, z, pad) && (s.shape === 'box' || y <= this.top(s, x, z) + pad)) return s;
    }
    return false;
  }
  // Fraction along the segment that is clear.
  cast(ax, ay, az, bx, by, bz, pad = 0.2, camOnly = true, stepM = 0.4) {
    const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / stepM));
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      if (this.blocked(lerp3(ax, bx, t), lerp3(ay, by, t), lerp3(az, bz, t), pad, camOnly)) return (i - 1) / n;
    }
    return 1;
  }
  clear(ax, az, bx, bz, h = 1.5) {
    const ay = this.base(ax, az) + h, by = this.base(bx, bz) + h;
    return this.cast(ax, ay, az, bx, by, bz, 0, true, 1.5) >= 1;
  }
}
const EMPTY = [];
const EDGE = { edge: true, surf: 'wall' };
const lerp3 = (a, b, t) => a + (b - a) * t;
