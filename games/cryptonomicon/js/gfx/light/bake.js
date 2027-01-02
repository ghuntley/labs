// Traces light through a voxel copy of a set and stores what arrives at a grid of probes:
// sky seen past walls and canopies, daylight through windows, and light thrown back off
// every surface that the sun or a lamp falls on. Pure arithmetic, no rendering objects.

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

export class Voxels {
  constructor(lo, hi, cell) {
    this.c = cell; this.inv = 1 / cell; this.lo = lo;
    this.nx = Math.max(2, Math.ceil((hi[0] - lo[0]) / cell)); this.ny = Math.max(2, Math.ceil((hi[1] - lo[1]) / cell)); this.nz = Math.max(2, Math.ceil((hi[2] - lo[2]) / cell));
    const n = this.n = this.nx * this.ny * this.nz;
    this.occ = new Uint8Array(n); // 0 empty, 255 solid, between: foliage density
    this.alb = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3); this.w = new Float32Array(n);
    this.glow = null;
  }
  idx(x, y, z) {
    const i = Math.floor((x - this.lo[0]) * this.inv), j = Math.floor((y - this.lo[1]) * this.inv), k = Math.floor((z - this.lo[2]) * this.inv);
    return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : (k * this.ny + j) * this.nx + i;
  }
  put(x, y, z, nx, ny, nz, r, g, b, w, occ) {
    const i = Math.floor((x - this.lo[0]) * this.inv), j = Math.floor((y - this.lo[1]) * this.inv), k = Math.floor((z - this.lo[2]) * this.inv);
    if (i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz) return;
    const o = (k * this.ny + j) * this.nx + i, o3 = o * 3;
    if (occ > this.occ[o]) this.occ[o] = occ;
    this.alb[o3] += r * w; this.alb[o3 + 1] += g * w; this.alb[o3 + 2] += b * w;
    this.nrm[o3] += nx * w; this.nrm[o3 + 1] += ny * w; this.nrm[o3 + 2] += nz * w; this.w[o] += w;
  }
  // v: nine coordinates; samples are pushed a little behind the face so both sides of a wall keep apart
  tri(v, r, g, b, occ = 255, stride = 1) {
    const ax = v[3] - v[0], ay = v[4] - v[1], az = v[5] - v[2], bx = v[6] - v[0], by = v[7] - v[1], bz = v[8] - v[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const a2 = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (a2 < 1e-9) return;
    nx /= a2; ny /= a2; nz /= a2;
    const st = this.c * 0.6 * stride, back = occ === 255 ? this.c * 0.25 : 0, ox = v[0] - nx * back, oy = v[1] - ny * back, oz = v[2] - nz * back;
    const la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2 + (az - bz) ** 2);
    const L = Math.max(la, lb, lc);
    if (L < st) { this.put(ox + (ax + bx) / 3, oy + (ay + by) / 3, oz + (az + bz) / 3, nx, ny, nz, r, g, b, a2, occ); return; }
    const n = Math.min(4000, Math.ceil(L / st)), w = a2 / ((n + 1) * (n + 2) / 2);
    // only the part of a large triangle inside the grid
    let i0 = 0, i1 = n, j0 = 0, j1 = n;
    if (n > 64) {
      const hi = [this.lo[0] + this.nx * this.c, this.lo[1] + this.ny * this.c, this.lo[2] + this.nz * this.c], A = [ax, ay, az], B = [bx, by, bz];
      for (let q = 0; q < 3; q++) for (const [E, F, which] of [[A, B, 0], [B, A, 1]]) {
        if (Math.abs(E[q]) < 1e-6 || Math.abs(F[q]) > 1e-3 * Math.abs(E[q])) continue;
        let s0 = (this.lo[q] - v[q]) / E[q], s1 = (hi[q] - v[q]) / E[q]; if (s0 > s1) [s0, s1] = [s1, s0];
        const a = Math.max(0, Math.floor(s0 * n)), b = Math.min(n, Math.ceil(s1 * n));
        if (which) { j0 = Math.max(j0, a); j1 = Math.min(j1, b); } else { i0 = Math.max(i0, a); i1 = Math.min(i1, b); }
      }
    }
    for (let i = i0; i <= i1; i++) {
      const u = i / n, top = Math.min(j1, n - i);
      for (let j = j0; j <= top; j++) { const t = j / n; this.put(ox + ax * u + bx * t, oy + ay * u + by * t, oz + az * u + bz * t, nx, ny, nz, r, g, b, w, occ); }
    }
  }
  // fill everything under a height function
  ground(h, r, g, b) {
    const { nx, ny, nz, c, lo } = this;
    for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
      const x = lo[0] + (i + 0.5) * c, z = lo[2] + (k + 0.5) * c, y = h(x, z), top = Math.min(ny - 1, Math.floor((y - lo[1]) * this.inv - 0.5));
      if (top < 0) continue;
      const dx = (h(x + c, z) - h(x - c, z)) / (2 * c), dz = (h(x, z + c) - h(x, z - c)) / (2 * c), l = Math.hypot(dx, 1, dz);
      for (let j = top; j >= Math.max(0, top - 3); j--) {
        const o = (k * ny + j) * nx + i, o3 = o * 3; this.occ[o] = 255;
        if (j === top) { this.alb[o3] += r; this.alb[o3 + 1] += g; this.alb[o3 + 2] += b; this.nrm[o3] -= dx / l; this.nrm[o3 + 1] += 1 / l; this.nrm[o3 + 2] -= dz / l; this.w[o] += 1; }
      }
    }
  }
  // First solid cell along a ray, or -1. Foliage absorbs part of the light: read this.pass afterwards.
  // Coordinates in cells. `skip` cells at the far end are ignored.
  trace(x, y, z, dx, dy, dz, max, seed = 0) {
    const { nx, ny, nz, occ } = this;
    let i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) { this.pass = 1; return -1; }
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - x : x - i) * tdx, ty = (dy > 0 ? j + 1 - y : y - j) * tdy, tz = (dz > 0 ? k + 1 - z : z - k) * tdz;
    let o = (k * ny + j) * nx + i, pass = 1; const sjn = sj * nx, skn = sk * nx * ny;
    for (;;) {
      let t;
      if (tx < ty && tx < tz) { t = tx; tx += tdx; i += si; o += si; if (i < 0 || i >= nx) break; }
      else if (ty < tz) { t = ty; ty += tdy; j += sj; o += sjn; if (j < 0 || j >= ny) break; }
      else { t = tz; tz += tdz; k += sk; o += skn; if (k < 0 || k >= nz) break; }
      if (t > max) break;
      const a = occ[o];
      if (a) {
        if (a === 255) { this.pass = pass; this.t = t; return o; }
        pass *= 1 - a / 255;
        if (seed && pass < seed) { this.pass = 1; this.t = t; return o; }
      }
    }
    this.pass = pass; this.t = max; return -1;
  }
}

// How a fitting spreads its light: `down` 0 is bare in every direction, 1 throws it mostly downward.
export const spread = (dy, down) => (down ? 1 + down * ((0.25 + 1.05 * Math.min(1, Math.max(0, (dy + 0.35) / 1.1)) ** 1.5) - 1) : 1);

function sphere(n) {
  const d = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963; d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = y; d[i * 3 + 2] = Math.sin(a) * r; }
  return d;
}

// env: { sun: [x,y,z], sunC: [r,g,b], sky(dx,dy,dz,out), lamps: [{x,y,z,c:[r,g,b],range}], indoor, rays, step (cells per probe), bounces }
// Returns { nx, ny, nz, lo, size, L0 (rgb), D (xyz, length = directionality), vis (open sky fraction), extra (rgb of lamps in env.spare) }
export function bake(V, env) {
  const { nx, ny, nz, occ, alb, nrm, w, c, lo } = V, N = V.n;
  const sun = env.sun, sc = env.sunC, sunOn = lum(...sc) > 1e-4;
  // ---- light leaving each surface cell
  const rad = new Float32Array(N * 3), cells = [];
  const lamps = (env.lamps || []).map(l => ({ ...l, gx: (l.x - lo[0]) / c, gy: (l.y - lo[1]) / c, gz: (l.z - lo[2]) / c }));
  const clear = (x, y, z, l) => {
    let dx = l.gx - x, dy = l.gy - y, dz = l.gz - z; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-3;
    return V.trace(x, y, z, dx / d, dy / d, dz / d, d - 1.5 - 0.3 / c) < 0 ? V.pass : 0;
  };
  const fall = (l, d2) => { const r2 = l.range * l.range; if (d2 >= r2) return 0; const q = 1 - (d2 / r2) ** 2; return q * q / (d2 + 0.9) / Math.PI; };
  const two = new Uint8Array(N);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const o = (k * ny + j) * nx + i; if (!occ[o]) continue;
    const o3 = o * 3, ww = w[o] || 1;
    let ax = nrm[o3] / ww, ay = nrm[o3 + 1] / ww, az = nrm[o3 + 2] / ww; const al = Math.sqrt(ax * ax + ay * ay + az * az);
    if (!w[o]) { alb[o3] = alb[o3 + 1] = alb[o3 + 2] = 0.15; } else { alb[o3] /= ww; alb[o3 + 1] /= ww; alb[o3 + 2] /= ww; }
    const soft = occ[o] < 255 || al < 0.5;
    if (al > 1e-4) { ax /= al; ay /= al; az /= al; } else { ax = 0; ay = 1; az = 0; }
    nrm[o3] = ax; nrm[o3 + 1] = ay; nrm[o3 + 2] = az; two[o] = soft ? 1 : 0;
    // buried cells neither receive nor send
    if (occ[o] === 255 && i > 0 && j > 0 && k > 0 && i < nx - 1 && j < ny - 1 && k < nz - 1 && occ[o + 1] === 255 && occ[o - 1] === 255 && occ[o + nx] === 255 && occ[o - nx] === 255 && occ[o + nx * ny] === 255 && occ[o - nx * ny] === 255) continue;
    cells.push(o);
    const off = occ[o] < 255 ? 0 : 1.2, x = i + 0.5 + ax * off, y = j + 0.5 + ay * off, z = k + 0.5 + az * off; let r = 0, g = 0, b = 0;
    if (sunOn) {
      let d = ax * sun[0] + ay * sun[1] + az * sun[2]; if (soft) d = occ[o] < 255 ? 0.5 : Math.abs(d);
      if (d > 0) { const hit = V.trace(x, y, z, sun[0], sun[1], sun[2], 1e9); if (hit < 0) { const e = d * V.pass / Math.PI; r += sc[0] * e; g += sc[1] * e; b += sc[2] * e; } }
    }
    for (const l of lamps) {
      const dx = (l.gx - x) * c, dy = (l.gy - y) * c, dz = (l.gz - z) * c, d2 = dx * dx + dy * dy + dz * dz, f = fall(l, d2); if (f <= 0) continue;
      let d = (ax * dx + ay * dy + az * dz) / Math.sqrt(d2 + 1e-6); d = soft ? Math.abs(d) * 0.7 + 0.3 : Math.max(0, d * 0.85 + 0.15); if (d <= 0) continue;
      const e = f * d * spread(dy / Math.sqrt(d2 + 1e-6), l.down) * clear(x, y, z, l); r += l.c[0] * e; g += l.c[1] * e; b += l.c[2] * e;
    }
    rad[o3] = r * alb[o3]; rad[o3 + 1] = g * alb[o3 + 1]; rad[o3 + 2] = b * alb[o3 + 2];
    if (V.glow) { rad[o3] += V.glow[o3]; rad[o3 + 1] += V.glow[o3 + 1]; rad[o3 + 2] += V.glow[o3 + 2]; }
  }

  // ---- probes
  const S = env.step || 3, px = Math.max(2, Math.round(nx / S)), py = Math.max(2, Math.round(ny / S)), pz = Math.max(2, Math.round(nz / S)), P = px * py * pz;
  const sx = nx / px, sy = ny / py, sz = nz / pz, R = env.rays || 48;
  // a few rotated copies of one direction set break up banding
  const sets = [0, 1, 2, 3, 4, 5, 6, 7].map(s => { const d = sphere(R), a = s * 0.785, ca = Math.cos(a), sa = Math.sin(a); for (let i = 0; i < R; i++) { const x = d[i * 3], z = d[i * 3 + 2]; d[i * 3] = x * ca - z * sa; d[i * 3 + 2] = x * sa + z * ca; } return d; });
  const skyC = sets.map(d => { const o = new Float32Array(R * 3), t = [0, 0, 0]; for (let i = 0; i < R; i++) { env.sky(d[i * 3], d[i * 3 + 1], d[i * 3 + 2], t); o.set(t, i * 3); } return o; });
  const hits = new Int32Array(P * R).fill(-1), thru = new Uint8Array(P * R), ok = new Uint8Array(P), pos = new Float32Array(P * 3), setOf = new Uint8Array(P);
  const reach = env.reach ? env.reach / c : 1e9;
  let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
    const p = (k * py + j) * px + i; let x = (i + 0.5) * sx, y = (j + 0.5) * sy, z = (k + 0.5) * sz;
    const at = (a, b, e) => occ[(Math.min(nz - 1, Math.max(0, e | 0)) * ny + Math.min(ny - 1, Math.max(0, b | 0))) * nx + Math.min(nx - 1, Math.max(0, a | 0))];
    if (at(x, y, z) === 255) { // step out of whatever the probe sits in
      let found = false;
      for (const [a, b, e] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [1, 1, 0], [-1, 1, 0], [0, 1, 1], [0, 1, -1]]) for (const m of [1, 2]) {
        if (found) break; const X = x + a * m, Y = y + b * m, Z = z + e * m;
        if (X > 0 && Y > 0 && Z > 0 && X < nx && Y < ny && Z < nz && at(X, Y, Z) < 255) { x = X; y = Y; z = Z; found = true; }
      }
      if (!found) continue;
    }
    pos[p * 3] = x; pos[p * 3 + 1] = y; pos[p * 3 + 2] = z;
    const s = setOf[p] = (i * 3 + j * 5 + k * 7) & 7, d = sets[s]; let back = 0;
    for (let q = 0; q < R; q++) {
      const h = V.trace(x, y, z, d[q * 3], d[q * 3 + 1], d[q * 3 + 2], reach, 0.05 + rnd() * 0.9);
      hits[p * R + q] = h; thru[p * R + q] = V.pass * 255;
      if (h >= 0 && !two[h] && nrm[h * 3] * d[q * 3] + nrm[h * 3 + 1] * d[q * 3 + 1] + nrm[h * 3 + 2] * d[q * 3 + 2] > 0.3) back++;
    }
    ok[p] = back > R * 0.3 ? 0 : 1;
  }

  const L0 = new Float32Array(P * 3), D = new Float32Array(P * 3), vis = new Float32Array(P);
  const gather = () => {
    for (let p = 0; p < P; p++) {
      if (!ok[p]) continue;
      const d = sets[setOf[p]], sk = skyC[setOf[p]]; let r = 0, g = 0, b = 0, X = 0, Y = 0, Z = 0, v = 0;
      for (let q = 0; q < R; q++) {
        const h = hits[p * R + q]; let cr, cg, cb;
        if (h < 0) { const t = thru[p * R + q] / 255; cr = sk[q * 3] * t; cg = sk[q * 3 + 1] * t; cb = sk[q * 3 + 2] * t; if (d[q * 3 + 1] > -0.2) v += t; }
        else { cr = rad[h * 3]; cg = rad[h * 3 + 1]; cb = rad[h * 3 + 2]; }
        r += cr; g += cg; b += cb; const l = lum(cr, cg, cb); X += d[q * 3] * l; Y += d[q * 3 + 1] * l; Z += d[q * 3 + 2] * l;
      }
      L0[p * 3] = r / R; L0[p * 3 + 1] = g / R; L0[p * 3 + 2] = b / R;
      // cosine-convolved L1 over L0 is twice the mean direction
      const l = Math.max(lum(r, g, b), 1e-6); D[p * 3] = 2 * X / l; D[p * 3 + 1] = 2 * Y / l; D[p * 3 + 2] = 2 * Z / l; vis[p] = Math.min(1, v / (R * 0.6));
    }
  };
  gather();
  const base = rad.slice();
  for (let n = 0; n < (env.bounces ?? 1); n++) {
    for (const o of cells) {
      const i = o % nx, j = ((o / nx) | 0) % ny, k = (o / (nx * ny)) | 0, o3 = o * 3;
      const a = Math.min(px - 1, Math.max(0, ((i + 0.5 + nrm[o3] * sx * 0.7) / sx) | 0)), b = Math.min(py - 1, Math.max(0, ((j + 0.5 + nrm[o3 + 1] * sy * 0.7) / sy) | 0)), e = Math.min(pz - 1, Math.max(0, ((k + 0.5 + nrm[o3 + 2] * sz * 0.7) / sz) | 0));
      const p = (e * py + b) * px + a; if (!ok[p]) continue;
      const f = two[o] ? 1 : Math.max(0, 1 + D[p * 3] * nrm[o3] + D[p * 3 + 1] * nrm[o3 + 1] + D[p * 3 + 2] * nrm[o3 + 2]);
      for (let ch = 0; ch < 3; ch++) rad[o3 + ch] = base[o3 + ch] + alb[o3 + ch] * L0[p * 3 + ch] * f;
    }
    gather();
  }

  // ---- direct light of lamps beyond those drawn live
  let extra = null, extraD = null;
  if (env.spare?.length) {
    extra = new Float32Array(P * 3); extraD = new Float32Array(P * 3);
    const sp = env.spare.map(l => ({ ...l, gx: (l.x - lo[0]) / c, gy: (l.y - lo[1]) / c, gz: (l.z - lo[2]) / c }));
    for (let p = 0; p < P; p++) {
      if (!ok[p]) continue; const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2]; let tot = 0;
      for (const l of sp) {
        const dx = (l.gx - x) * c, dy = (l.gy - y) * c, dz = (l.gz - z) * c, d2 = dx * dx + dy * dy + dz * dz, f = fall(l, d2); if (f <= 0) continue;
        const e = f * spread(dy / Math.sqrt(d2 + 1e-6), l.down) * clear(x, y, z, l); if (!e) continue;
        const w8 = lum(...l.c) * e, dd = Math.sqrt(d2) + 1e-3; tot += w8;
        for (let ch = 0; ch < 3; ch++) extra[p * 3 + ch] += l.c[ch] * e;
        extraD[p * 3] += dx / dd * w8; extraD[p * 3 + 1] += dy / dd * w8; extraD[p * 3 + 2] += dz / dd * w8;
      }
      if (tot > 0) for (let ch = 0; ch < 3; ch++) extraD[p * 3 + ch] /= tot;
    }
  }

  // ---- which probes each live lamp can see
  let seen = null; const NV = env.seen?.length || 0;
  if (NV) {
    seen = new Float32Array(P * 8).fill(1);
    const J = [[0, 0, 0], [0.3, 0.1, 0.2], [-0.3, -0.1, 0.15], [0.1, 0.15, -0.3], [-0.15, -0.15, -0.2]].slice(0, env.soft || 3);
    env.seen.forEach((l0, n) => {
      const l = { ...l0, gx: (l0.x - lo[0]) / c, gy: (l0.y - lo[1]) / c, gz: (l0.z - lo[2]) / c };
      for (let p = 0; p < P; p++) {
        if (!ok[p]) continue; const x = pos[p * 3], y = pos[p * 3 + 1], z = pos[p * 3 + 2];
        if (((l.gx - x) ** 2 + (l.gy - y) ** 2 + (l.gz - z) ** 2) * c * c > l.range * l.range) continue;
        let s = 0; for (const j of J) s += clear(x, y, z, { gx: l.gx + j[0] / c, gy: l.gy + j[1] / c, gz: l.gz + j[2] / c });
        seen[p * 8 + n] = s / J.length;
      }
    });
  }

  // ---- soften noise, then fill probes that sat inside things
  const nb = (p, f) => { const i = p % px, j = ((p / px) | 0) % py, k = (p / (px * py)) | 0; if (i > 0) f(p - 1); if (i < px - 1) f(p + 1); if (j > 0) f(p - px); if (j < py - 1) f(p + px); if (k > 0) f(p - px * py); if (k < pz - 1) f(p + px * py); };
  const blur = (A, n, keep = 2) => {
    const B = A.slice();
    for (let p = 0; p < P; p++) { if (!ok[p]) continue; let t = keep; for (let ch = 0; ch < n; ch++) A[p * n + ch] = B[p * n + ch] * keep; nb(p, q => { if (ok[q]) { t++; for (let ch = 0; ch < n; ch++) A[p * n + ch] += B[q * n + ch]; } }); for (let ch = 0; ch < n; ch++) A[p * n + ch] /= t; }
  };
  blur(L0, 3); blur(D, 3); blur(vis, 1); if (extra) { blur(extra, 3, 4); blur(extraD, 3, 4); } if (seen) blur(seen, 8, 6);
  const mean = [0, 0, 0]; let cnt = 0, mv = 0;
  for (let p = 0; p < P; p++) if (ok[p]) { cnt++; mv += vis[p]; for (let ch = 0; ch < 3; ch++) mean[ch] += L0[p * 3 + ch]; }
  for (let ch = 0; ch < 3; ch++) mean[ch] /= Math.max(cnt, 1);
  const valid = ok.slice(), arrs = [[L0, 3], [D, 3], [vis, 1], ...(extra ? [[extra, 3], [extraD, 3]] : []), ...(seen ? [[seen, 8]] : [])];
  for (let it = 0; it < 6; it++) {
    const was = valid.slice(); let left = 0;
    for (let p = 0; p < P; p++) {
      if (was[p]) continue; let t = 0; nb(p, q => { if (was[q]) t++; }); if (!t) { left++; continue; }
      for (const [A, n] of arrs) for (let ch = 0; ch < n; ch++) { let s = 0; nb(p, q => { if (was[q]) s += A[q * n + ch]; }); A[p * n + ch] = s / t; }
      valid[p] = 1;
    }
    if (!left) break;
  }
  for (let p = 0; p < P; p++) if (!valid[p]) { L0.set(mean, p * 3); vis[p] = mv / Math.max(cnt, 1); }
  return { nx: px, ny: py, nz: pz, lo: lo.slice(), size: [nx * c, ny * c, nz * c], L0, D, vis, extra, extraD, seen, mean, ok, cells: cells.length };
}
