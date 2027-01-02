// Triangle soup in world space with a uniform grid over XZ. Pure.
// Each triangle belongs to a surface record: {kind, flags, ...}.

export const F = {
  SOLID: 1,     // blocks and supports
  DECAL: 2,     // takes decals
  MOVING: 4,    // part of a prop or toggled node: avoid, never attach
  MARK: 8,      // authored decal, sign or poster lying on a surface
  GLASS: 16,
  SOFT: 32,     // cloth, foliage
  GLOW: 64,
  DOUBLE: 128,
  NOSTAND: 256, // nothing may stand on it
  HIDDEN: 512,  // currently hidden, may appear
  THING: 1024,  // a vehicle, stall or other object standing in the set: never a wall
};

export class Soup {
  constructor(cap = 4096) {
    this.n = 0; this.cap = cap;
    this.P = new Float32Array(cap * 9); this.N = new Float32Array(cap * 3); this.S = new Uint16Array(cap);
    this.surfs = []; this.grid = null;
  }
  surface(s) { this.surfs.push(s); return this.surfs.length - 1; }
  grow() {
    this.cap *= 2;
    const g = (A, k) => { const B = new A.constructor(this.cap * k); B.set(A); return B; };
    this.P = g(this.P, 9); this.N = g(this.N, 3); this.S = g(this.S, 1);
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, s) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (!(l > 1e-9)) return -1;
    if (this.n === this.cap) this.grow();
    const i = this.n++, P = this.P, o = i * 9;
    P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz;
    this.N[i * 3] = nx / l; this.N[i * 3 + 1] = ny / l; this.N[i * 3 + 2] = nz / l; this.S[i] = s;
    return i;
  }
  quad(a, b, c, d, s) { this.tri(...a, ...b, ...c, s); this.tri(...a, ...c, ...d, s); }
  // Outward-facing box, handy for tests and proxies.
  box(x0, y0, z0, x1, y1, z1, s, inward = false) {
    const q = inward ? (a, b, c, d) => this.quad(a, d, c, b, s) : (a, b, c, d) => this.quad(a, b, c, d, s);
    q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    q([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
    q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
    q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]);
    q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]);
    q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
    return this;
  }

  // Build the grid over [x0, z0, x1, z1].
  build(bounds, cell) {
    const P = this.P, n = this.n;
    let [x0, z0, x1, z1] = bounds || [Infinity, Infinity, -Infinity, -Infinity];
    if (!bounds) for (let i = 0; i < n * 9; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
    if (!(x1 > x0)) { x0 = 0; x1 = 1; } if (!(z1 > z0)) { z0 = 0; z1 = 1; }
    cell ||= Math.max(0.5, Math.max(x1 - x0, z1 - z0) / 128);
    const W = Math.max(1, Math.ceil((x1 - x0) / cell)), H = Math.max(1, Math.ceil((z1 - z0) / cell));
    const cnt = new Int32Array(W * H + 1), span = new Int32Array(n * 4), yr = new Float32Array(n * 2);
    const ci = v => Math.min(W - 1, Math.max(0, Math.floor((v - x0) / cell))), cj = v => Math.min(H - 1, Math.max(0, Math.floor((v - z0) / cell)));
    for (let t = 0; t < n; t++) {
      const o = t * 9;
      const a = ci(Math.min(P[o], P[o + 3], P[o + 6])), b = ci(Math.max(P[o], P[o + 3], P[o + 6]));
      const c = cj(Math.min(P[o + 2], P[o + 5], P[o + 8])), d = cj(Math.max(P[o + 2], P[o + 5], P[o + 8]));
      span[t * 4] = a; span[t * 4 + 1] = b; span[t * 4 + 2] = c; span[t * 4 + 3] = d;
      yr[t * 2] = Math.min(P[o + 1], P[o + 4], P[o + 7]); yr[t * 2 + 1] = Math.max(P[o + 1], P[o + 4], P[o + 7]);
      for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) cnt[j * W + i + 1]++;
    }
    for (let i = 0; i < W * H; i++) cnt[i + 1] += cnt[i];
    const list = new Int32Array(cnt[W * H]), fill = cnt.slice(0, W * H);
    for (let t = 0; t < n; t++) for (let j = span[t * 4 + 2]; j <= span[t * 4 + 3]; j++) for (let i = span[t * 4]; i <= span[t * 4 + 1]; i++) list[fill[j * W + i]++] = t;
    this.flags = new Uint16Array(n); for (let t = 0; t < n; t++) this.flags[t] = this.surfs[this.S[t]].flags;
    this.grid = { x0, z0, cell, W, H, start: cnt, list, yr, stamp: new Uint32Array(n), tick: 0 };
    return this;
  }

  // Visit triangles whose cells touch the box.
  each(x0, y0, z0, x1, y1, z1, fn, mask = 0) {
    const G = this.grid, { W, H, cell, start, list, yr, stamp } = G;
    const a = Math.max(0, Math.floor((x0 - G.x0) / cell)), b = Math.min(W - 1, Math.floor((x1 - G.x0) / cell));
    const c = Math.max(0, Math.floor((z0 - G.z0) / cell)), d = Math.min(H - 1, Math.floor((z1 - G.z0) / cell));
    const tick = ++G.tick;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const k = j * W + i;
      for (let e = start[k]; e < start[k + 1]; e++) {
        const t = list[e];
        if (stamp[t] === tick) continue; stamp[t] = tick;
        if (yr[t * 2] > y1 || yr[t * 2 + 1] < y0 || (mask && !(this.flags[t] & mask))) continue;
        fn(t);
      }
    }
  }

  // Height of triangle t above (x, z), or NaN.
  heightAt(t, x, z) {
    const P = this.P, o = t * 9;
    const ax = P[o], az = P[o + 2], bx = P[o + 3] - ax, bz = P[o + 5] - az, cx = P[o + 6] - ax, cz = P[o + 8] - az;
    const det = bx * cz - cx * bz; if (Math.abs(det) < 1e-10) return NaN;
    const px = x - ax, pz = z - az, u = (px * cz - cx * pz) / det, v = (bx * pz - px * bz) / det, e = -1e-5;
    if (u < e || v < e || u + v > 1 - e) return NaN;
    return P[o + 1] + u * (P[o + 4] - P[o + 1]) + v * (P[o + 7] - P[o + 1]);
  }
  // Every crossing of the vertical line at (x, z) between y0 and y1, highest first.
  column(x, z, y0, y1, mask = F.SOLID, out = []) {
    out.length = 0;
    const G = this.grid, i = Math.floor((x - G.x0) / G.cell), j = Math.floor((z - G.z0) / G.cell);
    if (i < 0 || j < 0 || i >= G.W || j >= G.H) return out;
    const k = j * G.W + i;
    for (let e = G.start[k]; e < G.start[k + 1]; e++) {
      const t = G.list[e];
      if (!(this.flags[t] & mask) || G.yr[t * 2] > y1 || G.yr[t * 2 + 1] < y0) continue;
      const y = this.heightAt(t, x, z);
      if (y >= y0 && y <= y1) out.push({ y, t, ny: this.N[t * 3 + 1] });
    }
    return out.sort((a, b) => b.y - a.y);
  }
  // Highest upward surface at or below y.
  below(x, y, z, reach = 3, mask = F.SOLID) {
    const G = this.grid, i = Math.floor((x - G.x0) / G.cell), j = Math.floor((z - G.z0) / G.cell);
    if (i < 0 || j < 0 || i >= G.W || j >= G.H) return null;
    const k = j * G.W + i; let best = y - reach, bt = -1;
    for (let e = G.start[k]; e < G.start[k + 1]; e++) {
      const t = G.list[e], fl = this.flags[t];
      if (!(fl & mask) || G.yr[t * 2] > y || G.yr[t * 2 + 1] < best) continue;
      if (this.N[t * 3 + 1] < 0.3 && !(fl & F.DOUBLE)) continue;
      const h = this.heightAt(t, x, z);
      if (h <= y && h > best) { best = h; bt = t; }
    }
    return bt < 0 ? null : { y: best, t: bt };
  }
  above(x, y, z, reach = 10, mask = F.SOLID) {
    const G = this.grid, i = Math.floor((x - G.x0) / G.cell), j = Math.floor((z - G.z0) / G.cell);
    if (i < 0 || j < 0 || i >= G.W || j >= G.H) return null;
    const k = j * G.W + i; let best = y + reach, bt = -1;
    for (let e = G.start[k]; e < G.start[k + 1]; e++) {
      const t = G.list[e];
      if (!(this.flags[t] & mask) || G.yr[t * 2 + 1] < y || G.yr[t * 2] > best) continue;
      const h = this.heightAt(t, x, z);
      if (h >= y && h < best) { best = h; bt = t; }
    }
    return bt < 0 ? null : { y: best, t: bt };
  }

  hitTri(t, ox, oy, oz, dx, dy, dz, max) {
    const P = this.P, o = t * 9;
    const ax = P[o], ay = P[o + 1], az = P[o + 2];
    const e1x = P[o + 3] - ax, e1y = P[o + 4] - ay, e1z = P[o + 5] - az, e2x = P[o + 6] - ax, e2y = P[o + 7] - ay, e2z = P[o + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) return -1;
    const inv = 1 / det, tx = ox - ax, ty = oy - ay, tz = oz - az;
    const u = (tx * px + ty * py + tz * pz) * inv; if (u < -1e-6 || u > 1 + 1e-6) return -1;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < -1e-6 || u + v > 1 + 1e-6) return -1;
    const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return d >= 0 && d < max ? d : -1;
  }
  // Nearest hit along a normalised ray. Two-sided; the returned normal faces the origin.
  ray(ox, oy, oz, dx, dy, dz, max, mask = F.SOLID) {
    const G = this.grid, { W, H, cell, start, list, yr, stamp } = G;
    let i = Math.floor((ox - G.x0) / cell), j = Math.floor((oz - G.z0) / cell);
    const si = dx > 0 ? 1 : -1, sj = dz > 0 ? 1 : -1;
    const tdx = Math.abs(dx) > 1e-9 ? cell / Math.abs(dx) : Infinity, tdz = Math.abs(dz) > 1e-9 ? cell / Math.abs(dz) : Infinity;
    let tx = tdx === Infinity ? Infinity : ((G.x0 + (i + (si > 0 ? 1 : 0)) * cell) - ox) / dx;
    let tz = tdz === Infinity ? Infinity : ((G.z0 + (j + (sj > 0 ? 1 : 0)) * cell) - oz) / dz;
    const tick = ++G.tick; let best = max, bt = -1, t0 = 0;
    for (let guard = 0; guard < 600; guard++) {
      const t1 = Math.min(tx, tz, best);
      if (i >= 0 && j >= 0 && i < W && j < H) {
        const ya = oy + dy * t0, yb = oy + dy * t1, lo = Math.min(ya, yb) - 1e-4, hi = Math.max(ya, yb) + 1e-4, k = j * W + i;
        for (let e = start[k]; e < start[k + 1]; e++) {
          const t = list[e];
          if (stamp[t] === tick) continue;
          if (yr[t * 2] > hi || yr[t * 2 + 1] < lo) continue;
          stamp[t] = tick;
          if (!(this.flags[t] & mask)) continue;
          const d = this.hitTri(t, ox, oy, oz, dx, dy, dz, best);
          if (d >= 0) { best = d; bt = t; }
        }
      } else if ((i < 0 && si < 0) || (j < 0 && sj < 0) || (i >= W && si > 0) || (j >= H && sj > 0)) break;
      if (bt >= 0 && best <= Math.min(tx, tz)) break;
      if (Math.min(tx, tz) >= max) break;
      if (tx < tz) { t0 = tx; tx += tdx; i += si; } else { t0 = tz; tz += tdz; j += sj; }
    }
    if (bt < 0) return null;
    let nx = this.N[bt * 3], ny = this.N[bt * 3 + 1], nz = this.N[bt * 3 + 2];
    const back = nx * dx + ny * dy + nz * dz > 0; if (back) { nx = -nx; ny = -ny; nz = -nz; }
    return { d: best, t: bt, p: [ox + dx * best, oy + dy * best, oz + dz * best], n: [nx, ny, nz], back, s: this.surfs[this.S[bt]], flags: this.flags[bt] };
  }
  cast(o, d, max, mask) { return this.ray(o[0], o[1], o[2], d[0], d[1], d[2], max, mask); }

  // Does any triangle cross an oriented box? c centre, (ax, az) unit x axis in XZ, h half extents.
  overlaps(cx, cy, cz, ax, az, hx, hy, hz, mask = F.SOLID, filter = null) {
    const ex = Math.abs(ax) * hx + Math.abs(az) * hz, ez = Math.abs(az) * hx + Math.abs(ax) * hz;
    const G = this.grid, { W, H, cell, start, list, yr, stamp } = G, P = this.P;
    const a = Math.max(0, Math.floor((cx - ex - G.x0) / cell)), b = Math.min(W - 1, Math.floor((cx + ex - G.x0) / cell));
    const c = Math.max(0, Math.floor((cz - ez - G.z0) / cell)), d = Math.min(H - 1, Math.floor((cz + ez - G.z0) / cell));
    const tick = ++G.tick, V = _v;
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) {
      const k = j * W + i;
      for (let e = start[k]; e < start[k + 1]; e++) {
        const t = list[e];
        if (stamp[t] === tick) continue; stamp[t] = tick;
        if (!(this.flags[t] & mask) || yr[t * 2] > cy + hy || yr[t * 2 + 1] < cy - hy) continue;
        for (let q = 0; q < 9; q += 3) {
          const x = P[t * 9 + q] - cx, z = P[t * 9 + q + 2] - cz;
          V[q] = x * ax + z * az; V[q + 1] = P[t * 9 + q + 1] - cy; V[q + 2] = -x * az + z * ax;
        }
        if (triBox(V, hx, hy, hz) && (!filter || filter(t))) return t + 1;
      }
    }
    return 0;
  }
  surf(t) { return this.surfs[this.S[t]]; }
}
const _v = new Float64Array(9), _e = new Float64Array(9);

// Separating axis test between a triangle and a box at the origin.
function axis(V, x, y, z, hx, hy, hz) {
  const a = V[0] * x + V[1] * y + V[2] * z, b = V[3] * x + V[4] * y + V[5] * z, c = V[6] * x + V[7] * y + V[8] * z;
  const r = hx * Math.abs(x) + hy * Math.abs(y) + hz * Math.abs(z);
  return Math.min(a, b, c) > r || Math.max(a, b, c) < -r;
}
function triBox(V, hx, hy, hz) {
  if (Math.min(V[0], V[3], V[6]) > hx || Math.max(V[0], V[3], V[6]) < -hx) return false;
  if (Math.min(V[1], V[4], V[7]) > hy || Math.max(V[1], V[4], V[7]) < -hy) return false;
  if (Math.min(V[2], V[5], V[8]) > hz || Math.max(V[2], V[5], V[8]) < -hz) return false;
  const e = _e; for (let i = 0; i < 9; i++) e[i] = V[(i + 3) % 9] - V[i];
  for (let i = 0; i < 9; i += 3) {
    const x = e[i], y = e[i + 1], z = e[i + 2];
    if (axis(V, 0, z, -y, hx, hy, hz) || axis(V, -z, 0, x, hx, hy, hz) || axis(V, y, -x, 0, hx, hy, hz)) return false;
  }
  return !axis(V, e[1] * e[5] - e[2] * e[4], e[2] * e[3] - e[0] * e[5], e[0] * e[4] - e[1] * e[3], hx, hy, hz);
}
