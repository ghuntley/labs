// Decides where clutter and decals go. Pure logic over seeded randomness.

// Clusters of points, as litter and growth gather in nature. `at(R)` proposes a centre or null.
export function clusters(R, n, per, spread, at) {
  const out = [];
  for (let i = 0, tries = 0; i < n && tries < n * 6; tries++) {
    const c = at(R); if (!c) continue; i++;
    const k = per[0] + Math.floor(R() * (per[1] - per[0] + 1));
    for (let j = 0; j < k; j++) {
      const a = R() * Math.PI * 2, d = spread * Math.sqrt(R()) * (j ? 1 : 0.2);
      out.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, s: j ? 0.5 + R() * 0.6 : 1 + R() * 0.3, r: R() * Math.PI * 2, v: R(), c: i });
    }
  }
  return out;
}

export function pick(R, table) {
  let total = 0; for (const k in table) total += table[k];
  let u = R() * total; for (const k in table) { u -= table[k]; if (u <= 0) return k; }
  return Object.keys(table)[0];
}

// A coarse map of what stands on a floor, read from the triangles of a set.
export class Floor {
  constructor(x0, z0, x1, z1, cell = 0.25) {
    Object.assign(this, { x0, z0, cell, w: Math.ceil((x1 - x0) / cell), h: Math.ceil((z1 - z0) / cell) });
    this.top = new Float32Array(this.w * this.h);
  }
  idx(x, z) { const i = Math.floor((x - this.x0) / this.cell), j = Math.floor((z - this.z0) / this.cell); return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i; }
  // Marks every triangle that rises above the floor within reach of someone walking.
  fill(pos, index, start = 0, count = index.length - start, k = 1, lo = 0.04, hi = 2.2) {
    for (let t = start; t < start + count; t += 3) {
      let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity, az = Infinity, bz = -Infinity;
      for (let e = 0; e < 3; e++) { const v = index[t + e] * 3, x = pos[v] * k, y = pos[v + 1] * k, z = pos[v + 2] * k; ax = Math.min(ax, x); bx = Math.max(bx, x); ay = Math.min(ay, y); by = Math.max(by, y); az = Math.min(az, z); bz = Math.max(bz, z); }
      if (by < lo * k || ay > hi * k) continue;
      const i0 = Math.max(0, Math.floor((ax - this.x0) / this.cell)), i1 = Math.min(this.w - 1, Math.floor((bx - this.x0) / this.cell));
      const j0 = Math.max(0, Math.floor((az - this.z0) / this.cell)), j1 = Math.min(this.h - 1, Math.floor((bz - this.z0) / this.cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = j * this.w + i; if (by > this.top[c]) this.top[c] = by; }
    }
    return this;
  }
  block(x, z, r) { for (let a = -r; a <= r; a += this.cell) for (let b = -r; b <= r; b += this.cell) { const c = this.idx(x + a, z + b); if (c >= 0) this.top[c] = Math.max(this.top[c], 1); } }
  free(x, z, r = 0) {
    for (let a = -r; a <= r + 1e-6; a += Math.max(this.cell, r / 2 || 1)) for (let b = -r; b <= r + 1e-6; b += Math.max(this.cell, r / 2 || 1)) { const c = this.idx(x + a, z + b); if (c < 0 || this.top[c] > 0) return false; }
    return true;
  }
  // Free spots that lie against something solid, where things get left.
  edges(r = 0.3, reach = 0.8) {
    const out = [];
    for (let j = 0; j < this.h; j += 2) for (let i = 0; i < this.w; i += 2) {
      const x = this.x0 + (i + 0.5) * this.cell, z = this.z0 + (j + 0.5) * this.cell;
      if (this.free(x, z, r) && !this.free(x, z, reach)) out.push({ x, z });
    }
    return out;
  }
}

// Large upright faces of a set that can carry a decal: [{x, y, z, nx, nz, w, h}].
export function walls(pos, index, start, count, k = 1, min = 0.8) {
  const found = new Map();
  for (let t = start; t < start + count; t += 3) {
    const P = [0, 1, 2].map(e => { const v = index[t + e] * 3; return [pos[v] * k, pos[v + 1] * k, pos[v + 2] * k]; });
    const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]);
    let nx = u[1] * w[2] - u[2] * w[1], ny = u[2] * w[0] - u[0] * w[2], nz = u[0] * w[1] - u[1] * w[0]; const l = Math.hypot(nx, ny, nz);
    if (l < min * min * 0.5) continue; nx /= l; ny /= l; nz /= l;
    if (Math.abs(ny) > 0.05) continue;
    const tx = nz, tz = -nx, ss = P.map(p => p[0] * tx + p[2] * tz), ys = P.map(p => p[1]), d = P[0][0] * nx + P[0][2] * nz;
    const s0 = Math.min(...ss), s1 = Math.max(...ss), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (s1 - s0 < min || y1 - y0 < min) continue;
    const key = [nx, nz, d, s0, y0].map(v => Math.round(v * 20)).join();
    const s = (s0 + s1) / 2;
    found.set(key, { x: nx * d + tx * s, y: (y0 + y1) / 2, z: nz * d + tz * s, nx, nz, w: s1 - s0, h: y1 - y0 });
  }
  return [...found.values()];
}

// The middle of each separate glowing fixture among some triangles.
export function fixtures(pos, index, start, count, k = 1, join = 0.6) {
  const out = [];
  for (let t = start; t < start + count; t += 3) {
    let x = 0, y = 0, z = 0; for (let e = 0; e < 3; e++) { const v = index[t + e] * 3; x += pos[v] * k / 3; y += pos[v + 1] * k / 3; z += pos[v + 2] * k / 3; }
    let f = out.find(o => x > o.lo[0] - join && x < o.hi[0] + join && y > o.lo[1] - join && y < o.hi[1] + join && z > o.lo[2] - join && z < o.hi[2] + join);
    if (!f) out.push(f = { lo: [x, y, z], hi: [x, y, z] });
    for (let e = 0; e < 3; e++) { const v = index[t + e] * 3; for (let a = 0; a < 3; a++) { f.lo[a] = Math.min(f.lo[a], pos[v + a] * k); f.hi[a] = Math.max(f.hi[a], pos[v + a] * k); } }
  }
  return out.map(f => ({ x: (f.lo[0] + f.hi[0]) / 2, y: (f.lo[1] + f.hi[1]) / 2, z: (f.lo[2] + f.hi[2]) / 2, w: f.hi[0] - f.lo[0], h: f.hi[1] - f.lo[1], d: f.hi[2] - f.lo[2] }));
}

// The upper surface of some triangles over a rectangle, sampled on a grid: returns (x, z) => height.
export function topOf(pos, index, start, count, x0, z0, x1, z1, cell = 0.25, floor = -Infinity) {
  const w = Math.ceil((x1 - x0) / cell) + 1, h = Math.ceil((z1 - z0) / cell) + 1, H = new Float32Array(w * h).fill(-Infinity);
  for (let t = start; t < start + count; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
    const ax = pos[a], az = pos[a + 2], bx = pos[b] - ax, bz = pos[b + 2] - az, cx = pos[c] - ax, cz = pos[c + 2] - az, det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-9) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + bx, ax + cx) - x0) / cell)), i1 = Math.min(w - 1, Math.floor((Math.max(ax, ax + bx, ax + cx) - x0) / cell));
    const j0 = Math.max(0, Math.ceil((Math.min(az, az + bz, az + cz) - z0) / cell)), j1 = Math.min(h - 1, Math.floor((Math.max(az, az + bz, az + cz) - z0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const px = x0 + i * cell - ax, pz = z0 + j * cell - az, u = (px * cz - pz * cx) / det, v = (bx * pz - bz * px) / det;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const y = pos[a + 1] + u * (pos[b + 1] - pos[a + 1]) + v * (pos[c + 1] - pos[a + 1]);
      if (y > H[j * w + i]) H[j * w + i] = y;
    }
  }
  for (let i = 0; i < H.length; i++) if (H[i] === -Infinity) H[i] = floor;
  return (x, z) => {
    const fx = Math.min(w - 1.001, Math.max(0, (x - x0) / cell)), fz = Math.min(h - 1.001, Math.max(0, (z - z0) / cell)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * w + i;
    return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + w] * (1 - u) + H[k + w + 1] * u) * v;
  };
}
