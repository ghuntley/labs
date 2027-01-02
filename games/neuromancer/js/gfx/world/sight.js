// Lines of sight through the solid geometry of a set, so that cameras keep clear of walls and furniture.
// Triangles are binned into columns the first time a line is tested.

const SOLID = new Set(['opaque', 'unlit', 'cut']);

export class Sight {
  constructor(meshes, cell = 1) {
    this.src = meshes.filter(m => SOLID.has(m.userData.kind) && m.geometry?.index);
    this.cell = cell; this.grid = null;
  }
  build() {
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const m of this.src) { const b = m.geometry.boundingBox; lo[0] = Math.min(lo[0], b.min.x); lo[1] = Math.min(lo[1], b.min.z); hi[0] = Math.max(hi[0], b.max.x); hi[1] = Math.max(hi[1], b.max.z); }
    if (!this.src.length) { lo = [0, 0]; hi = [1, 1]; }
    let c = this.cell; while (((hi[0] - lo[0]) / c) * ((hi[1] - lo[1]) / c) > 40000) c *= 1.5;
    this.c = c; this.x0 = lo[0]; this.z0 = lo[1];
    const nx = this.nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / c)), nz = this.nz = Math.max(1, Math.ceil((hi[1] - lo[1]) / c));
    const count = new Uint32Array(nx * nz + 1);
    const each = f => {
      this.src.forEach((m, mi) => {
        const P = m.geometry.attributes.position.array, I = m.geometry.index.array;
        for (let i = 0; i < I.length; i += 3) {
          const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3;
          const ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], dx = P[d], dz = P[d + 2];
          const x0 = Math.min(ax, bx, dx), x1 = Math.max(ax, bx, dx), z0 = Math.min(az, bz, dz), z1 = Math.max(az, bz, dz);
          // crumbs smaller than a fist never hide a face
          if (x1 - x0 < 0.06 && z1 - z0 < 0.06 && Math.max(P[a + 1], P[b + 1], P[d + 1]) - Math.min(P[a + 1], P[b + 1], P[d + 1]) < 0.06) continue;
          const i0 = Math.min(nx - 1, ((x0 - this.x0) / c) | 0), i1 = Math.min(nx - 1, ((x1 - this.x0) / c) | 0), j0 = Math.min(nz - 1, ((z0 - this.z0) / c) | 0), j1 = Math.min(nz - 1, ((z1 - this.z0) / c) | 0);
          for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) f(j * nx + k, mi, i);
        }
      });
    };
    each(k => count[k + 1]++);
    for (let k = 0; k < nx * nz; k++) count[k + 1] += count[k];
    const list = new Uint32Array(count[nx * nz]), fill = count.slice(0, nx * nz);
    each((k, mi, i) => { list[fill[k]++] = mi * 0x4000000 + i; });
    this.start = count; this.grid = list;
    this.P = this.src.map(m => m.geometry.attributes.position.array); this.I = this.src.map(m => m.geometry.index.array);
  }
  // Fraction of the way from a to b at which something solid is first met; 1 when the way is clear.
  cast(ax, ay, az, bx, by, bz) {
    if (!this.grid) this.build();
    const dx = bx - ax, dy = by - ay, dz = bz - az, c = this.c;
    let best = 1;
    // walk the columns the segment crosses
    let i = Math.floor((ax - this.x0) / c), j = Math.floor((az - this.z0) / c);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const ti = dx ? c / Math.abs(dx) : Infinity, tj = dz ? c / Math.abs(dz) : Infinity;
    let ni = dx ? ((this.x0 + (i + (si > 0 ? 1 : 0)) * c) - ax) / dx : Infinity, nj = dz ? ((this.z0 + (j + (sj > 0 ? 1 : 0)) * c) - az) / dz : Infinity;
    for (let n = 0; n < 400; n++) {
      if (i >= 0 && j >= 0 && i < this.nx && j < this.nz) {
        const k = j * this.nx + i;
        for (let q = this.start[k], e = this.start[k + 1]; q < e; q++) {
          const v = this.grid[q], mi = v >>> 26, t = v & 0x3ffffff;
          if (!this.src[mi].visible) continue;
          const P = this.P[mi], I = this.I[mi], A = I[t] * 3, B = I[t + 1] * 3, C = I[t + 2] * 3;
          const px = P[A], py = P[A + 1], pz = P[A + 2];
          const e1x = P[B] - px, e1y = P[B + 1] - py, e1z = P[B + 2] - pz, e2x = P[C] - px, e2y = P[C + 1] - py, e2z = P[C + 2] - pz;
          const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
          if (det > -1e-9 && det < 1e-9) continue;
          const f = 1 / det, sx = ax - px, sy = ay - py, sz = az - pz, u = f * (sx * hx + sy * hy + sz * hz);
          if (u < 0 || u > 1) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = f * (dx * qx + dy * qy + dz * qz);
          if (w < 0 || u + w > 1) continue;
          const s = f * (e2x * qx + e2y * qy + e2z * qz);
          if (s > 0 && s < best) best = s;
        }
      }
      const next = Math.min(ni, nj);
      if (next >= best) break;
      if (ni < nj) { i += si; ni += ti; } else { j += sj; nj += tj; }
    }
    return best;
  }
}
