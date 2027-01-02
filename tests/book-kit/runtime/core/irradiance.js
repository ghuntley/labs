// Irradiance volumes and a runtime solver for scenes without a bake.
// A volume is { min, step, dims, sh, vis?, sun?, intensity, fade }. `sh` holds 12 floats per probe in
// the layout of core/lighting.js; probe (x,y,z) is at index x + nx*(y + ny*z), positioned at min + step*i.
// The solver voxelises static geometry and gathers sky visibility and bounced light on the CPU.
import * as THREE from '../three.js';
import { luminance } from './lighting.js';

export function makeVolume(min, step, dims, fill = null) {
  const n = dims[0] * dims[1] * dims[2], sh = new Float32Array(n * 12);
  if (fill) for (let i = 0; i < n; i++) sh.set(fill, i * 12);
  return { min: [...min], step: [...step], dims: [...dims], sh, vis: null, sun: null, intensity: 1, fade: Math.max(...step) };
}

// Trilinear fetch. Writes 12 coefficients to out; returns { vis, sun, inside }.
export function sampleVolume(v, x, y, z, out = new Float32Array(12), info = {}) {
  const [nx, ny, nz] = v.dims, p = [x, y, z], i0 = [0, 0, 0], t = [0, 0, 0]; let outside = 0;
  for (let a = 0; a < 3; a++) {
    const f = (p[a] - v.min[a]) / Math.max(v.step[a], 1e-6), n = v.dims[a];
    outside = Math.max(outside, Math.max(-f, f - (n - 1), 0) * v.step[a]);
    const c = Math.min(n - 1, Math.max(0, f)); i0[a] = Math.max(0, Math.min(n - 2, Math.floor(c))); t[a] = n > 1 ? c - i0[a] : 0;
  }
  out.fill(0); let vis = 0, sun = 0, wsum = 0; const k = v.intensity ?? 1;
  for (let c = 0; c < 8; c++) {
    const a = c & 1, b = (c >> 1) & 1, d = c >> 2; let w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]);
    if (w <= 0) continue;
    const i = Math.min(nx - 1, i0[0] + a) + nx * (Math.min(ny - 1, i0[1] + b) + ny * Math.min(nz - 1, i0[2] + d));
    if (v.occ) {
      // occ: free distance toward +x,-x,+y,-y,+z,-z in 1/127 of a cell
      const off = [a, b, d];
      for (let q = 0; q < 3; q++) { const dist = off[q] ? 1 - t[q] : t[q], free = v.occ[i * 6 + q * 2 + off[q]] / 127; if (dist > free + 0.05) w *= 0.02; }
    }
    wsum += w;
    for (let q = 0; q < 12; q++) out[q] += v.sh[i * 12 + q] * w * k;
    vis += (v.vis ? v.vis[i] : 1) * w; sun += (v.sun ? v.sun[i] : 1) * w;
  }
  if (v.occ && wsum > 0) { for (let q = 0; q < 12; q++) out[q] /= wsum; vis /= wsum; sun /= wsum; }
  outside = Math.max(0, outside - (v.margin || 0));
  info.vis = vis; info.sun = sun; info.inside = 1 - Math.min(1, outside / Math.max(v.fade ?? 1, 1e-3));
  return info;
}
// Of several volumes, the one containing or nearest to a point.
export function pickVolume(list, x, y, z) {
  let best = null, bd = Infinity;
  for (const v of list) {
    const p = [x, y, z]; let d = 0, size = 1;
    for (let a = 0; a < 3; a++) { const lo = v.min[a], ext = (v.dims[a] - 1) * v.step[a]; d = Math.max(d, lo - p[a], p[a] - lo - ext); size *= Math.max(ext, 0.1); }
    const score = d > 0 ? d : -1 / size; if (score < bd) { bd = score; best = v; }
  }
  return best;
}
export function volumeMean(v) {
  const n = v.sh.length / 12; let s = 0, c = 0;
  for (let i = 0; i < n; i++) { if (v.valid && !v.valid[i]) continue; const l = luminance(v.sh[i * 12], v.sh[i * 12 + 1], v.sh[i * 12 + 2]); if (l > 1e-5) { s += l; c++; } }
  return c ? (s / c) * (v.intensity ?? 1) : 0;
}
// Mean colour (c0) of the valid probes of a volume.
export function volumeColor(v) {
  const n = v.sh.length / 12, o = [0, 0, 0]; let c = 0;
  for (let i = 0; i < n; i++) { if (v.valid && !v.valid[i]) continue; for (let k = 0; k < 3; k++) o[k] += v.sh[i * 12 + k]; c++; }
  return o.map(x => (c ? (x / c) * (v.intensity ?? 1) : 0));
}
// Radiance arriving from direction d that is consistent with L1 irradiance coefficients.
export function shRadiance(sh, x, y, z, out = [0, 0, 0]) {
  for (let c = 0; c < 3; c++) out[c] = Math.max(0, sh[c] + 1.5 * (sh[3 + c] * x + sh[6 + c] * y + sh[9 + c] * z)) / Math.PI;
  return out;
}

// ---------------------------------------------------------------- voxel scene
const NB6 = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

export class Voxels {
  constructor(min, max, cell) {
    this.min = min; this.cell = cell;
    this.n = [0, 1, 2].map(i => Math.max(1, Math.ceil((max[i] - min[i]) / cell)));
    this.max = min.map((v, i) => v + this.n[i] * cell);
    const N = (this.N = this.n[0] * this.n[1] * this.n[2]);
    this.occ = new Uint8Array(N);
    this.alb = new Float32Array(N * 3);
    this.emi = new Float32Array(N * 3);
    this.nrm = new Float32Array(N * 3);   // axis of the surface; `rad` leaves along +nrm, `radB` along -nrm
    this.ax = new Float32Array(N * 3);    // accumulated |normal|, to find the axis of two-sided cells
    this.rad = new Float32Array(N * 3);
    this.radB = new Float32Array(N * 3);
    this.area = new Float32Array(N);      // covered area in cell faces
    this.one = new Uint8Array(N);         // 1 when all faces point the same way
    this.cnt = new Uint16Array(N);
    this.tHit = 0;
  }
  idx(x, y, z) { return x + this.n[0] * (y + this.n[1] * z); }
  at(x, y, z) {
    const i = Math.floor((x - this.min[0]) / this.cell), j = Math.floor((y - this.min[1]) / this.cell), k = Math.floor((z - this.min[2]) / this.cell);
    return i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2] ? -1 : this.idx(i, j, k);
  }
  centre(i, out = [0, 0, 0]) {
    const nx = this.n[0], ny = this.n[1], c = this.cell;
    out[0] = this.min[0] + ((i % nx) + 0.5) * c; out[1] = this.min[1] + ((Math.floor(i / nx) % ny) + 0.5) * c; out[2] = this.min[2] + (Math.floor(i / (nx * ny)) + 0.5) * c;
    return out;
  }
  // w: area this sample stands for, in cell faces.
  splat(x, y, z, nx, ny, nz, m, w = 0.25) {
    const i = this.at(x, y, z); if (i < 0) return;
    this.area[i] += w; if (this.cnt[i] < 65535) this.cnt[i]++;
    const o = i * 3, A = this.alb, E = this.emi, N = this.nrm, X = this.ax;
    A[o] += m[0] * w; A[o + 1] += m[1] * w; A[o + 2] += m[2] * w;
    E[o] += m[3] * w; E[o + 1] += m[4] * w; E[o + 2] += m[5] * w;
    if (!m[7]) { N[o] += nx * w; N[o + 1] += ny * w; N[o + 2] += nz * w; }
    X[o] += Math.abs(nx) * w; X[o + 1] += Math.abs(ny) * w; X[o + 2] += Math.abs(nz) * w;
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, m, scale = 1) {
    const mx = this.max, mn = this.min;
    if (Math.max(ax, bx, cx) < mn[0] || Math.min(ax, bx, cx) > mx[0] || Math.max(ay, by, cy) < mn[1] || Math.min(ay, by, cy) > mx[1] || Math.max(az, bz, cz) < mn[2] || Math.min(az, bz, cz) > mx[2]) return;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz); if (l < 1e-12) return; nx /= l; ny /= l; nz /= l;
    const c = this.cell, wx = cx - bx, wy = cy - by, wz = cz - bz;
    const e = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz));
    const area = (l * 0.5 * scale * (m[6] ?? 1)) / (c * c);
    // pull samples slightly inward so faces on voxel borders stay in one layer
    const ox = -nx * c * 0.04, oy = -ny * c * 0.04, oz = -nz * c * 0.04;
    const s = Math.ceil(e / (c * 0.6));
    if (s <= 1) { this.splat((ax + bx + cx) / 3 + ox, (ay + by + cy) / 3 + oy, (az + bz + cz) / 3 + oz, nx, ny, nz, m, area); return; }
    if (s > 40) { // subdivide big triangles so off-volume parts are skipped
      if (e > 1e5) return;
      const abx = (ax + bx) / 2, aby = (ay + by) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, cay = (cy + ay) / 2, caz = (cz + az) / 2;
      this.tri(ax, ay, az, abx, aby, abz, cax, cay, caz, m, scale); this.tri(abx, aby, abz, bx, by, bz, bcx, bcy, bcz, m, scale);
      this.tri(cax, cay, caz, bcx, bcy, bcz, cx, cy, cz, m, scale); this.tri(abx, aby, abz, bcx, bcy, bcz, cax, cay, caz, m, scale);
      return;
    }
    // one sample per sub-triangle centroid keeps the covered area exact
    const w = area / (s * s), inv = 1 / s;
    for (let i = 0; i < s; i++) for (let j = 0; j < s - i; j++) {
      let a = (i + 1 / 3) * inv, b = (j + 1 / 3) * inv;
      this.splat(ax + ux * a + vx * b + ox, ay + uy * a + vy * b + oy, az + uz * a + vz * b + oz, nx, ny, nz, m, w);
      if (j < s - i - 1) { a = (i + 2 / 3) * inv; b = (j + 2 / 3) * inv; this.splat(ax + ux * a + vx * b + ox, ay + uy * a + vy * b + oy, az + uz * a + vz * b + oz, nx, ny, nz, m, w); }
    }
  }
  // Cells holding less than `solid` of a face (bars, twigs, wires) let light through.
  finish(solid = 0.22) {
    for (let i = 0; i < this.N; i++) {
      const a = this.area[i]; if (a <= 0) continue; const o = i * 3;
      const cover = Math.min(1, a);
      for (let k = 0; k < 3; k++) { this.alb[o + k] /= a; this.emi[o + k] = (this.emi[o + k] / a) * cover; }
      const l = Math.hypot(this.nrm[o], this.nrm[o + 1], this.nrm[o + 2]);
      if (l > a * 0.5) { this.nrm[o] /= l; this.nrm[o + 1] /= l; this.nrm[o + 2] /= l; this.one[i] = 1; }
      else {
        const X = this.ax, k = X[o] >= X[o + 1] && X[o] >= X[o + 2] ? 0 : X[o + 1] >= X[o + 2] ? 1 : 2;
        this.nrm[o] = this.nrm[o + 1] = this.nrm[o + 2] = 0; this.nrm[o + k] = 1; this.one[i] = 0;
      }
      this.occ[i] = a >= solid ? 1 : 0;
    }
    // A face lying on a cell border can split its area over two layers and fall under the threshold in both.
    const [nx, ny] = this.n, st = [1, nx, nx * ny];
    for (let i = 0; i < this.N; i++) {
      const a = this.area[i]; if (a >= solid || a < solid * 0.4) continue;
      const o = i * 3, k = Math.abs(this.nrm[o]) > 0.7 ? 0 : Math.abs(this.nrm[o + 1]) > 0.7 ? 1 : Math.abs(this.nrm[o + 2]) > 0.7 ? 2 : -1; if (k < 0) continue;
      const j = i + st[k]; if (j < this.N && !this.occ[j] && this.area[j] > 0 && a + this.area[j] >= solid * 1.5) this.occ[i] = 1;
    }
  }
  // March a ray; returns hit voxel or -1. this.tHit holds the distance. The starting cell is ignored.
  trace(x, y, z, dx, dy, dz, maxT) {
    const c = this.cell, inv = 1 / c, nx = this.n[0], ny = this.n[1], nz = this.n[2], occ = this.occ;
    const px = (x - this.min[0]) * inv, py = (y - this.min[1]) * inv, pz = (z - this.min[2]) * inv;
    let i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - px : px - i) * tdx, ty = (dy > 0 ? j + 1 - py : py - j) * tdy, tz = (dz > 0 ? k + 1 - pz : pz - k) * tdz;
    const lim = maxT * inv, sxy = nx * ny; let t = 0, id = i + nx * j + sxy * k;
    const sjn = sj * nx, skn = sk * sxy;
    for (;;) {
      if (tx < ty && tx < tz) { i += si; id += si; t = tx; tx += tdx; if (i < 0 || i >= nx) break; }
      else if (ty < tz) { j += sj; id += sjn; t = ty; ty += tdy; if (j < 0 || j >= ny) break; }
      else { k += sk; id += skn; t = tz; tz += tdz; if (k < 0 || k >= nz) break; }
      if (t > lim) break;
      if (occ[id]) { this.tHit = t * c; return id; }
    }
    this.tHit = maxT; return -1;
  }
}

function sphereDirs(n, turn = 0, shift = 0) {
  const d = new Float32Array(n * 3), ga = Math.PI * (3 - Math.sqrt(5));
  // a fixed tilt per set so that neighbouring probes interleave their rays
  const ct = Math.cos(shift), st = Math.sin(shift);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * ga + turn;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    d[i * 3] = x * ct - y * st; d[i * 3 + 1] = x * st + y * ct; d[i * 3 + 2] = z;
  }
  return d;
}

// For every surface voxel and side, the free point just off the surface from which light is gathered.
function faces(V) {
  if (V.faces) return V.faces;
  const [nx, ny, nz] = V.n, c = V.cell, list = [], p = [0, 0, 0];
  const free = (i, j, k) => i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz || !V.occ[V.idx(i, j, k)];
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let ii = 0; ii < nx; ii++, i++) {
    if (!V.occ[i]) continue;
    let open = 0; for (const [a, b, d] of NB6) if (free(ii + a, j + b, k + d)) open++;
    if (!open) { V.occ[i] = 2; continue; }
    V.centre(i, p);
    if (V.area[i] === 0) { // filled in by another voxeliser: give mixed cells an axis
      const o = i * 3;
      if (V.nrm[o] || V.nrm[o + 1] || V.nrm[o + 2]) V.one[i] = 1;
      else { const f = V.facing; let k = 1; if (f) { const a = Math.abs(f[o]), b = Math.abs(f[o + 1]), d = Math.abs(f[o + 2]); k = a > b && a > d ? 0 : d > b ? 2 : 1; } V.nrm[o + k] = 1; }
    }
    for (let s = 0; s < 2; s++) {
      const sg = s ? -1 : 1, mx = V.nrm[i * 3] * sg, my = V.nrm[i * 3 + 1] * sg, mz = V.nrm[i * 3 + 2] * sg;
      let best = null, bd = 0.2;
      for (const [a, b, d] of NB6) { const w = a * mx + b * my + d * mz; if (w > bd && free(ii + a, j + b, k + d)) { bd = w; best = [a, b, d]; } }
      if (!best) continue;
      // stay close to the surface but inside the free neighbour
      list.push(i, s, p[0] + best[0] * c * 0.75, p[1] + best[1] * c * 0.75, p[2] + best[2] * c * 0.75, mx, my, mz);
    }
  }
  return (V.faces = Float64Array.from(list));
}

// Direct light on voxels -> outgoing radiance per side.
// `skyE` (optional, [c, x, y, z] x 3 as gather() writes) adds unshadowed sky light to the voxels.
export function lightVoxels(V, lights, sun, skyE = null, skyK = 1) {
  const F = faces(V), c = V.cell;
  V.rad.fill(0); V.radB.fill(0);
  for (let f = 0; f < F.length; f += 8) {
    const i = F[f], o = i * 3, x = F[f + 2], y = F[f + 3], z = F[f + 4], mx = F[f + 5], my = F[f + 6], mz = F[f + 7], R = F[f + 1] ? V.radB : V.rad;
    let r = 0, g = 0, b = 0;
    if (sun) {
      const nl = mx * sun.d[0] + my * sun.d[1] + mz * sun.d[2];
      if (nl > 0 && V.trace(x, y, z, sun.d[0], sun.d[1], sun.d[2], 1e3) < 0) { r += sun.c[0] * nl; g += sun.c[1] * nl; b += sun.c[2] * nl; }
    }
    if (skyE) {
      let open = 0;
      for (let q = 0; q < 3; q++) {
        let dx = mx + (q === 0 ? 0.7 : -0.35), dy = my + 0.5, dz = mz + (q === 1 ? 0.6 : q === 2 ? -0.6 : 0);
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        if (V.trace(x, y, z, dx, dy, dz, 30) < 0) open += 1 / 3;
      }
      if (open > 0) {
        const k = open * skyK;
        r += k * Math.max(0, skyE[0] + skyE[1] * mx + skyE[2] * my + skyE[3] * mz);
        g += k * Math.max(0, skyE[4] + skyE[5] * mx + skyE[6] * my + skyE[7] * mz);
        b += k * Math.max(0, skyE[8] + skyE[9] * mx + skyE[10] * my + skyE[11] * mz);
      }
    }
    for (const L of lights) {
      let dx = L.p[0] - x, dy = L.p[1] - y, dz = L.p[2] - z; const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > L.r * L.r) continue;
      const d = Math.sqrt(d2) || 1e-3; dx /= d; dy /= d; dz /= d;
      const nl = mx * dx + my * dy + mz * dz; if (nl <= 0 && d > c * 1.5) continue;
      const q = d2 / (L.r * L.r), w = Math.max(0, 1 - q * q);
      let a = (w * w) / (L.decay && L.decay !== 2 ? Math.pow(Math.max(d, 0.5), L.decay) : Math.max(d2, 0.3));
      if (L.area) a *= Math.max(0, -(dx * L.d[0] + dy * L.d[1] + dz * L.d[2]));
      if (L.co > -1.5) { const cs = -(dx * L.d[0] + dy * L.d[1] + dz * L.d[2]); const t = Math.min(1, Math.max(0, (cs - L.co) / Math.max(1e-4, L.ci - L.co))); a *= t * t * (3 - 2 * t); }
      if (a <= 1e-4) continue;
      a *= Math.max(0.1, nl);
      if (d > c * 2 && V.trace(x, y, z, dx, dy, dz, d - c * 1.5) >= 0) continue;
      r += L.c[0] * a; g += L.c[1] * a; b += L.c[2] * a;
    }
    R[o] = (V.alb[o] * r) / Math.PI + V.emi[o]; R[o + 1] = (V.alb[o + 1] * g) / Math.PI + V.emi[o + 1]; R[o + 2] = (V.alb[o + 2] * b) / Math.PI + V.emi[o + 2];
  }
}

// Free position near a probe buried in geometry, preferring the side its surface faces and the inside of the volume.
function relocate(V, P, x, y, z, v) {
  const c = V.cell, o = v * 3, ctr = [0, 1, 2].map(a => P.min[a] + ((P.n[a] - 1) * P.step[a]) / 2);
  let tx = ctr[0] - x, ty = ctr[1] - y, tz = ctr[2] - z; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;
  let best = null, bs = -1e9;
  for (const r of [1, 1.6, 2.4]) {
    for (const [a, b, d] of NB6) {
      const qx = x + a * c * r, qy = y + b * c * r, qz = z + d * c * r, w = V.at(qx, qy, qz);
      if (w < 0 || V.occ[w]) continue;
      const q = [qx, qy, qz]; let out = 0; for (let k = 0; k < 3; k++) out = Math.max(out, P.min[k] - q[k], q[k] - (P.min[k] + (P.n[k] - 1) * P.step[k]));
      const s = (V.one[v] ? (a * V.nrm[o] + b * V.nrm[o + 1] + d * V.nrm[o + 2]) * 1.5 : 0) + (a * tx + b * ty + d * tz) + b * 0.2 - (out > c * 0.5 ? 3 : 0);
      if (s > bs) { bs = s; best = q; }
    }
    if (best) return best;
  }
  return null;
}

// Gather probes. Output per probe 12 floats: for r,g,b -> [c, x, y, z] such that E(n) = c + dot(xyz, n).
// sky(dx,dy,dz,out) returns radiance arriving from that direction.
export function gather(V, P, sky, { rays = 64, bounces = 2, bounce = 1, maxT = 60, sunDir = null, mode = '', smooth = 2, skyGain = 1 } = {}) {
  const [px, py, pz] = P.n, N = px * py * pz, SETS = 8;
  const sets = Array.from({ length: SETS }, (_, s) => sphereDirs(rays, s * 2.39996 * 7.1, s * 0.83));
  const sh = new Float32Array(N * 12), valid = new Uint8Array(N), vis = new Float32Array(N), sunV = new Float32Array(N).fill(1);
  const hits = new Int32Array(N * rays), tmp = [0, 0, 0], setOf = new Uint8Array(N);
  const skyR = sets.map(d => { const o = new Float32Array(rays * 3); for (let r = 0; r < rays; r++) { sky(d[r * 3], d[r * 3 + 1], d[r * 3 + 2], tmp); o[r * 3] = tmp[0] * skyGain; o[r * 3 + 1] = tmp[1] * skyGain; o[r * 3 + 2] = tmp[2] * skyGain; } return o; });
  const P3 = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = i % px, b = Math.floor(i / px) % py, cc = Math.floor(i / (px * py));
    let x = P.min[0] + a * P.step[0], y = P.min[1] + b * P.step[1], z = P.min[2] + cc * P.step[2];
    const v = V.at(x, y, z);
    if (v >= 0 && V.occ[v]) { const q = relocate(V, P, x, y, z, v); if (!q) continue; [x, y, z] = q; }
    const s = (a * 3 + b * 5 + cc * 7 + ((a * cc) >> 1)) % SETS, dirs = sets[s]; setOf[i] = s;
    let open = 0, back = 0, close = 0;
    for (let r = 0; r < rays; r++) {
      const dx = dirs[r * 3], dy = dirs[r * 3 + 1], dz = dirs[r * 3 + 2], h = V.trace(x, y, z, dx, dy, dz, maxT);
      if (h < 0) { open++; hits[i * rays + r] = -1; continue; }
      const facing = V.nrm[h * 3] * dx + V.nrm[h * 3 + 1] * dy + V.nrm[h * 3 + 2] * dz;
      if (V.one[h] && facing > 0.3) back++;
      if (V.tHit < V.cell * 1.5) close++;
      hits[i * rays + r] = h * 2 + (facing > 0 ? 1 : 0);
    }
    // inside a closed mesh, or wedged in a crevice
    if (back > rays * 0.4 || close > rays * 0.85) continue;
    valid[i] = 1; P3[i * 3] = x; P3[i * 3 + 1] = y; P3[i * 3 + 2] = z; vis[i] = open / rays;
    if (sunDir) sunV[i] = V.trace(x, y, z, sunDir[0], sunDir[1], sunDir[2], 1e3) < 0 ? 1 : 0;
  }
  // Probes that escaped the shell of an interior, or sit sealed inside buildings outdoors, would leak through walls.
  {
    const vs = []; for (let i = 0; i < N; i++) if (valid[i]) vs.push(vis[i]); vs.sort((p, q) => p - q);
    const med = vs[vs.length >> 1] ?? 0;
    if (mode === 'indoor' && med < 0.12) for (let i = 0; i < N; i++) if (valid[i] && vis[i] > Math.max(0.35, med * 6)) valid[i] = 0;
    if (mode === 'outdoor' && med > 0.1) {
      let sealed = 0; for (const q of vs) if (q < 0.02) sealed++;
      if (sealed < vs.length * 0.6) for (let i = 0; i < N; i++) {
        if (!valid[i] || vis[i] >= 0.02) continue;
        let l = 0; for (let r = 0; r < rays; r++) { const h = hits[i * rays + r]; if (h >= 0) { const R = h & 1 ? V.radB : V.rad, o = (h >> 1) * 3; l += R[o] + R[o + 1] + R[o + 2]; } }
        if (l / rays / 3 < 0.004) valid[i] = 0; // lit rooms keep their probes
      }
    }
  }
  // links between neighbouring probes that see each other
  const link = new Int32Array(N * 6).fill(-1), stride = [1, px, px * py];
  for (let i = 0; i < N; i++) {
    if (!valid[i]) continue;
    const co = [i % px, Math.floor(i / px) % py, Math.floor(i / (px * py))];
    for (let a = 0; a < 3; a++) {
      if (co[a] + 1 >= P.n[a]) continue; const j = i + stride[a]; if (!valid[j]) continue;
      let dx = P3[j * 3] - P3[i * 3], dy = P3[j * 3 + 1] - P3[i * 3 + 1], dz = P3[j * 3 + 2] - P3[i * 3 + 2]; const d = Math.hypot(dx, dy, dz);
      if (d > 1e-4) { dx /= d; dy /= d; dz /= d; if (V.trace(P3[i * 3], P3[i * 3 + 1], P3[i * 3 + 2], dx, dy, dz, d) >= 0) continue; }
      link[i * 6 + a * 2] = j; link[j * 6 + a * 2 + 1] = i;
    }
  }
  const blur = (arr, S, passes, k = 0.6) => {
    const t = new Float32Array(arr.length), acc = new Float32Array(S);
    for (let p = 0; p < passes; p++) {
      for (let i = 0; i < N; i++) {
        if (!valid[i]) continue; let w = 1; for (let q = 0; q < S; q++) acc[q] = arr[i * S + q];
        for (let n = 0; n < 6; n++) { const j = link[i * 6 + n]; if (j < 0) continue; w += k; for (let q = 0; q < S; q++) acc[q] += arr[j * S + q] * k; }
        for (let q = 0; q < S; q++) t[i * S + q] = acc[q] / w;
      }
      arr.set(t);
    }
  };
  const direct = V.rad.slice(), directB = V.radB.slice();
  // Cosine-convolved L1: E(n) = pi*mean(L) + (2pi/3)(3/4pi) * sum(L*d*dw) . n
  const w0 = Math.PI / rays, w1 = (2 * Math.PI) / rays;
  const F = faces(V), e = [0, 0, 0], acc = new Float64Array(12);
  // feedback sources per face, found once
  const src = new Int32Array((F.length / 8) * 8), sw = new Float32Array((F.length / 8) * 8);
  for (let f = 0, n = 0; f < F.length; f += 8, n += 8) {
    const g = [0, 1, 2].map(a => Math.min(P.n[a] - 1, Math.max(0, (F[f + 2 + a] + F[f + 5 + a] * P.step[a] * 0.3 - P.min[a]) / P.step[a])));
    const i0 = g.map((q, a) => Math.max(0, Math.min(P.n[a] - 2, Math.floor(q)))), t = g.map((q, a) => q - i0[a]); let ws = 0;
    for (let c = 0; c < 8; c++) {
      const a = c & 1, b = (c >> 1) & 1, d = c >> 2, j = (i0[0] + a) + px * ((i0[1] + b) + py * (i0[2] + d));
      const w = valid[j] ? (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]) : 0; src[n + c] = j; sw[n + c] = w; ws += w;
    }
    if (ws > 1e-4) for (let c = 0; c < 8; c++) sw[n + c] /= ws;
    else { // search one ring further
      let bj = -1, bd = 1e9;
      for (let dz = -1; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) for (let dx = -1; dx <= 2; dx++) {
        const X = i0[0] + dx, Y = i0[1] + dy, Z = i0[2] + dz; if (X < 0 || Y < 0 || Z < 0 || X >= px || Y >= py || Z >= pz) continue;
        const j = X + px * (Y + py * Z); if (!valid[j]) continue; const dd = (X - g[0]) ** 2 + (Y - g[1]) ** 2 + (Z - g[2]) ** 2; if (dd < bd) { bd = dd; bj = j; }
      }
      sw.fill(0, n, n + 8); if (bj >= 0) { src[n] = bj; sw[n] = 1; }
    }
  }
  for (let bnc = 0; bnc < bounces; bnc++) {
    sh.fill(0);
    for (let i = 0; i < N; i++) {
      if (!valid[i]) continue;
      const dirs = sets[setOf[i]], S = skyR[setOf[i]]; acc.fill(0);
      for (let r = 0; r < rays; r++) {
        const h = hits[i * rays + r], dx = dirs[r * 3], dy = dirs[r * 3 + 1], dz = dirs[r * 3 + 2];
        let cr, cg, cb;
        if (h < 0) { cr = S[r * 3]; cg = S[r * 3 + 1]; cb = S[r * 3 + 2]; }
        else { const R = h & 1 ? V.radB : V.rad, o = (h >> 1) * 3; cr = R[o] * bounce; cg = R[o + 1] * bounce; cb = R[o + 2] * bounce; }
        acc[0] += cr; acc[1] += cr * dx; acc[2] += cr * dy; acc[3] += cr * dz;
        acc[4] += cg; acc[5] += cg * dx; acc[6] += cg * dy; acc[7] += cg * dz;
        acc[8] += cb; acc[9] += cb * dx; acc[10] += cb * dy; acc[11] += cb * dz;
      }
      for (let q = 0; q < 12; q++) sh[i * 12 + q] = acc[q] * (q & 3 ? w1 : w0);
    }
    blur(sh, 12, bnc < bounces - 1 ? Math.min(1, smooth) : smooth);
    if (bnc < bounces - 1) {
      // feed gathered irradiance back into the voxels for another bounce
      for (let f = 0, n = 0; f < F.length; f += 8, n += 8) {
        const o = F[f] * 3, R = F[f + 1] ? V.radB : V.rad, D = F[f + 1] ? directB : direct; let r = 0, g = 0, b = 0;
        for (let c = 0; c < 8; c++) { const w = sw[n + c]; if (w <= 0) continue; evalC(sh, src[n + c], F[f + 5], F[f + 6], F[f + 7], e); r += e[0] * w; g += e[1] * w; b += e[2] * w; }
        // cap the loop gain so that bounce > 1 cannot run away
        const cap = Math.min(1, 0.85 / Math.max(bounce * Math.max(V.alb[o], V.alb[o + 1], V.alb[o + 2]), 1e-3));
        R[o] = D[o] + (V.alb[o] * r * cap) / Math.PI; R[o + 1] = D[o + 1] + (V.alb[o + 1] * g * cap) / Math.PI; R[o + 2] = D[o + 2] + (V.alb[o + 2] * b * cap) / Math.PI;
      }
    }
  }
  blur(vis, 1, Math.min(smooth, 2)); blur(sunV, 1, Math.min(smooth, 1), 0.3);
  dilate(sh, valid, P.n, 12); dilate(vis, valid, P.n, 1); dilate(sunV, valid, P.n, 1);
  return { sh, vis, sun: sunV, valid, link };
}
// L1 of a whole environment function, in gather()'s units.
export function envSH(sky, rays = 64) {
  const d = sphereDirs(rays), sh = new Float32Array(12), t = [0, 0, 0], w0 = Math.PI / rays;
  for (let r = 0; r < rays; r++) {
    const x = d[r * 3], y = d[r * 3 + 1], z = d[r * 3 + 2]; sky(x, y, z, t);
    for (let c = 0; c < 3; c++) { const q = c * 4, L = t[c] * w0; sh[q] += L; sh[q + 1] += 2 * L * x; sh[q + 2] += 2 * L * y; sh[q + 3] += 2 * L * z; }
  }
  return sh;
}
function evalC(sh, i, x, y, z, out) {
  for (let c = 0; c < 3; c++) { const q = i * 12 + c * 4; out[c] = Math.max(0, sh[q] + sh[q + 1] * x + sh[q + 2] * y + sh[q + 3] * z); }
  return out;
}
function dilate(sh, valid, [px, py, pz], S) {
  let v = valid.slice(); const acc = new Float32Array(S);
  for (let pass = 0; pass < 12; pass++) {
    const nv = v.slice(); let left = 0;
    for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
      const id = i + px * (j + py * k); if (v[id]) continue;
      acc.fill(0); let n = 0;
      for (const [a, b, c] of NB6) {
        const x = i + a, y = j + b, z = k + c; if (x < 0 || y < 0 || z < 0 || x >= px || y >= py || z >= pz) continue;
        const o = x + px * (y + py * z); if (!v[o]) continue; n++;
        for (let q = 0; q < S; q++) acc[q] += sh[o * S + q];
      }
      if (n) { for (let q = 0; q < S; q++) sh[id * S + q] = acc[q] / n; nv[id] = 1; } else left++;
    }
    v = nv; if (!left) break;
  }
}
const toKit = s => { const o = new Float32Array(s.length); for (let i = 0; i < s.length; i += 12) for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) o[i + q * 3 + c] = s[i + c * 4 + q]; return o; };

// ---------------------------------------------------------------- scene adapter
const texAvg = new WeakMap();
function textureAverage(t) {
  if (texAvg.has(t)) return texAvg.get(t);
  let r = [0.45, 0.45, 0.45];
  try {
    const img = t.image;
    if (img?.data && img.width) {
      const n = img.width * img.height, s = img.data.length / n, k = img.data instanceof Uint8Array ? 1 / 255 : 1; const acc = [0, 0, 0]; let c = 0;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 256))) { for (let q = 0; q < 3; q++) acc[q] += img.data[i * s + Math.min(q, s - 1)] * k; c++; }
      r = acc.map(v => v / c);
    } else if (img && typeof OffscreenCanvas !== 'undefined') {
      const cv = new OffscreenCanvas(8, 8), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; r = [0, 0, 0]; for (let i = 0; i < 64; i++) for (let q = 0; q < 3; q++) r[q] += d[i * 4 + q] / 255 / 64;
    }
    if (t.colorSpace === THREE.SRGBColorSpace) r = r.map(v => Math.pow(v, 2.2));
  } catch { /* unreadable image */ }
  texAvg.set(t, r); return r;
}
const EMIT_CAP = 1.5;
// [albedo rgb, emission rgb, coverage, two-sided] of a material, or null when light passes through it.
export function materialLight(m) {
  if (!m || m.visible === false) return null;
  const u = m.userData || {};
  if (u.noGI || u.family === 'glass' || u.family === 'particle' || u.family === 'hologram' || u.family === 'shield') return null;
  if (m.transparent && (m.opacity < 0.6 || m.depthWrite === false)) return null;
  if (m.transmission > 0.5) return null;
  if ((m.isShaderMaterial || m.isRawShaderMaterial) && !u.avg) return null;
  let a = u.avg;
  if (!a) { const c = m.color || { r: 0.5, g: 0.5, b: 0.5 }, t = m.map ? textureAverage(m.map) : [1, 1, 1]; a = [c.r * t[0], c.g * t[1], c.b * t[2]]; }
  const metal = (m.metalness || 0) > 0.5 ? 0.6 : 1;
  let e = u.emit;
  if (!e) {
    if (m.isMeshBasicMaterial) return u.family === 'emissive' ? [0, 0, 0, a[0] * 0.5, a[1] * 0.5, a[2] * 0.5] : null;
    const k = (m.emissiveIntensity ?? 1) * (m.emissiveMap ? 0.25 : 0.6); e = m.emissive ? [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k] : [0, 0, 0];
  }
  // Lamp bulbs and flames are usually paired with a light; keep their own emission from dominating.
  const el = luminance(e[0], e[1], e[2]); if (el > EMIT_CAP) { const k = (EMIT_CAP + Math.log(1 + el - EMIT_CAP) * 0.5) / el; e = [e[0] * k, e[1] * k, e[2] * k]; }
  const cover = m.alphaTest > 0 || m.alphaMap ? 0.5 : 1, two = m.side === THREE.DoubleSide || m.side === THREE.BackSide ? 1 : 0;
  if (m.isMeshBasicMaterial) return [0, 0, 0, e[0], e[1], e[2], cover, 1];
  return [Math.min(0.8, a[0] * metal), Math.min(0.8, a[1] * metal), Math.min(0.8, a[2] * metal), e[0], e[1], e[2], cover, two];
}
const skip = o => { for (let p = o; p; p = p.parent) { const k = p.userData?.kit; if (k && (k.noGI || k.dynamic || k.character)) return true; if (p.userData?.noGI || p.userData?.fx) return true; if (p.isBone) return true; } return false; };
function staticMeshes(root) {
  const out = []; root.updateMatrixWorld(true);
  root.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && !skip(o)) out.push(o); });
  return out;
}
// Bounds of the static scene, ignoring huge ground planes and backdrops.
export function sceneBounds(root, around = null, limit = 60) {
  const b = new THREE.Box3(), t = new THREE.Box3(), s = new THREE.Vector3();
  for (const o of staticMeshes(root)) {
    const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!materialLight(m)) continue;
    if (o.isInstancedMesh) { if (!o.boundingBox) o.computeBoundingBox(); t.copy(o.boundingBox).applyMatrix4(o.matrixWorld); }
    else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); }
    t.getSize(s); if (Math.max(s.x, s.z) > limit * 3) continue;
    b.union(t);
  }
  if (b.isEmpty()) return null;
  if (around) { const c = new THREE.Box3(new THREE.Vector3(around.x - limit / 2, around.y - limit / 2, around.z - limit / 2), new THREE.Vector3(around.x + limit / 2, around.y + limit / 2, around.z + limit / 2)); b.intersect(c); }
  return b.isEmpty() ? null : b;
}

export function voxelize(root, V, budget = 400000) {
  const meshes = staticMeshes(root);
  let total = 0; for (const o of meshes) { const g = o.geometry; total += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? Math.min(o.count, 256) : 1); }
  const stride = Math.max(1, Math.ceil(total / budget)), big = V.cell * V.cell * 0.25;
  const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), bb = new THREE.Box3(), _sz = new THREE.Vector3();
  const vb = new THREE.Box3(new THREE.Vector3(...V.min), new THREE.Vector3(...V.max));
  for (const o of meshes) {
    const g = o.geometry, pos = g.attributes.position, index = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    const count = index ? index.count : pos.count;
    const groups = Array.isArray(o.material) ? g.groups : [{ start: g.drawRange.start, count: Math.min(count, g.drawRange.count), materialIndex: 0 }];
    const infos = groups.map(gr => materialLight(Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material));
    if (!infos.some(Boolean)) continue;
    g.boundingBox.getSize(_sz); const ext = [_sz.x, _sz.y, _sz.z].sort((a, b) => b - a);
    if (!o.isInstancedMesh && (ext[1] * o.matrixWorld.getMaxScaleOnAxis() < V.cell * 0.5 || !bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(vb))) continue;
    const n = pos.count, P = new Float32Array(n * 3), W = new Float32Array(n * 3);
    if (!pos.isInterleavedBufferAttribute && !pos.normalized && pos.itemSize === 3) P.set(pos.array.subarray(0, n * 3));
    else for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); }
    const inst = o.isInstancedMesh ? Math.min(o.count, 256) : 1, ia = index ? index.array : null;
    for (let s = 0; s < inst; s++) {
      if (o.isInstancedMesh) { o.getMatrixAt(s, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
      if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(vb)) continue;
      if (ext[1] * M.getMaxScaleOnAxis() < V.cell * 0.5) continue;
      const e = M.elements;
      for (let i = 0; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; W[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      groups.forEach((gr, gi) => {
        const mi = infos[gi]; if (!mi) return;
        const end = Math.min(gr.start + gr.count, count), st = end - gr.start > 3000 ? stride : 1;
        for (let t = gr.start, q = 0; t + 2 < end; t += 3, q++) {
          const a = (ia ? ia[t] : t) * 3, b = (ia ? ia[t + 1] : t + 1) * 3, c = (ia ? ia[t + 2] : t + 2) * 3;
          let k = 1;
          if (st > 1) { // thin out only small triangles; walls merged into the same mesh must survive
            const ux = W[b] - W[a], uy = W[b + 1] - W[a + 1], uz = W[b + 2] - W[a + 2], vx = W[c] - W[a], vy = W[c + 1] - W[a + 1], vz = W[c + 2] - W[a + 2];
            if (ux * ux + uy * uy + uz * uz < big && vx * vx + vy * vy + vz * vz < big) { if (q % st) continue; k = st; }
          }
          V.tri(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2], mi, k);
        }
      });
    }
  }
  V.finish();
  return V;
}

// Converts light handles (core/lightlist.js) for the solver.
export const solverLights = items => items.filter(l => l.power > 0 && l.desc.bounce > 0 && l.desc.only !== 'chars' && !l.isFlash).map(l => {
  const k = l.power * l.desc.bounce * l.diffuse;
  return { p: l.world.toArray(), d: l.worldDir.toArray(), c: [l.color.r * k, l.color.g * k, l.color.b * k], r: l.range, co: l.cosOuter, ci: l.cosInner, decay: l.desc.decay, area: l.type === 'area' };
});

// Solve an irradiance volume for `root`.
// o: { bounds:[6]|Box3, probes, rays, bounces, bounce, saturation, lights:[handles], sun:{dir,color}|null, sky:(x,y,z,out)=>radiance | sh, outdoor, indoor }
// The result carries `voxels` for visibility queries.
export function solveIrradiance(root, o = {}) {
  let b = o.bounds; if (b && !b.isBox3) b = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  b = b ? b.clone() : sceneBounds(root, o.around); if (!b) return null;
  const size = b.getSize(new THREE.Vector3());
  for (const a of ['x', 'y', 'z']) if (size[a] < 1) { b.min[a] -= 0.5; b.max[a] += a === 'y' ? 3 : 0.5; }
  b.getSize(size);
  const vol = size.x * size.y * size.z, maxProbes = o.probes || 1500;
  const step = Math.max(o.minStep || 0.5, Math.cbrt(vol / maxProbes));
  const n = [size.x, size.y, size.z].map(s => Math.max(2, Math.min(48, Math.round(s / step) + 1)));
  // keep outer probes just inside the bounds so they do not sit in walls
  const inset = [size.x, size.y, size.z].map((s, i) => Math.min(s / n[i] * 0.4, 0.4));
  const st = [size.x, size.y, size.z].map((s, i) => (s - 2 * inset[i]) / (n[i] - 1));
  const min = b.min.toArray().map((v, i) => v + inset[i]);
  const cell = Math.max(0.12, Math.min(step / 3, 1.5), Math.cbrt(vol / (o.voxels || 250000))), pad = cell * 3;
  const V = o.reuse || voxelize(root, new Voxels([b.min.x - pad, b.min.y - pad, b.min.z - pad], [b.max.x + pad, b.max.y + pad, b.max.z + pad], cell));
  let filled = 0; for (let i = 0; i < V.N; i++) filled += V.occ[i] ? 1 : 0;
  if (!filled) return null;
  // Repeated bounces multiply saturation; tame the albedo the solver bounces off.
  if (!V.tamed) {
    V.tamed = true; const sat = o.saturation ?? 0.75;
    for (let i = 0; i < V.N; i++) if (V.occ[i]) { const q = i * 3, l = luminance(V.alb[q], V.alb[q + 1], V.alb[q + 2]); for (let c = 0; c < 3; c++) V.alb[q + c] = Math.max(0, l + (V.alb[q + c] - l) * sat); }
  }
  const sky = typeof o.sky === 'function' ? o.sky : ((sh => (x, y, z, out) => shRadiance(sh, x, y, z, out))(o.sky || new Float32Array(12)));
  const sun = o.sun ? { d: o.sun.dir, c: o.sun.color } : null;
  const lights = o.lights?.[0]?.world ? solverLights(o.lights) : o.lights || [];
  // Sky bounce arrives through the feedback between gather passes; adding it up front would count it twice.
  lightVoxels(V, lights, sun, o.skyBounce > 0 ? envSH(sky) : null, o.skyBounce ?? 0);
  // Rays leaving the volume downward land on sunlit ground rather than on the panorama's lower half.
  let outside = sky;
  if (o.outdoor || (o.indoor && o.ground !== false)) {
    const up = envSH(sky), E = [0, 1, 2].map(c => Math.max(0, up[c * 4] + up[c * 4 + 2]) + (sun ? sun.c[c] * Math.max(sun.d[1], 0) : 0));
    let alb = [0, 0, 0], cnt = 0; for (let i = 0; i < V.N; i++) if (V.occ[i] === 1) { cnt++; for (let c = 0; c < 3; c++) alb[c] += V.alb[i * 3 + c]; }
    const g = E.map((e, c) => (e * (o.indoor ? 0.22 : cnt ? Math.min(alb[c] / cnt, 0.5) : 0.25) * 0.7) / Math.PI);
    outside = (x, y, z, out) => { if (y >= 0) return sky(x, y, z, out); out[0] = g[0]; out[1] = g[1]; out[2] = g[2]; return out; };
  }
  const r = gather(V, { min, step: st, n }, outside, { rays: o.rays || 64, bounces: o.bounces || 4, bounce: o.bounce ?? 1, maxT: Math.max(size.x, size.y, size.z) * 1.5, sunDir: sun?.d,
    mode: o.outdoor ? 'outdoor' : o.indoor ? 'indoor' : '', smooth: o.smooth ?? 2, skyGain: o.skyGain ?? 1 });
  const v = { min, step: st, dims: n, sh: toKit(r.sh), vis: r.vis, sun: sun ? r.sun : null, intensity: o.intensity ?? 1, fade: Math.max(...st) * 1.5, solved: true };
  // Walls lie outside the outer probes. Hold the edge values across them before fading to the open sky.
  v.margin = Math.max(...inset) + (o.indoor ? Math.max(1.5, ...st) : cell * 2);
  Object.defineProperty(v, 'voxels', { value: V, enumerable: false });
  Object.defineProperty(v, 'valid', { value: r.valid, enumerable: false });
  return v;
}
// Is the segment between two points free in a solved volume?
export function visible(v, ax, ay, az, bx, by, bz) {
  const V = v?.voxels; if (!V) return true;
  let dx = bx - ax, dy = by - ay, dz = bz - az; const d = Math.hypot(dx, dy, dz); if (d < V.cell * 3) return true;
  dx /= d; dy /= d; dz /= d; const s = V.cell;
  return V.trace(ax + dx * s, ay + dy * s, az + dz * s, dx, dy, dz, d - s * 3) < 0;
}
