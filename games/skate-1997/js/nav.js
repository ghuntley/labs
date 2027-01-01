// Coarse walkability grid and A* for computer skaters.
import { BOUNDS } from './city.js';

const CELL = 2;
export class Nav {
  constructor(world) {
    this.w = world;
    this.nx = Math.ceil((BOUNDS.x1 - BOUNDS.x0) / CELL); this.nz = Math.ceil((BOUNDS.z1 - BOUNDS.z0) / CELL);
    const n = this.nx * this.nz;
    this.h = new Float32Array(n); this.cost = new Uint8Array(n); this.ramp = new Array(n).fill(null);
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) {
      const x = BOUNDS.x0 + (i + 0.5) * CELL, z = BOUNDS.z0 + (j + 0.5) * CELL, k = j * this.nx + i;
      const g = world.ground(x, z), b = world.base(x, z);
      this.h[k] = g.y;
      if (g.solid) this.ramp[k] = g.solid;
      let c = g.surf === 'grass' ? 4 : g.surf === 'sand' ? 8 : 1;
      if (g.solid && (g.solid.bldg || g.solid.car || g.y - b > 4 || g.solid.shape === 'quarter')) c = 0;
      else if (world.blocked(x, g.y + 0.9, z, 0.6)) c = 0;
      this.cost[k] = c;
    }
    this.gs = new Float32Array(n); this.from = new Int32Array(n); this.stamp = new Uint32Array(n); this.closed = new Uint32Array(n); this.gen = 0;
  }
  idx(x, z) {
    const i = Math.max(0, Math.min(this.nx - 1, Math.floor((x - BOUNDS.x0) / CELL))), j = Math.max(0, Math.min(this.nz - 1, Math.floor((z - BOUNDS.z0) / CELL)));
    return j * this.nx + i;
  }
  pos(k) { return [BOUNDS.x0 + ((k % this.nx) + 0.5) * CELL, BOUNDS.z0 + (Math.floor(k / this.nx) + 0.5) * CELL]; }
  open(k) {
    if (this.cost[k]) return k;
    const ci = k % this.nx, cj = Math.floor(k / this.nx);
    for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const i = ci + di, j = cj + dj;
      if (i >= 0 && j >= 0 && i < this.nx && j < this.nz && this.cost[j * this.nx + i]) return j * this.nx + i;
    }
    return k;
  }
  ok(x, z) { return this.cost[this.idx(x, z)] > 0; }
  pass(a, b) {
    if (!this.cost[b]) return false;
    const d = this.h[b] - this.h[a];
    if (d < 0.45) return true;
    const A = this.ramp[a], B = this.ramp[b];
    const sloped = s => s && s.shape !== 'box' && s.shape !== 'kicker';
    if (d > 1.6 || !(sloped(A) || sloped(B))) return false;
    // only climb where the surface between the two cells is continuous
    const [ax, az] = this.pos(a), [bx, bz] = this.pos(b);
    let y = this.h[a];
    for (let i = 1; i <= 4; i++) { const t = i / 4, h = this.w.height(ax + (bx - ax) * t, az + (bz - az) * t); if (h - y > 0.4) return false; y = h; }
    return true;
  }

  path(ax, az, bx, bz, limit = 30000) {
    const s = this.open(this.idx(ax, az)), t = this.open(this.idx(bx, bz));
    const nx = this.nx, ti = t % nx, tj = Math.floor(t / nx);
    const gen = ++this.gen, heap = [], gs = this.gs;
    const H = k => { const dx = Math.abs(k % nx - ti), dz = Math.abs(Math.floor(k / nx) - tj); return (Math.max(dx, dz) + 0.414 * Math.min(dx, dz)) * 1.15; };
    const push = (f, k) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= f) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top[1]; };
    gs[s] = 0; this.stamp[s] = gen; this.from[s] = -1; push(H(s), s);
    let best = s, bh = H(s), n = 0;
    while (heap.length && n++ < limit) {
      const k = pop();
      if (this.closed[k] === gen) continue;
      this.closed[k] = gen;
      if (k === t) { best = t; break; }
      const ci = k % nx, cj = (k - ci) / nx;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = ci + di, j = cj + dj;
        if (i < 0 || j < 0 || i >= nx || j >= this.nz) continue;
        const q = j * nx + i;
        if (this.closed[q] === gen || !this.pass(k, q)) continue;
        if (di && dj && (!this.pass(k, k + di) || !this.pass(k, k + dj * nx))) continue;
        const g = gs[k] + (di && dj ? 1.414 : 1) * this.cost[q];
        if (this.stamp[q] !== gen || g < gs[q]) {
          this.stamp[q] = gen; gs[q] = g; this.from[q] = k;
          const h = H(q); if (h < bh) { bh = h; best = q; }
          push(g + h, q);
        }
      }
    }
    const out = [];
    for (let k = best; k >= 0 && k !== s; k = this.from[k]) out.push(this.pos(k));
    out.reverse();
    if (best === t) out.push([bx, bz]);
    return out;
  }
  // Straight walkable line?
  line(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 1.2);
    let prev = this.idx(ax, az);
    for (let i = 1; i <= n; i++) {
      const k = this.idx(ax + (bx - ax) * i / n, az + (bz - az) * i / n);
      if (k !== prev && (!this.pass(prev, k) || this.cost[k] > 1 && this.cost[prev] === 1)) return false;
      prev = k;
    }
    return true;
  }
}
let shared;
export const getNav = w => shared && shared.w === w ? shared : (shared = new Nav(w));
