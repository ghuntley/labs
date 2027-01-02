// Collision and path finding on a set's floor plan. Pure, so tests can run it.
import { clamp } from './util.js';

export function inside(c, x, z, pad = 0) {
  const dx = x - c.x, dz = z - c.z;
  if (c.r !== undefined) return dx * dx + dz * dz < (c.r + pad) ** 2;
  return Math.abs(dx * c.c - dz * c.s) < c.hw + pad && Math.abs(dx * c.s + dz * c.c) < c.hd + pad;
}
export function free(set, x, z, pad = 0.5) {
  const B = set.bounds;
  if (x < B.x0 + pad || x > B.x1 - pad || z < B.z0 + pad || z > B.z1 - pad) return false;
  for (const c of set.cols) if (inside(c, x, z, pad)) return false;
  return true;
}
// Push a circle out of the colliders and keep it in bounds.
export function collide(set, p, rad = 0.35) {
  for (let pass = 0; pass < 2; pass++) for (const c of set.cols) {
    const dx = p.x - c.x, dz = p.z - c.z;
    if (c.r !== undefined) {
      const d = Math.hypot(dx, dz), m = c.r + rad;
      if (d < m) { if (d > 1e-5) { p.x = c.x + dx / d * m; p.z = c.z + dz / d * m; } else p.x += m; }
    } else {
      let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const ex = c.hw + rad - Math.abs(lx), ez = c.hd + rad - Math.abs(lz);
      if (ex > 0 && ez > 0) {
        if (ex < ez) lx += Math.sign(lx || 1) * ex; else lz += Math.sign(lz || 1) * ez;
        p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c;
      }
    }
  }
  const B = set.bounds; p.x = clamp(p.x, B.x0 + rad, B.x1 - rad); p.z = clamp(p.z, B.z0 + rad, B.z1 - rad);
  return p;
}
export function blocked(set, ax, az, bx, bz, pad = 0, all = false) {
  const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4);
  for (let i = 1; i < n; i++) {
    const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n;
    for (const c of set.cols) if ((all || !c.low) && inside(c, x, z, pad)) return true;
  }
  return false;
}

// Occupancy grid flooded from the spawn point.
export class Nav {
  constructor(set, cell = 0.5, pad = 0.4) {
    const B = this.B = set.bounds; this.set = set; this.cell = cell;
    this.w = Math.max(1, Math.ceil((B.x1 - B.x0) / cell)); this.h = Math.max(1, Math.ceil((B.z1 - B.z0) / cell));
    const N = this.w * this.h; this.ok = new Uint8Array(N); this.reach = new Uint8Array(N);
    for (let j = 0; j < this.h; j++) for (let i = 0; i < this.w; i++) this.ok[j * this.w + i] = free(set, this.cx(i), this.cz(j), pad) ? 1 : 0;
    let s = this.nearest(set.spawn.x, set.spawn.z, this.ok);
    if (s < 0) { this.ok.fill(1); s = this.idx(set.spawn.x, set.spawn.z); }
    this.start = s; this.cells = [];
    const q = [s]; this.reach[s] = 1;
    while (q.length) {
      const k = q.pop(); this.cells.push(k);
      const i = k % this.w, j = (k / this.w) | 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= this.w || y >= this.h) continue;
        const n = y * this.w + x; if (this.ok[n] && !this.reach[n]) { this.reach[n] = 1; q.push(n); }
      }
    }
    this.cells.sort((a, b) => a - b);
  }
  cx(i) { return this.B.x0 + (i + 0.5) * this.cell; }
  cz(j) { return this.B.z0 + (j + 0.5) * this.cell; }
  idx(x, z) { return clamp(Math.floor((z - this.B.z0) / this.cell), 0, this.h - 1) * this.w + clamp(Math.floor((x - this.B.x0) / this.cell), 0, this.w - 1); }
  pt(k) { return { x: this.cx(k % this.w), z: this.cz((k / this.w) | 0) }; }
  nearest(x, z, mask = this.reach) {
    const k = this.idx(x, z); if (mask[k]) return k;
    const ci = k % this.w, cj = (k / this.w) | 0;
    for (let r = 1; r < Math.max(this.w, this.h); r++) {
      let best = -1, bd = 1e9;
      for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
        if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r || i < 0 || j < 0 || i >= this.w || j >= this.h) continue;
        const n = j * this.w + i; if (mask[n]) { const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < bd) { bd = d; best = n; } }
      }
      if (best >= 0) return best;
    }
    return -1;
  }
  snap(x, z) { const k = this.idx(x, z); return this.reach[k] && free(this.set, x, z, 0.35) ? { x, z } : this.pt(this.nearest(x, z)); }
  // n well-spread reachable points
  spread(n, r, { from = this.set.spawn, margin = 1, avoid = [], maxD = 16, filter } = {}) {
    let pool = this.cells.map(k => this.pt(k)).filter(p => free(this.set, p.x, p.z, margin) && (!filter || filter(p)));
    if (pool.length < n * 4) pool = this.cells.map(k => this.pt(k)).filter(p => !filter || filter(p));
    if (!pool.length) pool = this.cells.map(k => this.pt(k));
    const pts = [];
    for (let i = 0; i < n; i++) {
      let best = pool[0], bs = -1;
      for (let t = 0; t < 60; t++) {
        const p = pool[Math.floor(r() * pool.length)];
        let d = Math.min(maxD, Math.hypot(p.x - from.x, p.z - from.z));
        for (const q of pts) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z));
        for (const q of avoid) d = Math.min(d, Math.hypot(p.x - q.x, p.z - q.z) * 1.5);
        if (d > bs) { bs = d; best = p; }
      }
      pts.push({ x: best.x, z: best.z });
    }
    return pts;
  }
  clear(a, b) { return !blocked(this.set, a.x, a.z, b.x, b.z, 0.3, true); }
  // A* over the grid, then string-pulled
  path(a, b) {
    if (this.clear(a, b)) return [{ x: b.x, z: b.z }];
    const s = this.nearest(a.x, a.z), g = this.nearest(b.x, b.z), w = this.w, N = this.ok.length;
    const G = new Float32Array(N).fill(1e9), from = new Int32Array(N).fill(-1), done = new Uint8Array(N);
    const gi = g % w, gj = (g / w) | 0, heap = [];
    const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i; const l = 2 * i + 1, r = l + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
    G[s] = 0; push(0, s);
    while (heap.length) {
      const k = pop(); if (k === g) break; if (done[k]) continue; done[k] = 1;
      const i = k % w, j = (k / w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const x = i + di, y = j + dj; if (x < 0 || y < 0 || x >= w || y >= this.h) continue;
        const n = y * w + x; if (!this.reach[n] || (di && dj && (!this.reach[j * w + x] || !this.reach[y * w + i]))) continue;
        const c = G[k] + (di && dj ? 1.414 : 1);
        if (c < G[n]) { G[n] = c; from[n] = k; push(c + Math.hypot(x - gi, y - gj), n); }
      }
    }
    const raw = []; for (let k = g; k >= 0 && k !== s; k = from[k]) raw.push(this.pt(k));
    raw.reverse(); if (!raw.length) return [{ x: b.x, z: b.z }];
    if (free(this.set, b.x, b.z, 0.35)) raw.push({ x: b.x, z: b.z });
    const out = []; let cur = a, i = 0;
    while (i < raw.length) {
      let j = Math.min(raw.length - 1, i + 40); while (j > i && !this.clear(cur, raw[j])) j--;
      out.push(raw[j]); cur = raw[j]; i = j + 1;
    }
    return out;
  }
}
