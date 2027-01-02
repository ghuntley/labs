// A coarse voxel copy of a place and a solver that traces light through it into a grid of probes.
// Pure arithmetic, so it can be tested without a renderer.

export const STRIDE = 16;
export const SOLID = 1, SHELL = 2, LEAF = 4, GLOW = 8;

export class Voxels {
  constructor(lo, hi, cell) {
    this.lo = lo; this.cell = cell; this.inv = 1 / cell;
    this.n = [0, 1, 2].map(i => Math.max(2, Math.ceil((hi[i] - lo[i]) / cell)));
    const [nx, ny, nz] = this.n, N = this.N = nx * ny * nz;
    this.sx = 1; this.sy = nx; this.sz = nx * ny;
    this.kind = new Uint8Array(N); this.alb = new Float32Array(N * 3); this.cnt = new Uint16Array(N); this.emit = new Float32Array(N * 3);
    this.nrm = new Float32Array(N * 3);
  }
  at(x, y, z) {
    const i = Math.floor((x - this.lo[0]) * this.inv), j = Math.floor((y - this.lo[1]) * this.inv), k = Math.floor((z - this.lo[2]) * this.inv), n = this.n;
    return i < 0 || j < 0 || k < 0 || i >= n[0] || j >= n[1] || k >= n[2] ? -1 : i + j * this.sy + k * this.sz;
  }
  put(x, y, z, c, kind, e) {
    const i = this.at(x, y, z); if (i < 0) return;
    const o = i * 3;
    if (kind & GLOW) { this.emit[o] = Math.max(this.emit[o], e[0]); this.emit[o + 1] = Math.max(this.emit[o + 1], e[1]); this.emit[o + 2] = Math.max(this.emit[o + 2], e[2]); this.kind[i] |= GLOW; return; }
    this.kind[i] |= kind;
    if (this.cnt[i] < 60000) { this.alb[o] += c[0]; this.alb[o + 1] += c[1]; this.alb[o + 2] += c[2]; this.cnt[i]++; }
  }
  // Splat a triangle. Large ones are clipped to the grid first.
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, c, kind, e) {
    const lo = this.lo, s = this.cell, hx = lo[0] + this.n[0] * s, hy = lo[1] + this.n[1] * s, hz = lo[2] + this.n[2] * s;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    if (x1 < lo[0] || y1 < lo[1] || z1 < lo[2] || x0 > hx || y0 > hy || z0 > hz) return;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    const len = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cx - bx, cy - by, cz - bz));
    if (len < s * 0.7) { this.put((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, c, kind, e); return; }
    if (len > s * 24) { // walk the cells of the clipped box and test them against the plane
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const nl = Math.hypot(nx, ny, nz); if (nl < 1e-12) return;
      nx /= nl; ny /= nl; nz /= nl; const d = nx * ax + ny * ay + nz * az, r = s * 0.5 * (Math.abs(nx) + Math.abs(ny) + Math.abs(nz));
      const E = [[ax, ay, az, ux, uy, uz], [bx, by, bz, cx - bx, cy - by, cz - bz], [cx, cy, cz, ax - cx, ay - cy, az - cz]].map(([px, py, pz, ex, ey, ez]) => {
        let mx = ny * ez - nz * ey, my = nz * ex - nx * ez, mz = nx * ey - ny * ex; const l = Math.hypot(mx, my, mz) || 1; mx /= l; my /= l; mz /= l; return [mx, my, mz, mx * px + my * py + mz * pz];
      });
      const I = (v, a) => Math.max(0, Math.min(this.n[a] - 1, Math.floor((v - lo[a]) * this.inv)));
      const i0 = I(x0, 0), i1 = I(x1, 0), j0 = I(y0, 1), j1 = I(y1, 1), k0 = I(z0, 2), k1 = I(z1, 2);
      for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = lo[0] + (i + 0.5) * s, py = lo[1] + (j + 0.5) * s, pz = lo[2] + (k + 0.5) * s;
        if (Math.abs(nx * px + ny * py + nz * pz - d) > r) continue;
        let ok = true; for (const m of E) if (m[0] * px + m[1] * py + m[2] * pz - m[3] < -s * 0.5) { ok = false; break; }
        if (ok) this.put(px, py, pz, c, kind, e);
      }
      return;
    }
    const m = Math.ceil(len / (s * 0.6));
    for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const a = i / m, b = j / m; this.put(ax + ux * a + vx * b, ay + uy * a + vy * b, az + uz * a + vz * b, c, kind, e); }
  }
  finish() {
    const [nx, ny, nz] = this.n, K = this.kind, A = this.alb;
    for (let i = 0; i < this.N; i++) if (this.cnt[i]) { const w = 1 / this.cnt[i]; A[i * 3] *= w; A[i * 3 + 1] *= w; A[i * 3 + 2] *= w; }
    // outward normals from the empty neighbours
    const full = i => (K[i] & (SOLID | SHELL)) ? 1 : 0;
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const o = i + j * nx + k * this.sz; if (!full(o)) continue;
      let x = 0, y = 0, z = 0;
      for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        const I = i + a, J = j + b, L = k + c; if (I < 0 || J < 0 || L < 0 || I >= nx || J >= ny || L >= nz) continue;
        if (!full(I + J * nx + L * this.sz)) { x += a; y += b; z += c; }
      }
      const l = Math.hypot(x, y, z); if (l > 0) { this.nrm[o * 3] = x / l; this.nrm[o * 3 + 1] = y / l; this.nrm[o * 3 + 2] = z / l; }
    }
    let top = 0; for (let i = 0; i < this.N; i++) if (K[i]) { const j = ((i % this.sz) / nx) | 0; if (j > top) top = j; }
    this.top = top; return this;
  }
  // March a ray. Returns the cell hit or -1; `this.t` is the distance and `this.pass` the share let through by leaves.
  // `skip` is a mask of kinds the ray ignores. `glow` stops at glowing cells too.
  cast(x, y, z, dx, dy, dz, max, skip = 0, glow = false) {
    const nx = this.n[0], ny = this.n[1], nz = this.n[2], sz = this.sz, top = this.top ?? ny, inv = this.inv, K = this.kind, mask = (SOLID | SHELL | (glow ? GLOW : 0)) & ~skip;
    const px = (x - this.lo[0]) * inv, py = (y - this.lo[1]) * inv, pz = (z - this.lo[2]) * inv;
    let i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    this.pass = 1; this.t = max;
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return -1;
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const ddx = Math.abs(1 / (dx || 1e-9)), ddy = Math.abs(1 / (dy || 1e-9)), ddz = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - px : px - i) * ddx, ty = (dy > 0 ? j + 1 - py : py - j) * ddy, tz = (dz > 0 ? k + 1 - pz : pz - k) * ddz;
    const lim = max * inv; let t = 0, o = i + j * nx + k * sz, pass = 1;
    const leaf = !(skip & LEAF), lk = this.leafK ?? 0.8;
    if (sj > 0 && j > top) return -1;
    for (;;) {
      if (tx < ty && tx < tz) { t = tx; tx += ddx; i += si; o += si; if (i < 0 || i >= nx) break; }
      else if (ty < tz) { t = ty; ty += ddy; j += sj; o += sj * nx; if (j < 0 || j >= ny || (sj > 0 && j > top)) break; }
      else { t = tz; tz += ddz; k += sk; o += sk * sz; if (k < 0 || k >= nz) break; }
      if (t > lim) { t = lim; break; }
      const c = K[o]; if (!c) continue;
      if (c & mask) { this.t = t * this.cell; this.pass = pass; return o; }
      if (leaf && (c & LEAF)) { pass *= lk; if (pass < 0.08) { this.t = t * this.cell; this.pass = 0; return o; } }
    }
    this.t = Math.min(t, lim) * this.cell; this.pass = pass; return -1;
  }
  centre(o, out) { const nx = this.n[0], k = (o / this.sz) | 0, r = o - k * this.sz, j = (r / nx) | 0, i = r - j * nx; out[0] = this.lo[0] + (i + 0.5) * this.cell; out[1] = this.lo[1] + (j + 0.5) * this.cell; out[2] = this.lo[2] + (k + 0.5) * this.cell; return out; }
}

// three's falloff for point lights.
export function falloff(d, range, decay = 1.5) { let f = 1 / Math.max(d ** decay, 0.01); if (range > 0) { const w = Math.max(0, Math.min(1, 1 - (d / range) ** 4)); f *= w * w; } return f; }

function sphere(n) {
  const D = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; D[i * 3] = Math.cos(a) * r; D[i * 3 + 1] = y; D[i * 3 + 2] = Math.sin(a) * r; }
  return D;
}

/**
 * Solve irradiance at a grid of probes.
 * S: { sky(dx,dy,dz,out) radiance from outside, sun: {d, c} | null, sunSkip, lamps: [{p, c, range, direct}],
 *      fill: [r,g,b] radiance every surface is assumed to give off before bouncing, reach, rays, bounces, lampK, bounceK, glowK }
 * Returns { n, lo, hi, data, valid }.
 */
export function solve(V, { n, lo, hi }, S) {
  const [nx, ny, nz] = n, P = nx * ny * nz, R = S.rays || 64, D = sphere(R), reach = S.reach || 30;
  const data = new Float32Array(P * STRIDE), valid = new Uint8Array(P), pos = new Float32Array(P * 3);
  const cell = [0, 1, 2].map(i => (hi[i] - lo[i]) / n[i]);
  const lamps = S.lamps || [], sun = S.sun, tmp = [0, 0, 0], c3 = [0, 0, 0];
  const solid = o => o >= 0 && (V.kind[o] & (SOLID | SHELL));

  // direct light arriving on each surface cell, found when first needed
  const lit = new Float32Array(V.N * 3), done = new Uint8Array(V.N);
  const direct = o => {
    if (done[o]) return; done[o] = 1;
    V.centre(o, c3); let ax = V.nrm[o * 3], ay = V.nrm[o * 3 + 1], az = V.nrm[o * 3 + 2]; const flat = !ax && !ay && !az;
    const ox = c3[0] + ax * V.cell, oy = c3[1] + ay * V.cell, oz = c3[2] + az * V.cell;
    let r = 0, g = 0, b = 0;
    if (sun) {
      const nd = flat ? 0.5 : ax * sun.d[0] + ay * sun.d[1] + az * sun.d[2];
      if (nd > 0 && V.cast(ox, oy, oz, sun.d[0], sun.d[1], sun.d[2], 400, S.sunSkip || 0) < 0) { const k = nd * V.pass; r += sun.c[0] * k; g += sun.c[1] * k; b += sun.c[2] * k; }
    }
    for (const l of lamps) {
      let dx = l.p[0] - ox, dy = l.p[1] - oy, dz = l.p[2] - oz; const d = Math.hypot(dx, dy, dz); if (d > l.range || d < 1e-3) continue;
      dx /= d; dy /= d; dz /= d; const nd = flat ? 0.6 : Math.max(0, ax * dx + ay * dy + az * dz) * 0.8 + 0.2 * (ax * dx + ay * dy + az * dz > -0.3 ? 1 : 0);
      if (nd <= 0) continue;
      if (d > V.cell * 2 && V.cast(ox, oy, oz, dx, dy, dz, d - V.cell * 1.5) >= 0) continue;
      const k = nd * falloff(Math.max(d, 0.5), l.range, l.decay) * (l.bounce ?? 1); r += l.c[0] * k; g += l.c[1] * k; b += l.c[2] * k;
    }
    lit[o * 3] = r; lit[o * 3 + 1] = g; lit[o * 3 + 2] = b;
  };

  // place probes, nudging buried ones into the open
  for (let k = 0, p = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, p++) {
    let x = lo[0] + (i + 0.5) * cell[0], y = lo[1] + (j + 0.5) * cell[1], z = lo[2] + (k + 0.5) * cell[2];
    if (S.floor) { const f = S.floor(x, z) + V.cell * 1.5; if (y < f) { if (f - y < cell[1] * 1.2) y = f; else { pos.set([x, y, z], p * 3); continue; } } }
    let ok = !solid(V.at(x, y, z)) && V.at(x, y, z) >= 0;
    if (!ok) for (const [a, b, c] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, 2, 0]]) {
      const X = x + a * V.cell * 1.2, Y = y + b * V.cell * 1.2, Z = z + c * V.cell * 1.2, o = V.at(X, Y, Z);
      if (o >= 0 && !solid(o)) { x = X; y = Y; z = Z; ok = true; break; }
    }
    pos[p * 3] = x; pos[p * 3 + 1] = y; pos[p * 3 + 2] = z; valid[p] = ok ? 1 : 0;
  }

  // trace once and remember what each ray met
  const hit = new Int32Array(P * R).fill(-1), dist = new Float32Array(P * R), thru = new Float32Array(P * R);
  const rot = new Float32Array(P * 2);
  for (let p = 0; p < P; p++) {
    if (!valid[p]) continue;
    const a = (p * 0.618034) % 1 * 6.2832, ca = Math.cos(a), sa = Math.sin(a); rot[p * 2] = ca; rot[p * 2 + 1] = sa;
    const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2]; let open = 0;
    for (let r = 0; r < R; r++) {
      const dx = D[r * 3] * ca - D[r * 3 + 2] * sa, dy = D[r * 3 + 1], dz = D[r * 3] * sa + D[r * 3 + 2] * ca, q = p * R + r;
      const o = V.cast(x, y, z, dx, dy, dz, reach, 0, true); hit[q] = o; dist[q] = V.t; thru[q] = V.pass;
      if (o >= 0 && solid(o)) direct(o);
      open += o < 0 ? V.pass : Math.min(1, V.t / (S.aoR || 3)) * V.pass;
    }
    data[p * STRIDE + 13] = open / R;
    let sv = 1;
    if (sun) { sv = 0; for (let s = 0; s < 4; s++) { const jx = (s & 1 ? 0.3 : -0.3) * cell[0], jz = (s & 2 ? 0.3 : -0.3) * cell[2]; if (V.cast(x + jx, y, z + jz, sun.d[0], sun.d[1], sun.d[2], 400, S.sunSkip || 0) < 0) sv += V.pass / 4; } }
    data[p * STRIDE + 12] = sv;
  }

  // lamps seen from each probe
  const lampE = new Float32Array(P * 12);
  for (let p = 0; p < P; p++) {
    if (!valid[p]) continue;
    const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2]; let all = 0, seen = 0;
    for (const l of lamps) {
      let dx = l.p[0] - x, dy = l.p[1] - y, dz = l.p[2] - z; const d = Math.hypot(dx, dy, dz) || 1e-3; if (d > l.range) continue;
      dx /= d; dy /= d; dz /= d; const f = falloff(Math.max(d, 0.6), l.range, l.decay), w = f * (l.c[0] + l.c[1] + l.c[2]);
      const vis = d < V.cell * 2 || V.cast(x, y, z, dx, dy, dz, d - V.cell * 1.5) < 0 ? 1 : 0;
      all += w; seen += w * vis;
      const k = f * vis * (l.direct || 0); if (!k) continue;
      for (let c = 0; c < 3; c++) { const e = l.c[c] * k * 0.25; lampE[p * 12 + c] += e; lampE[p * 12 + 3 + c] += e * 2 * dx; lampE[p * 12 + 6 + c] += e * 2 * dy; lampE[p * 12 + 9 + c] += e * 2 * dz; }
    }
    data[p * STRIDE + 14] = all > 1e-6 ? seen / all : 1; data[p * STRIDE + 15] = 1;
  }

  const prev = new Float32Array(P * 12), bk = (S.bounceK ?? 1) / Math.PI, gk = S.glowK ?? 1, fill = S.fill || [0, 0, 0], W = 4 * Math.PI / R;
  const look = (x, y, z) => { const i = Math.max(0, Math.min(nx - 1, ((x - lo[0]) / cell[0]) | 0)), j = Math.max(0, Math.min(ny - 1, ((y - lo[1]) / cell[1]) | 0)), k = Math.max(0, Math.min(nz - 1, ((z - lo[2]) / cell[2]) | 0)); return (i + j * nx + k * nx * ny) * 12; };
  const acc = new Float64Array(12), passes = S.bounces ?? 2;
  for (let b = 0; b < passes; b++) {
    for (let p = 0; p < P; p++) {
      if (!valid[p]) continue;
      acc.fill(0); const ca = rot[p * 2], sa = rot[p * 2 + 1], x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2];
      for (let r = 0; r < R; r++) {
        const dx = D[r * 3] * ca - D[r * 3 + 2] * sa, dy = D[r * 3 + 1], dz = D[r * 3] * sa + D[r * 3 + 2] * ca, q = p * R + r, o = hit[q], th = thru[q];
        let L0 = 0, L1 = 0, L2 = 0;
        if (o < 0) { S.sky(dx, dy, dz, tmp); L0 = tmp[0] * th; L1 = tmp[1] * th; L2 = tmp[2] * th; if (th < 1 && S.leafC) { L0 += S.leafC[0] * (1 - th); L1 += S.leafC[1] * (1 - th); L2 += S.leafC[2] * (1 - th); } }
        else {
          const m = o * 3;
          if (V.kind[o] & GLOW) { L0 = V.emit[m] * gk; L1 = V.emit[m + 1] * gk; L2 = V.emit[m + 2] * gk; }
          if (solid(o)) {
            let e0 = lit[m] + fill[0], e1 = lit[m + 1] + fill[1], e2 = lit[m + 2] + fill[2];
            if (b > 0) { const t = Math.max(0, dist[q] - V.cell), u = look(x + dx * t, y + dy * t, z + dz * t); e0 = lit[m] + fill[0] * 0.5 + Math.max(0, prev[u] - prev[u + 3] * dx - prev[u + 6] * dy - prev[u + 9] * dz); e1 = lit[m + 1] + fill[1] * 0.5 + Math.max(0, prev[u + 1] - prev[u + 4] * dx - prev[u + 7] * dy - prev[u + 10] * dz); e2 = lit[m + 2] + fill[2] * 0.5 + Math.max(0, prev[u + 2] - prev[u + 5] * dx - prev[u + 8] * dy - prev[u + 11] * dz); }
            L0 += V.alb[m] * e0 * bk; L1 += V.alb[m + 1] * e1 * bk; L2 += V.alb[m + 2] * e2 * bk;
          } else if (V.kind[o] & LEAF) { const c = S.leafC || fill; L0 += c[0]; L1 += c[1]; L2 += c[2]; }
        }
        // cosine-convolved L1: c0 = mean(L)*PI, c1 = 2*PI*mean(L*d)
        const w = W / 4; L0 *= w; L1 *= w; L2 *= w;
        acc[0] += L0; acc[1] += L1; acc[2] += L2;
        acc[3] += 2 * L0 * dx; acc[4] += 2 * L1 * dx; acc[5] += 2 * L2 * dx;
        acc[6] += 2 * L0 * dy; acc[7] += 2 * L1 * dy; acc[8] += 2 * L2 * dy;
        acc[9] += 2 * L0 * dz; acc[10] += 2 * L1 * dz; acc[11] += 2 * L2 * dz;
      }
      for (let c = 0; c < 12; c++) data[p * STRIDE + c] = acc[c];
    }
    for (let p = 0; p < P; p++) for (let c = 0; c < 12; c++) prev[p * 12 + c] = data[p * STRIDE + c] + lampE[p * 12 + c];
  }
  const grid = { n, lo, hi, data, valid, pos, lampE };
  return grid;
}

// Fill buried probes from their neighbours and soften noise.
export function clean(g, blur = 1) {
  const [nx, ny, nz] = g.n, P = nx * ny * nz, d = g.data, v = Uint8Array.from(g.valid);
  const nb = (p, f) => { const i = p % nx, j = ((p / nx) | 0) % ny, k = (p / (nx * ny)) | 0; if (i > 0) f(p - 1); if (i < nx - 1) f(p + 1); if (j > 0) f(p - nx); if (j < ny - 1) f(p + nx); if (k > 0) f(p - nx * ny); if (k < nz - 1) f(p + nx * ny); };
  for (let it = 0; it < 6; it++) {
    const add = [];
    for (let p = 0; p < P; p++) { if (v[p]) continue; let c = 0; const s = new Float32Array(STRIDE); nb(p, q => { if (v[q]) { c++; for (let e = 0; e < STRIDE; e++) s[e] += d[q * STRIDE + e]; } }); if (c) { for (let e = 0; e < STRIDE; e++) d[p * STRIDE + e] = s[e] / c; add.push(p); } }
    if (!add.length) break; for (const p of add) v[p] = 1;
  }
  for (let it = 0; it < blur; it++) {
    const s = Float32Array.from(d), a = new Float32Array(STRIDE);
    for (let p = 0; p < P; p++) { if (!v[p]) continue; let w = 2; for (let e = 0; e < STRIDE; e++) a[e] = s[p * STRIDE + e] * 2; nb(p, q => { if (v[q]) { w++; for (let e = 0; e < STRIDE; e++) a[e] += s[q * STRIDE + e]; } }); for (let e = 0; e < STRIDE; e++) d[p * STRIDE + e] = a[e] / w; }
  }
  return g;
}
