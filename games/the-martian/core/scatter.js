// Procedural placement of loose objects. Pure logic over a top-down height grid.
import { rng } from './util.js';

// Highest surface per cell over a rectangle.
export class HeightGrid {
  constructor(x0, z0, w, d, cell) {
    this.x0 = x0; this.z0 = z0; this.cell = cell; this.nx = Math.max(1, Math.ceil(w / cell)); this.nz = Math.max(1, Math.ceil(d / cell));
    this.h = new Float32Array(this.nx * this.nz).fill(-Infinity);
  }
  at(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.nz ? -Infinity : this.h[j * this.nx + i]; }
  // Rasterises one triangle given as [x, y, z] corners.
  tri(a, b, c) {
    const { x0, z0, cell, nx, nz, h } = this;
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((Math.max(a[0], b[0], c[0]) - x0) / cell));
    const j0 = Math.max(0, Math.floor((Math.min(a[2], b[2], c[2]) - z0) / cell)), j1 = Math.min(nz - 1, Math.floor((Math.max(a[2], b[2], c[2]) - z0) / cell));
    const det = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    for (const p of [a, b, c]) { const i = Math.floor((p[0] - x0) / cell), j = Math.floor((p[2] - z0) / cell); if (i >= 0 && j >= 0 && i < nx && j < nz && p[1] > h[j * nx + i]) h[j * nx + i] = p[1]; }
    if (Math.abs(det) < 1e-12) return;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
      const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / det, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / det, w = 1 - u - v;
      if (u < -0.01 || v < -0.01 || w < -0.01) continue;
      const y = u * a[1] + v * b[1] + w * c[1]; if (y > h[j * nx + i]) h[j * nx + i] = y;
    }
  }
  // Height of a level patch of radius r, or null when the ground there is uneven or missing.
  level(x, z, r, tol = 0.02) {
    const y = this.at(x, z); if (!Number.isFinite(y)) return null;
    const n = Math.max(1, Math.ceil(r / this.cell));
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      if (i * i + j * j > n * n + 1) continue;
      if (!(Math.abs(this.at(x + i * this.cell, z + j * this.cell) - y) <= tol)) return null;
    }
    return y;
  }
}

// Picks up to `count` spots for items [{name, r}] on level ground between heights lo and hi.
export function scatterOn(grid, items, count, seed, { lo = -Infinity, hi = Infinity, gap = 0.03, ok = () => true, tries = 30 } = {}) {
  const R = rng(seed), out = [];
  for (let k = 0; k < count; k++) {
    const it = items[(R() * items.length) | 0];
    for (let t = 0; t < tries; t++) {
      const x = grid.x0 + R() * grid.nx * grid.cell, z = grid.z0 + R() * grid.nz * grid.cell, yaw = R() * Math.PI * 2;
      const y = grid.at(x, z); if (y < lo || y > hi || !Number.isFinite(y)) continue;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + it.r + gap) || !ok(x, z, it.r)) continue;
      if (grid.level(x, z, it.r) === null) continue;
      out.push({ name: it.name, r: it.r, x, y, z, yaw }); break;
    }
  }
  return out;
}

// Separable box blur, run twice for a soft falloff.
export function soften(src, nx, nz, r) {
  let a = Float32Array.from(src), b = new Float32Array(a.length);
  const pass = (s, d, n, m, si, sj) => {
    for (let j = 0; j < m; j++) {
      let acc = 0; const at = (i) => s[j * sj + Math.min(n - 1, Math.max(0, i)) * si];
      for (let i = -r; i <= r; i++) acc += at(i);
      for (let i = 0; i < n; i++) { d[j * sj + i * si] = acc / (2 * r + 1); acc += at(i + r + 1) - at(i - r); }
    }
  };
  for (let k = 0; k < 2; k++) { pass(a, b, nx, nz, 1, nx); pass(b, a, nz, nx, nx, 1); }
  return a;
}
