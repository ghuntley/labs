// A coarse record of where a set is solid, so the camera can find a clear view of whoever is speaking.
const SEE_THROUGH = new Set(['glass', 'water', 'add', 'decal', 'propCut', 'cut', 'glow']);

export class Sight {
  // bufs: [{key, p, i}], area: [x0, z0, x1, z1]
  constructor(bufs, [x0, z0, x1, z1], { y0 = 0.2, y1 = 3.4, cell = 0.2 } = {}) {
    while (((x1 - x0) * (z1 - z0)) / (cell * cell) > 90000) cell *= 1.25;
    this.c = cell; this.x0 = x0; this.y0 = y0; this.z0 = z0;
    this.nx = Math.ceil((x1 - x0) / cell); this.ny = Math.ceil((y1 - y0) / cell); this.nz = Math.ceil((z1 - z0) / cell);
    this.g = new Uint8Array(this.nx * this.ny * this.nz);
    const { nx, ny, nz, g } = this, k = 1 / cell;
    for (const b of bufs) {
      if (SEE_THROUGH.has(b.key)) continue;
      const P = b.p, I = b.i;
      for (let t = 0; t < I.length; t += 3) {
        const a = I[t] * 3, c = I[t + 1] * 3, d = I[t + 2] * 3;
        const ax = (P[a] - x0) * k, ay = (P[a + 1] - y0) * k, az = (P[a + 2] - z0) * k;
        const bx = (P[c] - x0) * k - ax, by = (P[c + 1] - y0) * k - ay, bz = (P[c + 2] - z0) * k - az;
        const cx = (P[d] - x0) * k - ax, cy = (P[d + 1] - y0) * k - ay, cz = (P[d + 2] - z0) * k - az;
        if (ay + Math.max(0, by, cy) < 0 || ay + Math.min(0, by, cy) >= ny) continue;
        if (ax + Math.max(0, bx, cx) < 0 || ax + Math.min(0, bx, cx) >= nx || az + Math.max(0, bz, cz) < 0 || az + Math.min(0, bz, cz) >= nz) continue;
        const len = Math.max(Math.hypot(bx, by, bz), Math.hypot(cx, cy, cz), Math.hypot(bx - cx, by - cy, bz - cz));
        if (len > 400) continue;
        const n = Math.max(1, Math.ceil(len * 1.5));
        for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
          const u = i / n, v = j / n, X = Math.floor(ax + bx * u + cx * v), Y = Math.floor(ay + by * u + cy * v), Z = Math.floor(az + bz * u + cz * v);
          if (X >= 0 && X < nx && Y >= 0 && Y < ny && Z >= 0 && Z < nz) g[(Y * nz + Z) * nx + X] = 1;
        }
      }
    }
  }
  solid(x, y, z) {
    const X = Math.floor((x - this.x0) / this.c), Y = Math.floor((y - this.y0) / this.c), Z = Math.floor((z - this.z0) / this.c);
    return X >= 0 && X < this.nx && Y >= 0 && Y < this.ny && Z >= 0 && Z < this.nz && this.g[(Y * this.nz + Z) * this.nx + X] === 1;
  }
  // How far the view runs clear from a toward b, ignoring the first `skip` metres.
  clear(ax, ay, az, bx, by, bz, skip = 0.35) {
    const dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz), st = this.c * 0.6;
    for (let s = skip; s <= len + st * 0.5; s += st) { const u = Math.min(1, s / len); if (this.solid(ax + dx * u, ay + dy * u, az + dz * u)) return s; }
    return len;
  }
}
