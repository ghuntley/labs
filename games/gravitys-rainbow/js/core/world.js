// Collision, sight lines and path finding over a set's layout.
import { T } from './tuning.js';
import { clamp } from './util.js';

export class World {
  constructor(L) {
    this.L = L; this.walk = L.walk; this.block = L.block || [];
    this.x0 = Math.min(...this.walk.map(r => r[0])); this.z0 = Math.min(...this.walk.map(r => r[1]));
    this.x1 = Math.max(...this.walk.map(r => r[2])); this.z1 = Math.max(...this.walk.map(r => r[3]));
    this.cell = 0.4; this.grid = null;
  }
  mark(name) {
    const m = this.L.marks[name];
    if (!m) return { x: (this.x0 + this.x1) / 2, y: 0, z: (this.z0 + this.z1) / 2, yaw: 0, missing: true };
    return { x: m[0], y: m[1], z: m[2], yaw: m[3] || 0 };
  }
  inWalk(x, z) { for (const r of this.walk) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3]) return true; return false; }
  free(x, z, r = T.bodyRadiusM) {
    if (!this.inWalk(x, z)) return false;
    if (r > 0 && !(this.inWalk(x + r, z) && this.inWalk(x - r, z) && this.inWalk(x, z + r) && this.inWalk(x, z - r))) return false;
    for (const b of this.block) {
      const dx = x - clamp(x, b[0], b[2]), dz = z - clamp(z, b[1], b[3]);
      if (dx * dx + dz * dz < r * r || (dx === 0 && dz === 0)) return false;
    }
    return true;
  }
  // Moves p by (dx, dz), sliding along whatever is in the way.
  move(p, dx, dz, r = T.bodyRadiusM) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.15));
    for (let i = 0; i < n; i++) {
      const sx = dx / n, sz = dz / n;
      if (this.free(p.x + sx, p.z + sz, r)) { p.x += sx; p.z += sz; continue; }
      if (sx && this.free(p.x + sx, p.z, r)) { p.x += sx; continue; }
      if (sz && this.free(p.x, p.z + sz, r)) { p.z += sz; continue; }
      // ease around corners
      const l = Math.hypot(sx, sz) || 1, k = 0.6 * l;
      for (const s of [1, -1]) { const ox = -sz / l * k * s, oz = sx / l * k * s; if (this.free(p.x + ox + sx, p.z + oz + sz, r) && this.free(p.x + ox, p.z + oz, r)) { p.x += ox; p.z += oz; break; } }
    }
    return p;
  }
  nearest(x, z, r = T.bodyRadiusM) {
    if (this.free(x, z, r)) return { x, z };
    for (let d = 0.2; d < 30; d += 0.2) {
      const n = Math.ceil(d * 12);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (this.free(px, pz, r)) return { x: px, z: pz }; }
    }
    return { x, z };
  }
  // True when nothing tall stands between two points.
  sees(ax, az, bx, bz, h = T.coverM) {
    for (const b of this.block) if ((b[4] ?? 2) >= h && segBox(ax, az, bx, bz, b)) return false;
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
    for (let i = 1; i < n; i++) if (!this.inWalk(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false;
    return true;
  }
  clear(ax, az, bx, bz, r = T.bodyRadiusM) {
    const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.2);
    for (let i = 1; i <= n; i++) if (!this.free(ax + (bx - ax) * i / n, az + (bz - az) * i / n, r)) return false;
    return true;
  }
  build() {
    if (this.grid) return;
    const c = this.cell; this.W = Math.ceil((this.x1 - this.x0) / c); this.H = Math.ceil((this.z1 - this.z0) / c);
    this.grid = new Uint8Array(this.W * this.H);
    for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) this.grid[j * this.W + i] = this.free(this.x0 + (i + 0.5) * c, this.z0 + (j + 0.5) * c, T.bodyRadiusM + 0.02) ? 1 : 0;
  }
  cellAt(x, z) {
    const c = this.cell; let bi = -1, bd = 1e9;
    const ci = clamp(Math.floor((x - this.x0) / c), 0, this.W - 1), cj = clamp(Math.floor((z - this.z0) / c), 0, this.H - 1);
    if (this.grid[cj * this.W + ci]) return cj * this.W + ci;
    for (let R = 1; R < 20 && bi < 0; R++) for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      if (i < 0 || j < 0 || i >= this.W || j >= this.H || !this.grid[j * this.W + i]) continue;
      const d = (i - ci) ** 2 + (j - cj) ** 2; if (d < bd) { bd = d; bi = j * this.W + i; }
    }
    return bi;
  }
  // Waypoints from a to b, or null.
  path(ax, az, bx, bz) {
    const end = this.nearest(bx, bz, T.bodyRadiusM + 0.05);
    if (this.clear(ax, az, end.x, end.z)) return [end];
    this.build();
    const s = this.cellAt(ax, az), g = this.cellAt(end.x, end.z); if (s < 0 || g < 0) return null;
    const W = this.W, N = this.grid.length, cost = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1);
    const heap = [[0, s]]; cost[s] = 0; const gi = g % W, gj = (g / W) | 0;
    const push = e => { heap.push(e); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
    while (heap.length) {
      const [, u] = pop(); if (u === g) break;
      const ui = u % W, uj = (u / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ui + di, j = uj + dj; if (i < 0 || j < 0 || i >= W || j >= this.H) continue;
        const v = j * W + i; if (!this.grid[v]) continue;
        if (di && dj && (!this.grid[uj * W + i] || !this.grid[j * W + ui])) continue;
        const c = cost[u] + (di && dj ? 1.414 : 1); if (c >= cost[v]) continue;
        cost[v] = c; from[v] = u; push([c + Math.hypot(i - gi, j - gj), v]);
      }
    }
    if (cost[g] === Infinity) return null;
    const pts = []; for (let u = g; u !== s && u >= 0; u = from[u]) pts.push({ x: this.x0 + (u % W + 0.5) * this.cell, z: this.z0 + (((u / W) | 0) + 0.5) * this.cell });
    pts.reverse(); pts.push(end);
    const out = []; let cx = ax, cz = az;
    for (let i = 0; i < pts.length; i++) {
      let k = Math.min(pts.length - 1, i + 40); while (k > i && !this.clear(cx, cz, pts[k].x, pts[k].z, T.bodyRadiusM - 0.02)) k--;
      out.push(pts[k]); cx = pts[k].x; cz = pts[k].z; i = k;
    }
    return out;
  }
}

function segBox(ax, az, bx, bz, b) {
  let t0 = 0, t1 = 1; const d = [bx - ax, bz - az], o = [ax, az];
  for (let k = 0; k < 2; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] || o[k] > b[k + 2]) return false; continue; }
    let a = (b[k] - o[k]) / d[k], c = (b[k + 2] - o[k]) / d[k]; if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return false;
  }
  return true;
}
