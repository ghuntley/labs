// A coarse grid of the set's triangles in world space, for asking what touches an edge and
// where the floor is. Pure functions.

export class Space {
  constructor(cell = 1, box = null) { this.cell = cell; this.box = box; this.levels = [0.25, 1, 8, 64].map(k => ({ cell: cell * k, cells: new Map() })); this.big = []; this.floors = new Map(); this.n = 0; this.T = new Float32Array(9 * 4096); this.own = new Int32Array(4096); this.stamp = new Uint32Array(4096); this.tick = 1; this.N = new Float32Array(3 * 4096); }

  key(x, y, z) { return ((x + 2048) & 4095) * 16777216 + ((y + 2048) & 4095) * 4096 + ((z + 2048) & 4095); }

  // Adds world-space triangles. `owner` tags them so a query can tell meshes apart.
  add(P, I, owner) {
    const nt = (I.length / 3) | 0;
    if (this.n + nt > this.own.length) {
      let c = this.own.length * 2; while (c < this.n + nt) c *= 2;
      const g = (a, k) => { const b = new a.constructor(c * k); b.set(a); return b; };
      this.T = g(this.T, 9); this.N = g(this.N, 3); this.own = g(this.own, 1); this.stamp = g(this.stamp, 1);
    }
    const T = this.T;
    for (let t = 0; t < nt; t++) {
      const i = this.n, o = i * 9;
      for (let k = 0; k < 3; k++) { const p = I[t * 3 + k] * 3; T[o + k * 3] = P[p]; T[o + k * 3 + 1] = P[p + 1]; T[o + k * 3 + 2] = P[p + 2]; }
      const ux = T[o + 3] - T[o], uy = T[o + 4] - T[o + 1], uz = T[o + 5] - T[o + 2], vx = T[o + 6] - T[o], vy = T[o + 7] - T[o + 1], vz = T[o + 8] - T[o + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (l < 2e-5) continue; // specks under 0.1 cm2
      this.N[i * 3] = nx / l; this.N[i * 3 + 1] = ny / l; this.N[i * 3 + 2] = nz / l; this.own[i] = owner; this.n++;
      const lx = Math.min(T[o], T[o + 3], T[o + 6]), hx = Math.max(T[o], T[o + 3], T[o + 6]), ly = Math.min(T[o + 1], T[o + 4], T[o + 7]), hy = Math.max(T[o + 1], T[o + 4], T[o + 7]), lz = Math.min(T[o + 2], T[o + 5], T[o + 8]), hz = Math.max(T[o + 2], T[o + 5], T[o + 8]);
      const B = this.box; if (B && (hx < B[0] || lx > B[3] || hy < B[1] || ly > B[4] || hz < B[2] || lz > B[5])) { this.n--; continue; }
      let placed = false;
      for (let v = 0; v < 4 && !placed; v++) {
        const L = this.levels[v], k1 = 1 / L.cell;
        const x0 = Math.floor(lx * k1), x1 = Math.floor(hx * k1), y0 = Math.floor(ly * k1), y1 = Math.floor(hy * k1), z0 = Math.floor(lz * k1), z1 = Math.floor(hz * k1);
        if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > (v ? 48 : 8)) continue;
        placed = true;
        for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) {
          const k = this.key(x, y, z); let c = L.cells.get(k); if (!c) L.cells.set(k, (c = [])); c.push(i);
        }
      }
      if (!placed) this.big.push(i);
    }
  }

  // Distance along a ray to the first triangle, or -1. `this.hit` is that triangle.
  ray(ox, oy, oz, dx, dy, dz, max, filter, any) {
    const ex = ox + dx * max, ey = oy + dy * max, ez = oz + dz * max;
    let best = max, hit = -1; const tick = ++this.tick, T = this.T;
    const test = i => {
      if (this.stamp[i] === tick) return; this.stamp[i] = tick;
      if (filter && !filter(i)) return;
      const o = i * 9, ax = T[o], ay = T[o + 1], az = T[o + 2];
      const ux = T[o + 3] - ax, uy = T[o + 4] - ay, uz = T[o + 5] - az, vx = T[o + 6] - ax, vy = T[o + 7] - ay, vz = T[o + 8] - az;
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
      if (det > -1e-12 && det < 1e-12) return;
      const f = 1 / det, sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * px + sy * py + sz * pz) * f;
      if (u < -1e-4 || u > 1.0001) return;
      const qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, v = (dx * qx + dy * qy + dz * qz) * f;
      if (v < -1e-4 || u + v > 1.0001) return;
      const t = (vx * qx + vy * qy + vz * qz) * f;
      if (t >= 0 && t < best) { best = t; hit = i; return any; }
    };
    scan: for (let v = 0; v < 4; v++) {
      const L = this.levels[v]; if (!L.cells.size) continue;
      const inv = 1 / L.cell;
      const x0 = Math.floor(Math.min(ox, ex) * inv), x1 = Math.floor(Math.max(ox, ex) * inv), y0 = Math.floor(Math.min(oy, ey) * inv), y1 = Math.floor(Math.max(oy, ey) * inv), z0 = Math.floor(Math.min(oz, ez) * inv), z1 = Math.floor(Math.max(oz, ez) * inv);
      if (dy < -0.99) { // straight down: stop at the first cell row that answers
        for (let y = y1; y >= y0; y--) { const c = L.cells.get(this.key(x0, y, z0)); if (c) for (let j = 0; j < c.length; j++) test(c[j]); if (hit >= 0 && oy - best > y * L.cell) break; }
        continue;
      }
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) { const c = L.cells.get(this.key(x, y, z)); if (c) for (let j = 0; j < c.length; j++) if (test(c[j])) break scan; }
    }
    if (!(any && hit >= 0)) for (let j = 0; j < this.big.length; j++) test(this.big[j]);
    this.hit = hit;
    return hit >= 0 ? best : -1;
  }

  // Height of the nearest upward-facing surface below a point.
  floor(x, y, z, max = 12) {
    const k = this.key(Math.round(x * 4), Math.round(y * 4), Math.round(z * 4));
    let f = this.floors.get(k);
    if (f === undefined) { const t = this.ray(x, y, z, 0, -1, 0, max, this.upF ||= i => Math.abs(this.N[i * 3 + 1]) > 0.7); f = t < 0 ? NaN : y - t; this.floors.set(k, f); }
    return f;
  }
  any(ox, oy, oz, dx, dy, dz, max) { return this.ray(ox, oy, oz, dx, dy, dz, max, null, true) >= 0; }

  // True when any triangle enters the oriented box centred at c with unit axes u, v, w and half sizes.
  overlaps(cx, cy, cz, u, v, w, hu, hv, hw) {
    const ex = Math.abs(u[0]) * hu + Math.abs(v[0]) * hv + Math.abs(w[0]) * hw, ey = Math.abs(u[1]) * hu + Math.abs(v[1]) * hv + Math.abs(w[1]) * hw, ez = Math.abs(u[2]) * hu + Math.abs(v[2]) * hv + Math.abs(w[2]) * hw;
    const T = this.T, tick = ++this.tick, P = this._p || (this._p = new Float64Array(9)), Q = this._q || (this._q = new Float64Array(48)), Q2 = this._q2 || (this._q2 = new Float64Array(48));
    const H = [hu, hv, hw];
    const clip = (src, n, dst, ax, lim, sg) => {
      let m = 0;
      for (let i = 0; i < n; i++) {
        const a = i * 3, b = ((i + 1) % n) * 3, da = lim - sg * src[a + ax], db = lim - sg * src[b + ax];
        if (da >= 0) { dst[m * 3] = src[a]; dst[m * 3 + 1] = src[a + 1]; dst[m * 3 + 2] = src[a + 2]; m++; }
        if ((da >= 0) !== (db >= 0)) { const t = da / (da - db); for (let k = 0; k < 3; k++) dst[m * 3 + k] = src[a + k] + (src[b + k] - src[a + k]) * t; m++; }
      }
      return m;
    };
    const test = i => {
      if (this.stamp[i] === tick) return false; this.stamp[i] = tick;
      const o = i * 9;
      for (let k = 0; k < 3; k++) {
        const x = T[o + k * 3] - cx, y = T[o + k * 3 + 1] - cy, z = T[o + k * 3 + 2] - cz;
        P[k * 3] = x * u[0] + y * u[1] + z * u[2]; P[k * 3 + 1] = x * v[0] + y * v[1] + z * v[2]; P[k * 3 + 2] = x * w[0] + y * w[1] + z * w[2];
      }
      for (let a = 0; a < 3; a++) { const h = H[a]; if ((P[a] > h && P[a + 3] > h && P[a + 6] > h) || (P[a] < -h && P[a + 3] < -h && P[a + 6] < -h)) return false; }
      let n = 3, s = P, d = Q;
      for (let a = 0; a < 3; a++) for (const sg of [1, -1]) { n = clip(s, n, d, a, H[a], sg); if (n < 3) return false; s = d; d = d === Q ? Q2 : Q; }
      return true;
    };
    for (let l = 0; l < 4; l++) {
      const L = this.levels[l]; if (!L.cells.size) continue;
      const inv = 1 / L.cell;
      if (l === 0 && hu > 0.3) {
        // walk along long boxes instead of sweeping their bounds
        const steps = Math.ceil((hu * 2) / 0.4), seen = new Set();
        for (let s = 0; s <= steps; s++) {
          const t = -hu + (2 * hu * s) / steps, px = cx + u[0] * t, py = cy + u[1] * t, pz = cz + u[2] * t, rr = 0.2 + hv + hw;
          for (let x = Math.floor((px - rr) * inv); x <= Math.floor((px + rr) * inv); x++) for (let y = Math.floor((py - rr) * inv); y <= Math.floor((py + rr) * inv); y++) for (let z = Math.floor((pz - rr) * inv); z <= Math.floor((pz + rr) * inv); z++) {
            const k = this.key(x, y, z); if (seen.has(k)) continue; seen.add(k);
            const c = L.cells.get(k); if (c) for (let j = 0; j < c.length; j++) if (test(c[j])) return true;
          }
        }
        continue;
      }
      for (let x = Math.floor((cx - ex) * inv); x <= Math.floor((cx + ex) * inv); x++) for (let y = Math.floor((cy - ey) * inv); y <= Math.floor((cy + ey) * inv); y++) for (let z = Math.floor((cz - ez) * inv); z <= Math.floor((cz + ez) * inv); z++) {
        const c = L.cells.get(this.key(x, y, z)); if (c) for (let j = 0; j < c.length; j++) if (test(c[j])) return true;
      }
    }
    for (let j = 0; j < this.big.length; j++) if (test(this.big[j])) return true;
    return false;
  }

  // True when other geometry touches or continues past a convex edge between faces n1 and n2.
  touches(ax, ay, az, bx, by, bz, n1x, n1y, n1z, n2x, n2y, n2z, depth) {
    const L = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(2, Math.min(5, Math.ceil(L / 1.5) + 1));
    const r = Math.max(0.03, depth * 2.5);
    // outward in-plane directions
    const d = n1x * n2x + n1y * n2y + n1z * n2z;
    let o1x = n2x - n1x * d, o1y = n2y - n1y * d, o1z = n2z - n1z * d; let l = Math.hypot(o1x, o1y, o1z) || 1; o1x /= l; o1y /= l; o1z /= l;
    let o2x = n1x - n2x * d, o2y = n1y - n2y * d, o2z = n1z - n2z * d; l = Math.hypot(o2x, o2y, o2z) || 1; o2x /= l; o2y /= l; o2z /= l;
    // Anything lying on or standing in front of either face along the whole edge, decals included.
    const al = [(bx - ax) / L, (by - ay) / L, (bz - az) / L], mx = (ax + bx) / 2, my = (ay + by) / 2, mz = (az + bz) / 2;
    const hl = Math.max(0.005, L / 2 - 0.01), gap = 0.0008, hd = r / 2, off = gap + hd, back = r * 0.25;
    if (this.overlaps(mx + n1x * off - o1x * back, my + n1y * off - o1y * back, mz + n1z * off - o1z * back, al, [o1x, o1y, o1z], [n1x, n1y, n1z], hl, r * 0.75, hd)) return true;
    if (this.overlaps(mx + n2x * off - o2x * back, my + n2y * off - o2y * back, mz + n2z * off - o2z * back, al, [o2x, o2y, o2z], [n2x, n2y, n2z], hl, r * 0.75, hd)) return true;
    for (let i = 0; i < n; i++) {
      const s = 0.04 + (0.92 * i) / (n - 1), x = ax + (bx - ax) * s, y = ay + (by - ay) * s, z = az + (bz - az) * s;
      // a surface carrying on past the edge in the plane of either face
      const h = r * 0.6;
      if (this.any(x + o1x * h + n1x * h, y + o1y * h + n1y * h, z + o1z * h + n1z * h, -n1x, -n1y, -n1z, h * 2)) return true;
      if (this.any(x + o2x * h + n2x * h, y + o2y * h + n2y * h, z + o2z * h + n2z * h, -n2x, -n2y, -n2z, h * 2)) return true;
    }
    return false;
  }
}
