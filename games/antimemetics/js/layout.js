// The walkable shape of a set: floor zones, obstacles, named marks and pathfinding.
import { clamp } from './util.js';

export class Layout {
  constructor(id = '') {
    this.id = id; this.zones = []; this.solids = []; this.spots = {}; this.paths = {}; this.cams = {}; this.cast = {}; this.extras = [];
    this.scale = 1; this.speed = 1; this.camDist = 1; this.surface = 'hard'; this.amb = 'room'; this.grid = null;
  }
  // Walkable rectangle. With `y1` it ramps from y0 at the low edge to y1 at the high edge along `axis`.
  zone(x0, z0, x1, z1, y0 = 0, y1 = y0, axis = 'z', o = {}) {
    const z = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y0, y1, axis, ...o };
    this.zones.push(z); this.grid = null; return z;
  }
  solid(x, z, w, d, a = 0, h = 2) { const s = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), h, r: Math.hypot(w, d) / 2 }; this.solids.push(s); this.grid = null; return s; }
  // A named mark. `y` is the height of the thing looked at above the floor.
  spot(name, x, z, o = {}) { const s = { name, x, z, y: 1.2, ...o }; if (s.fy === undefined) s.fy = this.ground(x, z); this.spots[name] = s; return s; }
  mark(name, x, z, a = 0, o = {}) { return this.spot(name, x, z, { a, y: 1.5, ...o }); }

  zoneAt(x, z, m = 0) { for (const q of this.zones) if (x >= q.x0 - m && x <= q.x1 + m && z >= q.z0 - m && z <= q.z1 + m) return q; return null; }
  heightIn(q, x, z) {
    if (q.fn) return q.fn(x, z);
    if (q.y0 === q.y1) return q.y0;
    const t = q.axis === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0);
    return q.y0 + (q.y1 - q.y0) * clamp(t, 0, 1);
  }
  ground(x, z) {
    const q = this.zoneAt(x, z) || this.nearest(x, z);
    return q ? this.heightIn(q, clamp(x, q.x0, q.x1), clamp(z, q.z0, q.z1)) : 0;
  }
  nearest(x, z) {
    let best = null, bd = Infinity;
    for (const q of this.zones) { const d = Math.hypot(clamp(x, q.x0, q.x1) - x, clamp(z, q.z0, q.z1) - z); if (d < bd) { bd = d; best = q; } }
    return best;
  }
  inside(x, z, r = 0) {
    if (!this.zoneAt(x, z)) return false;
    return r <= 0 || (!!this.zoneAt(x + r, z) && !!this.zoneAt(x - r, z) && !!this.zoneAt(x, z + r) && !!this.zoneAt(x, z - r));
  }
  hit(x, z, r) {
    for (const s of this.solids) {
      if (s.off) continue;
      const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) > s.r + r || Math.abs(dz) > s.r + r) continue;
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
      const ox = lx - clamp(lx, -s.hw, s.hw), oz = lz - clamp(lz, -s.hd, s.hd);
      if (ox * ox + oz * oz < r * r) return s;
    }
    return null;
  }
  free(x, z, r = 0.3 * this.scale) { return this.inside(x, z, r * 0.8) && !this.hit(x, z, r); }

  // Move a body, sliding along walls and obstacles.
  move(p, dx, dz, r = 0.3 * this.scale) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.8)));
    for (let i = 0; i < n; i++) {
      let x = p.x + dx / n, z = p.z + dz / n;
      const m = r * 0.8;
      if (!this.inside(x, z, m)) {
        if (this.inside(x, p.z, m)) z = p.z; else if (this.inside(p.x, z, m)) x = p.x;
        else if (!this.inside(p.x, p.z, m)) { const q = this.nearest(x, z); if (q) { x = clamp(x, q.x0 + m, q.x1 - m); z = clamp(z, q.z0 + m, q.z1 - m); } }
        else { x = p.x; z = p.z; }
      }
      for (const s of this.solids) {
        if (s.off) continue;
        const ox = x - s.x, oz = z - s.z; if (Math.abs(ox) > s.r + r || Math.abs(oz) > s.r + r) continue;
        let lx = ox * s.c - oz * s.s, lz = ox * s.s + oz * s.c;
        const cx = clamp(lx, -s.hw, s.hw), cz = clamp(lz, -s.hd, s.hd), ex = lx - cx, ez = lz - cz, d = Math.hypot(ex, ez);
        if (d >= r) continue;
        if (d > 1e-5) { lx = cx + ex / d * r; lz = cz + ez / d * r; }
        else if (s.hw - Math.abs(lx) < s.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (s.hw + r); else lz = Math.sign(lz || 1) * (s.hd + r);
        const nx = s.x + lx * s.c + lz * s.s, nz = s.z - lx * s.s + lz * s.c;
        if (this.inside(nx, nz, m)) { x = nx; z = nz; } else { x = p.x; z = p.z; }
      }
      p.x = x; p.z = z;
    }
    p.y = this.ground(p.x, p.z);
    return p;
  }

  // ---------------------------------------------------------------- navigation
  nav() {
    if (this.grid) return this.grid;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const q of this.zones) { x0 = Math.min(x0, q.x0); z0 = Math.min(z0, q.z0); x1 = Math.max(x1, q.x1); z1 = Math.max(z1, q.z1); }
    const cell = Math.max(0.35 * this.scale, Math.sqrt((x1 - x0) * (z1 - z0) / 30000));
    const W = Math.ceil((x1 - x0) / cell), H = Math.ceil((z1 - z0) / cell), ok = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) ok[j * W + i] = this.free(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, 0.32 * this.scale) ? 1 : 0;
    return this.grid = { x0, z0, cell, W, H, ok };
  }
  cellNear(x, z, max = 12) {
    const g = this.nav(), ci = clamp(Math.floor((x - g.x0) / g.cell), 0, g.W - 1), cj = clamp(Math.floor((z - g.z0) / g.cell), 0, g.H - 1);
    if (g.ok[cj * g.W + ci]) return cj * g.W + ci;
    let best = -1, bd = Infinity;
    for (let r = 1; r <= max; r++) {
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (i < 0 || j < 0 || i >= g.W || j >= g.H || !g.ok[j * g.W + i]) continue;
        const d = Math.hypot(g.x0 + (i + 0.5) * g.cell - x, g.z0 + (j + 0.5) * g.cell - z);
        if (d < bd) { bd = d; best = j * g.W + i; }
      }
      if (best >= 0 && r * g.cell > bd) break;
    }
    return best;
  }
  cellPos(c) { const g = this.nav(); return { x: g.x0 + (c % g.W + 0.5) * g.cell, z: g.z0 + (Math.floor(c / g.W) + 0.5) * g.cell }; }
  // Nearest place a body can stand.
  stand(x, z) {
    if (this.free(x, z)) return { x, z };
    const c = this.cellNear(x, z, 40); return c < 0 ? { x, z } : this.cellPos(c);
  }
  clear(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (0.25 * this.scale));
    for (let i = 1; i <= n; i++) if (!this.free(ax + (bx - ax) * i / n, az + (bz - az) * i / n, 0.28 * this.scale)) return false;
    return true;
  }
  path(ax, az, bx, bz) {
    const end = this.stand(bx, bz);
    if (this.clear(ax, az, end.x, end.z)) return [end];
    const g = this.nav(), s = this.cellNear(ax, az), e = this.cellNear(end.x, end.z, 40);
    if (s < 0 || e < 0) return [end];
    const W = g.W, N = W * g.H, cost = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), heap = [[0, s]];
    const ei = e % W, ej = (e / W) | 0; cost[s] = 0;
    const push = (f, c) => { heap.push([f, c]); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
    const done = new Uint8Array(N);
    while (heap.length) {
      const c = pop()[1]; if (c === e) break; if (done[c]) continue; done[c] = 1;
      const ci = c % W, cj = (c / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= W || j >= g.H) continue;
        const n = j * W + i; if (!g.ok[n] || done[n]) continue;
        if (di && dj && (!g.ok[cj * W + i] || !g.ok[j * W + ci])) continue;
        const nc = cost[c] + (di && dj ? 1.414 : 1);
        if (nc < cost[n]) { cost[n] = nc; from[n] = c; push(nc + Math.hypot(i - ei, j - ej), n); }
      }
    }
    if (from[e] < 0 && s !== e) return [end];
    const cells = []; for (let c = e; c !== s && c >= 0; c = from[c]) cells.push(this.cellPos(c));
    cells.reverse(); cells.push(end);
    const out = []; let cur = { x: ax, z: az }, i = 0;
    while (i < cells.length) {
      let j = cells.length - 1;
      while (j > i && !this.clear(cur.x, cur.z, cells[j].x, cells[j].z)) j = j - i > 8 ? Math.max(i, j - Math.ceil((j - i) / 3)) : j - 1;
      out.push(cur = cells[j]); i = j + 1;
    }
    return out;
  }
}
