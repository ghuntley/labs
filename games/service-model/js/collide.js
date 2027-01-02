// Walkable ground, obstacles and path finding. One floor height per point.
import { T } from './tuning.js';

const CELL = 8;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);

export class Ground {
  constructor() {
    this.terrain = () => 0;
    this.floors = []; this.solids = []; this.grid = new Map(); this.fgrid = new Map();
    this.areas = []; // walkable rectangles; empty = anywhere
    this.stamp = 0;
  }
  insert(grid, o, x0, z0, x1, z1) {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++) for (let j = Math.floor(z0 / CELL); j <= Math.floor(z1 / CELL); j++) {
      const k = key(i, j); let c = grid.get(k); if (!c) grid.set(k, c = []); c.push(o);
    }
  }
  // A floor slab. With `axis` ('x' or 'z') it ramps from y at the low edge to y1 at the high edge.
  floor(x0, z0, x1, z1, y, y1 = y, axis = null) {
    const f = { x0, z0, x1, z1, y, y1, axis, i: this.floors.length }; this.floors.push(f); this.insert(this.fgrid, f, x0, z0, x1, z1); return f;
  }
  floorAt(x, z) {
    const c = this.fgrid.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (c) for (let i = c.length - 1; i >= 0; i--) { const f = c[i]; if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) return f; }
    return null;
  }
  height(x, z) {
    const f = this.floorAt(x, z);
    return !f ? this.terrain(x, z) : !f.axis ? f.y : f.y + (f.y1 - f.y) * (f.axis === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0));
  }
  // oriented box centred at x,z with half extents hw (local x) and hd (local z)
  box(x, z, hw, hd, ry = 0, top = 1e9, tag = null) {
    const c = Math.cos(ry), s = Math.sin(ry), ex = Math.abs(c) * hw + Math.abs(s) * hd, ez = Math.abs(s) * hw + Math.abs(c) * hd;
    const o = { x, z, hw, hd, c, s, top, tag, on: true, x0: x - ex, x1: x + ex, z0: z - ez, z1: z + ez };
    this.solids.push(o); this.insert(this.grid, o, o.x0, o.z0, o.x1, o.z1); return o;
  }
  rect(x0, z0, x1, z1, top, tag) { return this.box((x0 + x1) / 2, (z0 + z1) / 2, Math.abs(x1 - x0) / 2, Math.abs(z1 - z0) / 2, 0, top, tag); }
  circle(x, z, r, top = 1e9, tag = null) {
    const o = { x, z, r, top, tag, on: true, x0: x - r, x1: x + r, z0: z - r, z1: z + r };
    this.solids.push(o); this.insert(this.grid, o, o.x0, o.z0, o.x1, o.z1); return o;
  }
  near(x, z, r, out = []) {
    out.length = 0; const st = ++this.stamp;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const c = this.grid.get(key(i, j)); if (!c) continue;
      for (const o of c) if (o.on && o.st !== st && o.x1 > x - r && o.x0 < x + r && o.z1 > z - r && o.z0 < z + r) { o.st = st; out.push(o); }
    }
    return out;
  }
  // signed distance from a point to an obstacle, writing the push direction
  static gap(o, x, z, n) {
    const dx = x - o.x, dz = z - o.z;
    if (o.r !== undefined) { const d = Math.hypot(dx, dz) || 1e-6; if (n) { n[0] = dx / d; n[1] = dz / d; } return d - o.r; }
    // local = R^-1 * d ; local x axis in world is (c, -s)
    const lx = dx * o.c - dz * o.s, lz = dx * o.s + dz * o.c;
    const qx = Math.abs(lx) - o.hw, qz = Math.abs(lz) - o.hd;
    let nx, nz, d;
    if (qx > 0 || qz > 0) { const ax = Math.max(qx, 0), az = Math.max(qz, 0); d = Math.hypot(ax, az); nx = ax / d * Math.sign(lx); nz = az / d * Math.sign(lz); }
    else if (qx > qz) { d = qx; nx = Math.sign(lx) || 1; nz = 0; } else { d = qz; nx = 0; nz = Math.sign(lz) || 1; }
    if (n) { n[0] = nx * o.c + nz * o.s; n[1] = -nx * o.s + nz * o.c; }
    return d;
  }
  inside(x, z) {
    if (!this.areas.length) return true;
    for (const a of this.areas) if (x >= a[0] && x <= a[2] && z >= a[1] && z <= a[3]) return true;
    return false;
  }
  blocked(x, z, r = T.bodyRadiusM) {
    if (!this.inside(x, z)) return true;
    const L = this.near(x, z, r, TMP);
    for (const o of L) if (Ground.gap(o, x, z) < r) return true;
    return false;
  }
  // Move a body by dx,dz, sliding along obstacles. Returns true if anything stopped it.
  move(b, dx, dz, r = T.bodyRadiusM) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.8)));
    let hit = false;
    for (let s = 0; s < steps; s++) {
      const ox = b.x, oz = b.z, oy = this.height(ox, oz);
      let x = ox + dx / steps, z = oz + dz / steps;
      for (let it = 0; it < 2; it++) {
        const L = this.near(x, z, r, TMP);
        for (const o of L) { const g = Ground.gap(o, x, z, NRM); if (g < r) { x += NRM[0] * (r - g); z += NRM[1] * (r - g); hit = true; } }
      }
      const ok = (px, pz) => this.inside(px, pz) && Math.abs(this.height(px, pz) - oy) <= T.stepUpM + Math.hypot(px - ox, pz - oz) * 1.2;
      if (!ok(x, z)) {
        hit = true;
        if (ok(x, oz) && !this.blocked(x, oz, r * 0.9)) z = oz; else if (ok(ox, z) && !this.blocked(ox, z, r * 0.9)) x = ox; else { x = ox; z = oz; }
      }
      b.x = x; b.z = z;
    }
    b.y = this.height(b.x, b.z);
    return hit;
  }
  // fraction of the segment from a to b that is clear of tall obstacles (for the camera)
  // `all` counts furniture the follow camera ignores
  clear(ax, ay, az, bx, by, bz, r = 0.25, all = false) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(2, Math.ceil(L / 0.2));
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
      if (y < this.height(x, z) + 0.2) return Math.max(0, (i - 1) / n);
      for (const o of this.near(x, z, r, TMP)) if ((all || o.cam !== false) && o.top > y && Ground.gap(o, x, z) < r) return Math.max(0, (i - 1) / n);
    }
    return 1;
  }
  // nearest free point to x,z
  free(x, z, r = T.bodyRadiusM + 0.05) {
    if (!this.blocked(x, z, r)) return [x, z];
    for (let d = 0.4; d < 12; d += 0.4) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (!this.blocked(px, pz, r)) return [px, pz]; }
    return [x, z];
  }
  walkable(ax, az, bx, bz, r = T.bodyRadiusM) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 0.3)); let py = this.height(ax, az);
    for (let i = 1; i <= n; i++) {
      const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n, y = this.height(x, z);
      if (this.blocked(x, z, r) || Math.abs(y - py) > T.stepUpM + (L / n) * 1.2) return false; py = y;
    }
    return true;
  }
  // A* over a lazily sampled grid. Returns waypoints or null.
  path(ax, az, bx, bz, o = {}) {
    const r = o.r ?? T.bodyRadiusM;
    if (this.walkable(ax, az, bx, bz, r * 0.9)) return [[bx, bz]];
    const S = o.cell || (Math.hypot(bx - ax, bz - az) > 120 ? 1.5 : 0.6), cache = (this.nav ||= new Map());
    let C = cache.get(S); if (!C) cache.set(S, C = new Map());
    const cellAt = (i, j) => {
      const k = key(i, j); let v = C.get(k);
      if (v === undefined) { const x = i * S, z = j * S; v = this.blocked(x, z, r * 0.85) ? null : this.height(x, z); C.set(k, v); }
      return v;
    };
    const snap = (x, z) => {
      const ci = Math.round(x / S), cj = Math.round(z / S);
      for (let d = 0; d < 8; d++) { let best = null, bd = 1e9; for (let i = -d; i <= d; i++) for (let j = -d; j <= d; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== d || cellAt(ci + i, cj + j) === null) continue; const q = Math.hypot((ci + i) * S - x, (cj + j) * S - z); if (q < bd) { bd = q; best = [ci + i, cj + j]; } } if (best) return best; }
      return null;
    };
    const A = snap(ax, az), B = snap(bx, bz); if (!A || !B) return null;
    const G = new Map(), P = new Map(), heap = [], done = new Set();
    const push = (f, i, j) => { heap.push([f, i, j]); let c = heap.length - 1; while (c) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let c = 0; for (;;) { let m = c; const a = c * 2 + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return t; };
    const H = (i, j) => Math.hypot(i - B[0], j - B[1]);
    G.set(key(A[0], A[1]), 0); push(H(A[0], A[1]), A[0], A[1]);
    const lim = o.limit || 60000, climb = T.stepUpM + S * 1.2; let n = 0, found = false;
    while (heap.length && n++ < lim) {
      const [, i, j] = pop(), k = key(i, j); if (done.has(k)) continue; done.add(k);
      if (i === B[0] && j === B[1]) { found = true; break; }
      const g = G.get(k), y = cellAt(i, j);
      for (let d = 0; d < 8; d++) {
        const di = DI[d], dj = DJ[d], ni = i + di, nj = j + dj, ny = cellAt(ni, nj);
        if (ny === null || Math.abs(ny - y) > climb) continue;
        if (di && dj && (cellAt(i + di, j) === null || cellAt(i, j + dj) === null)) continue;
        const nk = key(ni, nj), ng = g + (di && dj ? 1.414 : 1);
        if (ng < (G.get(nk) ?? 1e9)) { G.set(nk, ng); P.set(nk, [i, j]); push(ng + H(ni, nj) * 1.15, ni, nj); }
      }
    }
    if (!found) return null;
    const pts = []; let c = B;
    while (c) { pts.push([c[0] * S, c[1] * S]); c = P.get(key(c[0], c[1])); }
    pts.reverse();
    if (!this.blocked(bx, bz, r * 0.9)) pts.push([bx, bz]);
    // string pulling
    const out = []; let cur = [ax, az], i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 60);
      while (j > i && !this.walkable(cur[0], cur[1], pts[j][0], pts[j][1], r * 0.8)) j -= Math.max(1, (j - i) >> 3);
      out.push(pts[j]); cur = pts[j]; i = j + 1;
    }
    return out;
  }
  toggle(tag, on) { let ch = false; for (const o of this.solids) if (o.tag === tag && o.on !== on) { o.on = on; ch = true; } if (ch) this.nav = null; }
}
const TMP = [], NRM = [0, 0], DI = [1, -1, 0, 0, 1, 1, -1, -1], DJ = [0, 0, 1, -1, 1, -1, 1, -1];
