// Traces the light of an interior once, when the set is built. The built triangles are laid into a voxel grid;
// lamps, windows and the sun light its surfaces, and a grid of probes gathers what bounces back, twice over.
// The same probes light walls, props and the people who walk through them.

const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722;

// ---------------------------------------------------------------- collecting triangles
// Gathers the static, opaque triangles inside a box as one soup with a colour per triangle.
export class Soup {
  constructor(lo, hi) { this.lo = lo; this.hi = hi; this.n = 0; this.cap = 4096; this.p = new Float32Array(this.cap * 9); this.c = new Uint8Array(this.cap * 4); this.e = new Float32Array(this.cap); }
  grow() {
    this.cap *= 2;
    const p = new Float32Array(this.cap * 9); p.set(this.p); this.p = p;
    const c = new Uint8Array(this.cap * 4); c.set(this.c); this.c = c;
    const e = new Float32Array(this.cap); e.set(this.e); this.e = e;
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, r, g, b, emit = 0, solid = 255) {
    const lo = this.lo, hi = this.hi;
    if (!Number.isFinite(ax + ay + az + bx + by + bz + cx + cy + cz)) return;
    if ((ax < lo[0] && bx < lo[0] && cx < lo[0]) || (ax > hi[0] && bx > hi[0] && cx > hi[0]) || (ay < lo[1] && by < lo[1] && cy < lo[1]) || (ay > hi[1] && by > hi[1] && cy > hi[1]) || (az < lo[2] && bz < lo[2] && cz < lo[2]) || (az > hi[2] && bz > hi[2] && cz > hi[2])) return;
    if (this.n === this.cap) this.grow();
    const o = this.n * 9, P = this.p; P[o] = ax; P[o + 1] = ay; P[o + 2] = az; P[o + 3] = bx; P[o + 4] = by; P[o + 5] = bz; P[o + 6] = cx; P[o + 7] = cy; P[o + 8] = cz;
    const q = this.n * 4; this.c[q] = Math.min(255, r * 255); this.c[q + 1] = Math.min(255, g * 255); this.c[q + 2] = Math.min(255, b * 255); this.c[q + 3] = solid;
    this.e[this.n] = emit; this.n++;
  }
  // Adds an indexed or plain mesh. m: 16 matrix elements or null. colour(i, out) fills [r,g,b,emit].
  mesh(pos, idx, m, colour, solid = 255, step = 1, most = Infinity) {
    const P = pos.array, s = pos.itemSize, I = idx ? idx.array : null, n = Math.min(most, I ? I.length : pos.count), o = [0, 0, 0, 0];
    const v = new Float32Array(9);
    for (let t = 0; t + 2 < n; t += 3 * step) {
      for (let k = 0; k < 3; k++) {
        const i = (I ? I[t + k] : t + k) * s, x = P[i], y = P[i + 1], z = P[i + 2];
        if (m) { v[k * 3] = m[0] * x + m[4] * y + m[8] * z + m[12]; v[k * 3 + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; v[k * 3 + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
        else { v[k * 3] = x; v[k * 3 + 1] = y; v[k * 3 + 2] = z; }
      }
      o[3] = 0; colour(I ? I[t] : t, o);
      this.tri(v[0], v[1], v[2], v[3], v[4], v[5], v[6], v[7], v[8], o[0], o[1], o[2], o[3], solid);
    }
  }
}

// ---------------------------------------------------------------- voxel grid
export class Voxels {
  constructor(lo, hi, cell) {
    this.cell = cell; this.inv = 1 / cell;
    this.x0 = lo[0]; this.y0 = lo[1]; this.z0 = lo[2];
    this.nx = Math.max(2, Math.ceil((hi[0] - lo[0]) / cell)); this.ny = Math.max(2, Math.ceil((hi[1] - lo[1]) / cell)); this.nz = Math.max(2, Math.ceil((hi[2] - lo[2]) / cell));
    this.sy = this.nx; this.sz = this.nx * this.ny; this.N = this.sz * this.nz;
    this.occ = new Uint8Array(this.N);
    this.id = new Int32Array(this.N).fill(-1);
    this.count = 0; this.cap = 8192;
    this.acc = new Float32Array(this.cap * 8); // r g b w emit nx ny nz
    this.at = new Int32Array(this.cap);
    this.hitT = 0;
  }
  index(x, y, z) {
    const i = Math.floor((x - this.x0) * this.inv), j = Math.floor((y - this.y0) * this.inv), k = Math.floor((z - this.z0) * this.inv);
    return i < 0 || j < 0 || k < 0 || i >= this.nx || j >= this.ny || k >= this.nz ? -1 : i + j * this.sy + k * this.sz;
  }
  solid(x, y, z) { const i = this.index(x, y, z); return i >= 0 && this.occ[i] > 0; }
  put(x, y, z, r, g, b, e, nx, ny, nz, w, s) {
    const i = this.index(x, y, z); if (i < 0) return;
    let id = this.id[i];
    if (id < 0) {
      if (this.count === this.cap) { this.cap *= 2; const a = new Float32Array(this.cap * 8); a.set(this.acc); this.acc = a; const t = new Int32Array(this.cap); t.set(this.at); this.at = t; }
      id = this.id[i] = this.count++; this.at[id] = i;
    }
    if (s > this.occ[i]) this.occ[i] = s;
    const A = this.acc, o = id * 8;
    A[o] += r * w; A[o + 1] += g * w; A[o + 2] += b * w; A[o + 3] += w; A[o + 4] += e * w; A[o + 5] += nx * w; A[o + 6] += ny * w; A[o + 7] += nz * w;
  }
  fill(S) {
    const P = S.p, C = S.c, step = this.cell * 0.7, cell = this.cell;
    const X1 = this.x0 + this.nx * cell, Y1 = this.y0 + this.ny * cell, Z1 = this.z0 + this.nz * cell;
    for (let t = 0; t < S.n; t++) {
      const o = t * 9, ax = P[o], ay = P[o + 1], az = P[o + 2];
      const ux = P[o + 3] - ax, uy = P[o + 4] - ay, uz = P[o + 5] - az, vx = P[o + 6] - ax, vy = P[o + 7] - ay, vz = P[o + 8] - az;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
      const r = C[t * 4] / 255, g = C[t * 4 + 1] / 255, b = C[t * 4 + 2] / 255, s = C[t * 4 + 3], e = S.e[t];
      const lu = Math.sqrt(ux * ux + uy * uy + uz * uz), lv = Math.sqrt(vx * vx + vy * vy + vz * vz), lw = Math.hypot(ux - vx, uy - vy, uz - vz);
      const n = Math.ceil(Math.max(lu, lv, lw) / step);
      // sink samples a hair behind the face so that a floor on a cell boundary lands below it
      const ox = ax - nx * cell * 0.05, oy = ay - ny * cell * 0.05, oz = az - nz * cell * 0.05;
      if (n <= 1) { this.put(ox + (ux + vx) / 3, oy + (uy + vy) / 3, oz + (uz + vz) / 3, r, g, b, e, nx, ny, nz, l + 1e-6, s); continue; }
      const w = l / (n * n * 0.5) + 1e-6;
      if (n > 200) {
        // huge triangles (ground planes): walk only the part inside the grid along the dominant plane
        const an = [Math.abs(nx), Math.abs(ny), Math.abs(nz)], ax0 = an[0] > an[1] && an[0] > an[2] ? 0 : an[1] > an[2] ? 1 : 2, a1 = (ax0 + 1) % 3, a2 = (ax0 + 2) % 3;
        const A = [ax, ay, az], U = [ux, uy, uz], V = [vx, vy, vz], lo = [this.x0, this.y0, this.z0], hi = [X1, Y1, Z1], q = [0, 0, 0], N = [nx, ny, nz];
        const det = U[a1] * V[a2] - U[a2] * V[a1]; if (Math.abs(det) < 1e-9) continue;
        const s0 = Math.max(lo[a1], Math.min(A[a1], A[a1] + U[a1], A[a1] + V[a1])), s1 = Math.min(hi[a1], Math.max(A[a1], A[a1] + U[a1], A[a1] + V[a1]));
        const t0 = Math.max(lo[a2], Math.min(A[a2], A[a2] + U[a2], A[a2] + V[a2])), t1 = Math.min(hi[a2], Math.max(A[a2], A[a2] + U[a2], A[a2] + V[a2]));
        for (let i = s0 + step * 0.5; i < s1 + step * 0.5; i += step) for (let j = t0 + step * 0.5; j < t1 + step * 0.5; j += step) {
          const d1 = Math.min(i, s1) - A[a1], d2 = Math.min(j, t1) - A[a2], fu = (d1 * V[a2] - d2 * V[a1]) / det, fv = (U[a1] * d2 - U[a2] * d1) / det;
          if (fu < -0.001 || fv < -0.001 || fu + fv > 1.001) continue;
          for (let k = 0; k < 3; k++) q[k] = A[k] + U[k] * fu + V[k] * fv - N[k] * cell * 0.05;
          this.put(q[0], q[1], q[2], r, g, b, e, nx, ny, nz, w, s);
        }
        continue;
      }
      for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
        const fu = i / n, fv = j / n;
        this.put(ox + ux * fu + vx * fv, oy + uy * fu + vy * fv, oz + uz * fu + vz * fv, r, g, b, e, nx, ny, nz, w, s);
      }
    }
    for (let i = 0; i < this.count; i++) {
      const A = this.acc, o = i * 8, w = 1 / A[o + 3];
      for (let k = 0; k < 3; k++) A[o + k] *= w; A[o + 4] *= w;
      const l = Math.hypot(A[o + 5], A[o + 6], A[o + 7]) || 1; A[o + 5] /= l; A[o + 6] /= l; A[o + 7] /= l;
    }
  }
  clear(x, y, z, r) {
    const n = Math.ceil(r * this.inv);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let k = -n; k <= n; k++) {
      if (Math.hypot(i, j, k) * this.cell > r) continue;
      const c = this.index(x + i * this.cell, y + j * this.cell, z + k * this.cell); if (c >= 0) this.occ[c] = 0;
    }
  }
  // Marches a ray through the grid. Returns the index of the first solid cell, -1 when it leaves the grid, -2 at maxT.
  trace(x, y, z, dx, dy, dz, maxT = 1e9) {
    const inv = this.inv, nx = this.nx, ny = this.ny, nz = this.nz, occ = this.occ;
    const px = (x - this.x0) * inv, py = (y - this.y0) * inv, pz = (z - this.z0) * inv;
    let i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) { this.hitT = 0; return -1; }
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = dx !== 0 ? Math.abs(1 / dx) : 1e30, tdy = dy !== 0 ? Math.abs(1 / dy) : 1e30, tdz = dz !== 0 ? Math.abs(1 / dz) : 1e30;
    let tx = (dx > 0 ? i + 1 - px : px - i) * tdx, ty = (dy > 0 ? j + 1 - py : py - j) * tdy, tz = (dz > 0 ? k + 1 - pz : pz - k) * tdz;
    const lim = maxT * inv, oy = sy * nx, oz = sz * this.sz; let c = i + j * nx + k * this.sz, t = 0;
    for (;;) {
      if (tx < ty && tx < tz) { t = tx; tx += tdx; i += sx; c += sx; if (i < 0 || i >= nx) break; }
      else if (ty < tz) { t = ty; ty += tdy; j += sy; c += oy; if (j < 0 || j >= ny) break; }
      else { t = tz; tz += tdz; k += sz; c += oz; if (k < 0 || k >= nz) break; }
      if (t > lim) { this.hitT = maxT; return -2; }
      if (occ[c] !== 0) { this.hitT = t * this.cell; return c; }
    }
    this.hitT = t * this.cell; return -1;
  }
  sees(ax, ay, az, bx, by, bz, skip = 0) {
    let dx = bx - ax, dy = by - ay, dz = bz - az; const d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < 1e-4) return true;
    dx /= d; dy /= d; dz /= d;
    return this.trace(ax, ay, az, dx, dy, dz, Math.max(0, d - skip)) < 0;
  }
  centre(c, out) { const k = Math.floor(c / this.sz), r = c - k * this.sz, j = Math.floor(r / this.nx), i = r - j * this.nx; out[0] = this.x0 + (i + 0.5) * this.cell; out[1] = this.y0 + (j + 0.5) * this.cell; out[2] = this.z0 + (k + 0.5) * this.cell; return out; }
}

// ---------------------------------------------------------------- how a lamp throws its light (mirrors light-rig.js)
// L: { x,y,z, r,g,b (power), range, soft, dx,dy,dz, cone, spill, ap?: {x,y,z,nx,nz,hw,hh,bars} }
// How far a shadow ray from a point toward a lamp has to travel before it is clear.
export function reachOf(L, x, y, z, d) {
  if (!L.ap) return d - (L.reach || 0.05);
  const A = L.ap, s = (x - A.x) * A.nx + (z - A.z) * A.nz, c = ((L.x - x) * A.nx + (L.z - z) * A.nz) / d;
  return Math.max(0, (s - (A.inset ?? 0.3)) / Math.max(0.05, -c));
}
export function lampAt(L, x, y, z) {
  let vx = x - L.x, vy = y - L.y, vz = z - L.z; const d2 = vx * vx + vy * vy + vz * vz, d = Math.sqrt(d2) || 1e-4;
  if (d >= L.range) return 0;
  vx /= d; vy /= d; vz /= d;
  const q = d2 / (L.range * L.range), w = Math.max(0, 1 - q * q);
  let f = w * w / (d2 + L.soft * L.soft);
  if (L.cone > -1) {
    const c = vx * L.dx + vy * L.dy + vz * L.dz, t = Math.min(1, Math.max(0, (c - L.cone) / L.edge));
    f *= L.spill + (1 - L.spill) * t * t * (3 - 2 * t);
  }
  if (L.ap) f *= aperture(L, x, y, z, vx, vy, vz);
  return f;
}
function aperture(L, x, y, z, vx, vy, vz) {
  const A = L.ap, dn = vx * A.nx + vz * A.nz; if (dn < 0.05) return 0;
  const s = (x - A.x) * A.nx + (z - A.z) * A.nz; if (s < 0) return 0;
  const t = s / dn, hx = x - vx * t - A.x, hy = y - vy * t - A.y, hz = z - vz * t - A.z;
  const u = (hx * A.nz - hz * A.nx) / A.hw, v = hy / A.hh, e = Math.max(Math.abs(u), Math.abs(v));
  const soft = 0.04 + t * A.blur / Math.min(A.hw, A.hh);
  return Math.min(1, Math.max(0, (1 + soft - e) / (2 * soft)));
}

function sphere(n, seed = 0) {
  const d = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const y = 1 - 2 * (i + 0.5) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996 + seed;
    d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = y; d[i * 3 + 2] = Math.sin(a) * r;
  }
  return d;
}

// scene: { vox, lo, hi, spacing, rays, lamps, panes:[{x,y,z,nx,nz,hw,hh,r,g,b}], sun:{x,y,z,r,g,b}|null, sky:[r,g,b], ground:[r,g,b],
//          fill:[r,g,b], bounce, rooms:[[x0,y0,z0,x1,y1,z1]], emit }
export function traceVolume(S) {
  const V = S.vox, [x0, y0, z0] = S.lo, [x1, y1, z1] = S.hi;
  const nx = Math.max(2, Math.round((x1 - x0) / S.spacing)), ny = Math.max(2, Math.round((y1 - y0) / S.spacing)), nz = Math.max(2, Math.round((z1 - z0) / S.spacing));
  const cx = (x1 - x0) / nx, cy = (y1 - y0) / ny, cz = (z1 - z0) / nz, N = nx * ny * nz;
  const sh = new Float32Array(N * 12), open = new Float32Array(N), ok = new Uint8Array(N), P = new Float32Array(N * 3);
  const rays = S.rays || 48, sets = [0, 1, 2, 3].map(i => sphere(rays, i * 1.7));
  const lamps = S.lamps, panes = S.panes || [], sun = S.sun, sky = S.sky || [0, 0, 0], gnd = S.ground || sky;
  const rooms = S.rooms || [];
  const roomOf = (x, y, z, m = 0) => { for (let i = 0; i < rooms.length; i++) { const r = rooms[i]; if (x > r[0] - m && x < r[3] + m && y > r[1] - m && y < r[4] + m && z > r[2] - m && z < r[5] + m) return i; } return -1; };
  const owner = new Int8Array(N).fill(-1);

  // place probes, nudging any that sit inside something into the open
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
    let x = x0 + (i + 0.5) * cx, y = y0 + (j + 0.5) * cy, z = z0 + (k + 0.5) * cz;
    if (rooms.length) {
      let o = roomOf(x, y, z); if (o < 0) o = roomOf(x, y, z, Math.max(cx, cz) * 0.6);
      owner[n] = o; if (o < 0) continue;
      const r = rooms[o], m = V.cell * 1.5;
      x = Math.min(r[3] - m, Math.max(r[0] + m, x)); y = Math.min(r[4] - m, Math.max(r[1] + m, y)); z = Math.min(r[5] - m, Math.max(r[2] + m, z));
    }
    if (V.solid(x, y, z)) {
      let found = false;
      for (let s = 1; s <= 3 && !found; s++) for (const [a, b, c] of [[0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0]]) {
        const X = x + a * s * V.cell * 1.2, Y = y + b * s * V.cell * 1.2, Z = z + c * s * V.cell * 1.2;
        if (!V.solid(X, Y, Z) && V.index(X, Y, Z) >= 0) { x = X; y = Y; z = Z; found = true; break; }
      }
      if (!found) continue;
    }
    ok[n] = 1; P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z;
  }

  // direct light leaving each surface cell, worked out the first time a ray lands there
  const lit = new Float32Array(V.count * 6).fill(-1); // two sides are not kept apart beyond front and back
  const hits = new Int32Array(N * rays).fill(-1), dist = new Float32Array(N * rays);
  const A = V.acc, emit = S.emit ?? 0.3;
  const paneLight = (x, y, z, nx_, ny_, nz_, out) => {
    for (const W of panes) {
      const vx = W.x - x, vy = W.y - y, vz = W.z - z, d2 = vx * vx + vy * vy + vz * vz, d = Math.sqrt(d2) || 1e-3;
      const cw = -(vx * W.nx + vz * W.nz) / d; if (cw <= 0.02) continue;
      const cr = (vx * nx_ + vy * ny_ + vz * nz_) / d; if (cr <= 0) continue;
      const area = 4 * W.hw * W.hh, f = area * cw * cr / (d2 + area / Math.PI);
      if (f < 0.004) continue;
      const ins = W.inset ?? 0.3; if (!V.sees(x, y, z, W.x + W.nx * ins, W.y, W.z + W.nz * ins, 0.1)) continue;
      out[0] += W.r * f; out[1] += W.g * f; out[2] += W.b * f;
    }
  };
  const E = [0, 0, 0];
  const shade = (c, side, x, y, z, dx, dy, dz) => {
    const id = V.id[c], o = id * 6 + side * 3; if (lit[o] >= 0) return o;
    const a = id * 8; let mx = A[a + 5], my = A[a + 6], mz = A[a + 7];
    if (side) { mx = -mx; my = -my; mz = -mz; }
    if (mx * dx + my * dy + mz * dz > 0.2) { mx = -dx; my = -dy; mz = -dz; }
    E[0] = E[1] = E[2] = 0;
    for (const L of lamps) {
      const f = lampAt(L, x, y, z); if (f <= 0) continue;
      let lx = L.x - x, ly = L.y - y, lz = L.z - z; const d = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= d; ly /= d; lz /= d;
      const nl = lx * mx + ly * my + lz * mz; if (nl <= 0) continue;
      if (f * nl * L.peak < 0.01) continue;
      if (V.trace(x, y, z, lx, ly, lz, Math.max(0, reachOf(L, x, y, z, d))) >= 0) continue;
      const k = f * nl; E[0] += L.r * k; E[1] += L.g * k; E[2] += L.b * k;
    }
    if (sun) { const nl = sun.x * mx + sun.y * my + sun.z * mz; if (nl > 0 && V.trace(x, y, z, sun.x, sun.y, sun.z) < 0) { E[0] += sun.r * nl; E[1] += sun.g * nl; E[2] += sun.b * nl; } }
    if (panes.length) paneLight(x, y, z, mx, my, mz, E);
    const e = A[a + 4] * emit;
    for (let k = 0; k < 3; k++) { const alb = Math.min(0.85, Math.max(S.floorAlb ?? 0.08, A[a + k])); lit[o + k] = Math.min(30, alb * E[k] / Math.PI + A[a + k] * e); }
    return o;
  };

  const near = S.aoRange || 1.2;
  for (let n = 0; n < N; n++) {
    if (!ok[n]) continue;
    const x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2], D = sets[n & 3]; let vis = 0, back = 0;
    for (let r = 0; r < rays; r++) {
      const dx = D[r * 3], dy = D[r * 3 + 1], dz = D[r * 3 + 2], c = V.trace(x, y, z, dx, dy, dz), h = n * rays + r;
      dist[h] = V.hitT;
      if (c >= 0) {
        const a = V.id[c] * 8, side = A[a + 5] * dx + A[a + 6] * dy + A[a + 7] * dz > 0 ? 1 : 0, t = Math.max(0, V.hitT - V.cell * 0.6);
        hits[h] = shade(c, side, x + dx * t, y + dy * t, z + dz * t, dx, dy, dz);
        vis += Math.min(1, V.hitT / near);
        if (V.hitT < V.cell) back++;
      } else { hits[h] = -1; vis += 1; }
    }
    open[n] = vis / rays;
    if (back > rays * 0.6) ok[n] = 0;
  }

  const gather = (second) => {
    const prev = second ? sh.slice() : null, w = 1 / rays;
    for (let n = 0; n < N; n++) {
      if (!ok[n]) continue;
      const x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2], D = sets[n & 3], o = n * 12;
      for (let k = 0; k < 12; k++) sh[o + k] = 0;
      for (let r = 0; r < rays; r++) {
        const dx = D[r * 3], dy = D[r * 3 + 1], dz = D[r * 3 + 2], h = n * rays + r, c = hits[h]; let R, G, B;
        if (c >= 0) {
          R = lit[c]; G = lit[c + 1]; B = lit[c + 2];
          if (prev) {
            const t = dist[h] * 0.9, i = Math.min(nx - 1, Math.max(0, ((x + dx * t - x0) / cx) | 0)), j = Math.min(ny - 1, Math.max(0, ((y + dy * t - y0) / cy) | 0)), k = Math.min(nz - 1, Math.max(0, ((z + dz * t - z0) / cz) | 0));
            const q = (i + (j + k * ny) * nx) * 12, a = ((c / 6) | 0) * 8;
            R += A[a] * Math.max(0, prev[q] - prev[q + 3] * dx - prev[q + 6] * dy - prev[q + 9] * dz);
            G += A[a + 1] * Math.max(0, prev[q + 1] - prev[q + 4] * dx - prev[q + 7] * dy - prev[q + 10] * dz);
            B += A[a + 2] * Math.max(0, prev[q + 2] - prev[q + 5] * dx - prev[q + 8] * dy - prev[q + 11] * dz);
          }
        } else {
          const s = dy > 0 ? sky : gnd; R = s[0]; G = s[1]; B = s[2];
        }
        // panes seen directly
        for (const W of panes) {
          const dn = dx * W.nx + dz * W.nz; if (dn > -0.02) continue;
          const t = ((W.x - x) * W.nx + (W.z - z) * W.nz) / dn; if (t < 0 || (c >= 0 && t > dist[h] + (W.inset ?? 0.3) + 0.1)) continue;
          const hx = x + dx * t - W.x, hy = y + dy * t - W.y, hz = z + dz * t - W.z;
          if (Math.abs(hx * W.nz - hz * W.nx) < W.hw && Math.abs(hy) < W.hh) { R = W.r * (W.seen ?? 1); G = W.g * (W.seen ?? 1); B = W.b * (W.seen ?? 1); break; }
        }
        sh[o] += R; sh[o + 1] += G; sh[o + 2] += B;
        sh[o + 3] += R * dx; sh[o + 4] += G * dx; sh[o + 5] += B * dx;
        sh[o + 6] += R * dy; sh[o + 7] += G * dy; sh[o + 8] += B * dy;
        sh[o + 9] += R * dz; sh[o + 10] += G * dz; sh[o + 11] += B * dz;
      }
      // irradiance / pi = mean + 2 * mean(L * d) . n
      for (let k = 0; k < 3; k++) sh[o + k] *= w;
      for (let k = 3; k < 12; k++) sh[o + k] *= 2 * w;
    }
  };
  gather(false); gather(true);

  const gain = S.bounce ?? 1, fill = S.fill || [0, 0, 0], top = S.fillTop ?? 0.35, sat = S.sat ?? 1;
  for (let n = 0; n < N; n++) {
    if (!ok[n]) continue;
    const o = n * 12, x = P[n * 3], y = P[n * 3 + 1], z = P[n * 3 + 2];
    for (let k = 0; k < 12; k++) sh[o + k] *= gain;
    for (let k = 0; k < 12; k += 3) { const l = lum(sh[o + k], sh[o + k + 1], sh[o + k + 2]); for (let c = 0; c < 3; c++) sh[o + k + c] = l + (sh[o + k + c] - l) * sat; }
    // lamps that have no light of their own in the shader live on here
    for (const L of S.spare || []) {
      const f = lampAt(L, x, y, z); if (f <= 0 || !V.sees(x, y, z, L.x, L.y, L.z, Math.hypot(L.x - x, L.y - y, L.z - z) - reachOf(L, x, y, z, Math.hypot(L.x - x, L.y - y, L.z - z) || 1))) continue;
      let lx = L.x - x, ly = L.y - y, lz = L.z - z; const d = Math.hypot(lx, ly, lz) || 1; lx /= d; ly /= d; lz /= d;
      const col = [L.r, L.g, L.b];
      for (let c = 0; c < 3; c++) { const e = col[c] * f / Math.PI * 0.25; sh[o + c] += e; sh[o + 3 + c] += e * 2 * lx; sh[o + 6 + c] += e * 2 * ly; sh[o + 9 + c] += e * 2 * lz; }
    }
    const f = 0.25 + 0.75 * open[n] * open[n];
    for (let c = 0; c < 3; c++) { sh[o + c] += fill[c] * f; sh[o + 6 + c] += fill[c] * f * top; }
  }

  // smooth away the noise of few rays, without crossing walls
  const sm = new Float32Array(N * 12), so = new Float32Array(N);
  const nb = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const links = new Int32Array(N * 6).fill(-1);
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
    if (!ok[n]) continue;
    for (let e = 0; e < 6; e += 2) {
      const a = i + nb[e][0], b = j + nb[e][1], c = k + nb[e][2]; if (a >= nx || b >= ny || c >= nz) continue;
      const m = a + (b + c * ny) * nx; if (!ok[m] || owner[m] !== owner[n]) continue;
      if (!V.sees(P[n * 3], P[n * 3 + 1], P[n * 3 + 2], P[m * 3], P[m * 3 + 1], P[m * 3 + 2])) continue;
      links[n * 6 + e] = m; links[m * 6 + e + 1] = n;
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (let n = 0; n < N; n++) {
      if (!ok[n]) continue;
      let w = 2; for (let c = 0; c < 12; c++) sm[n * 12 + c] = sh[n * 12 + c] * 2; so[n] = open[n] * 2;
      for (let e = 0; e < 6; e++) { const m = links[n * 6 + e]; if (m < 0) continue; w++; so[n] += open[m]; for (let c = 0; c < 12; c++) sm[n * 12 + c] += sh[m * 12 + c]; }
      for (let c = 0; c < 12; c++) sm[n * 12 + c] /= w; so[n] /= w;
    }
    sh.set(sm); open.set(so);
  }
  // keep the directional part inside what the mean allows
  for (let n = 0; n < N; n++) for (let c = 0; c < 3; c++) {
    const o = n * 12 + c, l = Math.hypot(sh[o + 3], sh[o + 6], sh[o + 9]), max = sh[o] * 1.1;
    if (l > max && l > 0) { const s = max / l; sh[o + 3] *= s; sh[o + 6] *= s; sh[o + 9] *= s; }
  }

  let mean = 0, cnt = 0; const avg = [0, 0, 0];
  for (let n = 0; n < N; n++) if (ok[n]) { cnt++; for (let c = 0; c < 3; c++) avg[c] += sh[n * 12 + c]; }
  for (let c = 0; c < 3; c++) avg[c] /= Math.max(1, cnt);
  mean = lum(...avg);

  // fill the empty probes from their neighbours so that filtering never pulls in black
  let have = ok.slice();
  for (let pass = 0; pass < 12; pass++) {
    const next = have.slice(); let left = 0;
    for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
      if (have[n]) continue;
      let w = 0; const acc = new Float32Array(13);
      for (const [a, b, c] of nb) {
        const I = i + a, J = j + b, K = k + c; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue;
        const m = I + (J + K * ny) * nx; if (!have[m]) continue;
        if (pass < 4 && owner[n] >= 0 && owner[m] !== owner[n]) continue;
        w++; acc[12] += open[m]; for (let q = 0; q < 12; q++) acc[q] += sh[m * 12 + q];
      }
      if (w) { for (let q = 0; q < 12; q++) sh[n * 12 + q] = acc[q] / w; open[n] = acc[12] / w; next[n] = 1; } else left++;
    }
    have = next; if (!left) break;
  }
  for (let n = 0; n < N; n++) if (!have[n]) { for (let c = 0; c < 3; c++) sh[n * 12 + c] = avg[c]; open[n] = 0.7; }

  const vol = { nx, ny, nz, lo: [x0, y0, z0], hi: [x1, y1, z1], cell: [cx, cy, cz], sh, open, avg, mean, vox: V, rooms };
  vol.sample = (x, y, z, out = new Float32Array(13)) => {
    const i = Math.min(nx - 1, Math.max(0, ((x - x0) / cx) | 0)), j = Math.min(ny - 1, Math.max(0, ((y - y0) / cy) | 0)), k = Math.min(nz - 1, Math.max(0, ((z - z0) / cz) | 0)), n = i + (j + k * ny) * nx;
    for (let c = 0; c < 12; c++) out[c] = sh[n * 12 + c]; out[12] = open[n]; return out;
  };
  return vol;
}
