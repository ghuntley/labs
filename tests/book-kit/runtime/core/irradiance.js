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
  for (let i = 0; i < n; i++) { const l = luminance(v.sh[i * 12], v.sh[i * 12 + 1], v.sh[i * 12 + 2]); if (l > 1e-5) { s += l; c++; } }
  return c ? (s / c) * (v.intensity ?? 1) : 0;
}
// Radiance arriving from direction d that is consistent with L1 irradiance coefficients.
export function shRadiance(sh, x, y, z, out = [0, 0, 0]) {
  for (let c = 0; c < 3; c++) out[c] = Math.max(0, sh[c] + 1.5 * (sh[3 + c] * x + sh[6 + c] * y + sh[9 + c] * z)) / Math.PI;
  return out;
}

// ---------------------------------------------------------------- voxel scene
export class Voxels {
  constructor(min, max, cell) {
    this.min = min; this.cell = cell;
    this.n = [0, 1, 2].map(i => Math.max(1, Math.ceil((max[i] - min[i]) / cell)));
    const N = (this.N = this.n[0] * this.n[1] * this.n[2]);
    this.occ = new Uint8Array(N);
    this.alb = new Float32Array(N * 3);
    this.emi = new Float32Array(N * 3);
    this.nrm = new Float32Array(N * 3);
    this.rad = new Float32Array(N * 3);
    this.cnt = new Uint16Array(N);
  }
  idx(x, y, z) { return x + this.n[0] * (y + this.n[1] * z); }
  at(x, y, z) {
    const i = Math.floor((x - this.min[0]) / this.cell), j = Math.floor((y - this.min[1]) / this.cell), k = Math.floor((z - this.min[2]) / this.cell);
    return i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2] ? -1 : this.idx(i, j, k);
  }
  splat(x, y, z, nx, ny, nz, m) {
    const i = this.at(x, y, z); if (i < 0) return;
    const c = this.cnt[i]; if (c > 250) return;
    this.occ[i] = 1; this.cnt[i] = c + 1;
    const o = i * 3;
    this.alb[o] += m[0]; this.alb[o + 1] += m[1]; this.alb[o + 2] += m[2];
    this.emi[o] += m[3]; this.emi[o + 1] += m[4]; this.emi[o + 2] += m[5];
    this.nrm[o] += nx; this.nrm[o + 1] += ny; this.nrm[o + 2] += nz;
  }
  tri(ax, ay, az, bx, by, bz, cx, cy, cz, m) {
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if (l < 1e-10) return; nx /= l; ny /= l; nz /= l;
    const e = Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(cx - bx, cy - by, cz - bz));
    const mx = this.max || (this.max = this.min.map((v, i) => v + this.n[i] * this.cell));
    if (Math.max(ax, bx, cx) < this.min[0] || Math.min(ax, bx, cx) > mx[0] || Math.max(ay, by, cy) < this.min[1] || Math.min(ay, by, cy) > mx[1] || Math.max(az, bz, cz) < this.min[2] || Math.min(az, bz, cz) > mx[2]) return;
    const s = Math.ceil(e / (this.cell * 0.7));
    if (s <= 1) { this.splat((ax + bx + cx) / 3, (ay + by + cy) / 3, (az + bz + cz) / 3, nx, ny, nz, m); return; }
    if (s > 48) { // subdivide big triangles so off-volume parts are skipped
      const abx = (ax + bx) / 2, aby = (ay + by) / 2, abz = (az + bz) / 2, bcx = (bx + cx) / 2, bcy = (by + cy) / 2, bcz = (bz + cz) / 2, cax = (cx + ax) / 2, cay = (cy + ay) / 2, caz = (cz + az) / 2;
      if (e > 1e5) return;
      this.tri(ax, ay, az, abx, aby, abz, cax, cay, caz, m); this.tri(abx, aby, abz, bx, by, bz, bcx, bcy, bcz, m);
      this.tri(cax, cay, caz, bcx, bcy, bcz, cx, cy, cz, m); this.tri(abx, aby, abz, bcx, bcy, bcz, cax, cay, caz, m);
      return;
    }
    for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
      const a = i / s, b = j / s;
      // pull samples slightly inward so faces on voxel borders stay in one layer
      this.splat(ax + ux * a + vx * b - nx * this.cell * 0.05, ay + uy * a + vy * b - ny * this.cell * 0.05, az + uz * a + vz * b - nz * this.cell * 0.05, nx, ny, nz, m);
    }
  }
  finish() {
    for (let i = 0; i < this.N; i++) {
      const c = this.cnt[i]; if (!c) continue; const o = i * 3;
      for (let k = 0; k < 3; k++) { this.alb[o + k] /= c; this.emi[o + k] /= c; }
      const l = Math.hypot(this.nrm[o], this.nrm[o + 1], this.nrm[o + 2]);
      if (l > c * 0.3) { this.nrm[o] /= l; this.nrm[o + 1] /= l; this.nrm[o + 2] /= l; } else { this.nrm[o] = this.nrm[o + 1] = this.nrm[o + 2] = 0; }
    }
  }
  // March a ray; returns hit voxel or -1. this.tHit holds the distance.
  trace(x, y, z, dx, dy, dz, maxT) {
    const c = this.cell, inv = 1 / c, [nx, ny, nz] = this.n;
    const px = (x - this.min[0]) * inv, py = (y - this.min[1]) * inv, pz = (z - this.min[2]) * inv;
    let i = Math.floor(px), j = Math.floor(py), k = Math.floor(pz);
    const si = dx > 0 ? 1 : -1, sj = dy > 0 ? 1 : -1, sk = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
    let tx = (dx > 0 ? i + 1 - px : px - i) * tdx, ty = (dy > 0 ? j + 1 - py : py - j) * tdy, tz = (dz > 0 ? k + 1 - pz : pz - k) * tdz;
    const lim = maxT * inv; let t = 0;
    const sxy = nx * ny;
    while (t <= lim) {
      if (tx < ty && tx < tz) { i += si; t = tx; tx += tdx; } else if (ty < tz) { j += sj; t = ty; ty += tdy; } else { k += sk; t = tz; tz += tdz; }
      if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) break;
      if (t > lim) break;
      const id = i + nx * j + sxy * k;
      if (this.occ[id]) { this.tHit = t * c; return id; }
    }
    this.tHit = maxT; return -1;
  }
}

function sphereDirs(n) {
  const d = new Float32Array(n * 3), ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * ga; d[i * 3] = Math.cos(a) * r; d[i * 3 + 1] = y; d[i * 3 + 2] = Math.sin(a) * r; }
  return d;
}

// Direct light on voxels -> outgoing radiance.
// `skyE` (optional, [c, x, y, z] x 3 as gather() writes) adds unshadowed sky light to the voxels.
export function lightVoxels(V, lights, sun, skyE = null, skyK = 1) {
  const [nx, ny, nz] = V.n, c = V.cell;
  for (let k = 0, i = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let ii = 0; ii < nx; ii++, i++) {
    if (!V.occ[i]) continue;
    const o = i * 3;
    // only surface voxels
    if (ii > 0 && j > 0 && k > 0 && ii < nx - 1 && j < ny - 1 && k < nz - 1 && V.occ[i - 1] && V.occ[i + 1] && V.occ[i - nx] && V.occ[i + nx] && V.occ[i - nx * ny] && V.occ[i + nx * ny]) { V.occ[i] = 2; continue; }
    const x = V.min[0] + (ii + 0.5) * c, y = V.min[1] + (j + 0.5) * c, z = V.min[2] + (k + 0.5) * c;
    const mx = V.nrm[o], my = V.nrm[o + 1], mz = V.nrm[o + 2], hasN = mx || my || mz;
    let r = 0, g = 0, b = 0;
    if (sun) {
      const nl = hasN ? Math.max(0, mx * sun.d[0] + my * sun.d[1] + mz * sun.d[2]) : 0.5;
      if (nl > 0 && V.trace(x + sun.d[0] * c * 0.5, y + sun.d[1] * c * 0.5, z + sun.d[2] * c * 0.5, sun.d[0], sun.d[1], sun.d[2], 1e3) < 0) { r += sun.c[0] * nl; g += sun.c[1] * nl; b += sun.c[2] * nl; }
    }
    if (skyE) {
      // how open the voxel is, from three rays leaning around its normal
      let open = 0;
      const ux = hasN ? mx : 0, uy = hasN ? my : 1, uz = hasN ? mz : 0;
      for (let q = 0; q < 3; q++) {
        let dx = ux + (q === 0 ? 0.7 : -0.35), dy = uy + 0.5, dz = uz + (q === 1 ? 0.6 : q === 2 ? -0.6 : 0);
        const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        if (V.trace(x + dx * c, y + dy * c, z + dz * c, dx, dy, dz, 30) < 0) open += 1 / 3;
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
      const q = d2 / (L.r * L.r), w = Math.max(0, 1 - q * q);
      let a = (w * w) / (L.decay && L.decay !== 2 ? Math.pow(Math.max(d, 0.5), L.decay) : Math.max(d2, 0.25));
      if (L.area) a *= Math.max(0, -(dx * L.d[0] + dy * L.d[1] + dz * L.d[2]));
      if (L.co > -1.5) { const cs = -(dx * L.d[0] + dy * L.d[1] + dz * L.d[2]); const t = Math.min(1, Math.max(0, (cs - L.co) / Math.max(1e-4, L.ci - L.co))); a *= t * t * (3 - 2 * t); }
      if (a <= 0) continue;
      a *= hasN ? Math.max(0.15, mx * dx + my * dy + mz * dz) : 0.6;
      if (d > c * 2 && V.trace(x + dx * c, y + dy * c, z + dz * c, dx, dy, dz, d - c * 2) >= 0) continue;
      r += L.c[0] * a; g += L.c[1] * a; b += L.c[2] * a;
    }
    V.rad[o] = (V.alb[o] * r) / Math.PI + V.emi[o]; V.rad[o + 1] = (V.alb[o + 1] * g) / Math.PI + V.emi[o + 1]; V.rad[o + 2] = (V.alb[o + 2] * b) / Math.PI + V.emi[o + 2];
  }
}

// Gather probes. Output per probe 12 floats: for r,g,b -> [c, x, y, z] such that E(n) = c + dot(xyz, n).
// sky(dx,dy,dz,out) returns radiance arriving from that direction.
export function gather(V, P, sky, { rays = 64, bounces = 2, bounce = 1, maxT = 60, sunDir = null } = {}) {
  const [px, py, pz] = P.n, N = px * py * pz, dirs = sphereDirs(rays);
  const sh = new Float32Array(N * 12), valid = new Uint8Array(N), vis = new Float32Array(N), sunV = new Float32Array(N).fill(1);
  const hits = new Int32Array(N * rays), tmp = [0, 0, 0];
  const skyR = new Float32Array(rays * 3);
  for (let r = 0; r < rays; r++) { sky(dirs[r * 3], dirs[r * 3 + 1], dirs[r * 3 + 2], tmp); skyR.set(tmp, r * 3); }
  const pos = i => { const a = i % px, b = Math.floor(i / px) % py, c = Math.floor(i / (px * py)); return [P.min[0] + a * P.step[0], P.min[1] + b * P.step[1], P.min[2] + c * P.step[2]]; };
  const P3 = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    let [x, y, z] = pos(i);
    let v = V.at(x, y, z);
    if (v >= 0 && V.occ[v]) { // nudge out of geometry
      let ok = false; const s = V.cell * 1.2;
      for (const [ox, oy, oz] of [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 2, 0]]) {
        const w = V.at(x + ox * s, y + oy * s, z + oz * s);
        if (w >= 0 && !V.occ[w]) { x += ox * s; y += oy * s; z += oz * s; ok = true; break; }
      }
      if (!ok) continue;
    }
    valid[i] = 1; P3[i * 3] = x; P3[i * 3 + 1] = y; P3[i * 3 + 2] = z;
    let open = 0;
    for (let r = 0; r < rays; r++) { const h = V.trace(x, y, z, dirs[r * 3], dirs[r * 3 + 1], dirs[r * 3 + 2], maxT); hits[i * rays + r] = h; if (h < 0) open++; }
    vis[i] = open / rays;
    if (sunDir) sunV[i] = V.trace(x, y, z, sunDir[0], sunDir[1], sunDir[2], 1e3) < 0 ? 1 : 0;
  }
  const direct = V.rad.slice();
  // Cosine-convolved L1: E(n) = pi*mean(L) + (2pi/3)(3/4pi) * sum(L*d*dw) . n
  const w0 = Math.PI / rays, w1 = (2 * Math.PI) / rays;
  for (let bnc = 0; bnc < bounces; bnc++) {
    sh.fill(0);
    for (let i = 0; i < N; i++) {
      if (!valid[i]) continue;
      const o = i * 12;
      for (let r = 0; r < rays; r++) {
        const h = hits[i * rays + r], dx = dirs[r * 3], dy = dirs[r * 3 + 1], dz = dirs[r * 3 + 2];
        let cr, cg, cb;
        if (h < 0) { cr = skyR[r * 3]; cg = skyR[r * 3 + 1]; cb = skyR[r * 3 + 2]; }
        else { cr = V.rad[h * 3] * bounce; cg = V.rad[h * 3 + 1] * bounce; cb = V.rad[h * 3 + 2] * bounce; }
        for (let ch = 0; ch < 3; ch++) { const L = ch === 0 ? cr : ch === 1 ? cg : cb, q = o + ch * 4, L1 = L * w1; sh[q] += L * w0; sh[q + 1] += L1 * dx; sh[q + 2] += L1 * dy; sh[q + 3] += L1 * dz; }
      }
    }
    if (bnc < bounces - 1) {
      // feed gathered irradiance back into the voxels for another bounce
      const [nx, ny] = V.n, e = [0, 0, 0];
      for (let i = 0; i < V.N; i++) {
        if (V.occ[i] !== 1) continue;
        const a = i % nx, b = Math.floor(i / nx) % ny, c = Math.floor(i / (nx * ny)), o = i * 3;
        const x = V.min[0] + (a + 0.5) * V.cell + V.nrm[o] * V.cell, y = V.min[1] + (b + 0.5) * V.cell + V.nrm[o + 1] * V.cell, z = V.min[2] + (c + 0.5) * V.cell + V.nrm[o + 2] * V.cell;
        const ia = Math.min(px - 1, Math.max(0, Math.round((x - P.min[0]) / P.step[0]))), ib = Math.min(py - 1, Math.max(0, Math.round((y - P.min[1]) / P.step[1]))), ic = Math.min(pz - 1, Math.max(0, Math.round((z - P.min[2]) / P.step[2])));
        const pi = ia + px * (ib + py * ic); if (!valid[pi]) continue;
        evalC(sh, pi, V.nrm[o], V.nrm[o + 1], V.nrm[o + 2], e);
        for (let ch = 0; ch < 3; ch++) V.rad[o + ch] = direct[o + ch] + (V.alb[o + ch] * e[ch]) / Math.PI;
      }
    }
  }
  dilate(sh, valid, P.n, 12); dilate(vis, valid, P.n, 1); dilate(sunV, valid, P.n, 1);
  return { sh, vis, sun: sunV, valid };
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
  for (let pass = 0; pass < 8; pass++) {
    const nv = v.slice(); let left = 0;
    for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
      const id = i + px * (j + py * k); if (v[id]) continue;
      acc.fill(0); let n = 0;
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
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
      const cv = new OffscreenCanvas(4, 4), g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 4, 4);
      const d = g.getImageData(0, 0, 4, 4).data; r = [0, 0, 0]; for (let i = 0; i < 16; i++) for (let q = 0; q < 3; q++) r[q] += d[i * 4 + q] / 255 / 16;
    }
    if (t.colorSpace === THREE.SRGBColorSpace) r = r.map(v => Math.pow(v, 2.2));
  } catch { /* unreadable image */ }
  texAvg.set(t, r); return r;
}
// [albedo rgb, emission rgb] of a material, or null when light passes through it.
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
  return [Math.min(0.85, a[0] * metal), Math.min(0.85, a[1] * metal), Math.min(0.85, a[2] * metal), e[0], e[1], e[2]];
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

export function voxelize(root, V, budget = 300000) {
  const meshes = staticMeshes(root);
  let total = 0; for (const o of meshes) { const g = o.geometry; total += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? Math.min(o.count, 256) : 1); }
  const stride = Math.max(1, Math.ceil(total / budget));
  const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), bb = new THREE.Box3();
  const vb = new THREE.Box3(new THREE.Vector3(...V.min), new THREE.Vector3(...V.min.map((v, i) => v + V.n[i] * V.cell)));
  for (const o of meshes) {
    const g = o.geometry, pos = g.attributes.position, index = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    const count = index ? index.count : pos.count;
    const groups = Array.isArray(o.material) ? g.groups : [{ start: g.drawRange.start, count: Math.min(count, g.drawRange.count), materialIndex: 0 }];
    const infos = groups.map(gr => materialLight(Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material));
    if (!infos.some(Boolean)) continue;
    const n = pos.count, P = new Float32Array(n * 3), W = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); }
    const inst = o.isInstancedMesh ? Math.min(o.count, 256) : 1, ia = index ? index.array : null;
    for (let s = 0; s < inst; s++) {
      if (o.isInstancedMesh) { o.getMatrixAt(s, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
      if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(vb)) continue;
      const e = M.elements;
      for (let i = 0; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; W[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      groups.forEach((gr, gi) => {
        const mi = infos[gi]; if (!mi) return;
        const end = Math.min(gr.start + gr.count, count), st = end - gr.start > 3000 ? stride : 1;
        for (let t = gr.start; t + 2 < end; t += 3 * st) {
          const a = (ia ? ia[t] : t) * 3, b = (ia ? ia[t + 1] : t + 1) * 3, c = (ia ? ia[t + 2] : t + 2) * 3;
          V.tri(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2], mi);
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
// o: { bounds:[6]|Box3, probes, rays, bounces, bounce, lights:[handles], sun:{dir,color}|null, sky:(x,y,z,out)=>radiance | sh }
// The result carries `voxels` for visibility queries.
export function solveIrradiance(root, o = {}) {
  let b = o.bounds; if (b && !b.isBox3) b = new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  b = b ? b.clone() : sceneBounds(root, o.around); if (!b) return null;
  const size = b.getSize(new THREE.Vector3());
  for (const a of ['x', 'y', 'z']) if (size[a] < 1) { b.min[a] -= 0.5; b.max[a] += a === 'y' ? 3 : 0.5; }
  b.getSize(size);
  const vol = size.x * size.y * size.z, maxProbes = o.probes || 1500;
  const step = Math.max(o.minStep || 0.5, Math.cbrt(vol / maxProbes));
  const n = [size.x, size.y, size.z].map(s => Math.max(2, Math.min(40, Math.round(s / step) + 1)));
  // keep outer probes just inside the bounds so they do not sit in walls
  const inset = [size.x, size.y, size.z].map((s, i) => Math.min(s / n[i] * 0.3, 0.3));
  const st = [size.x, size.y, size.z].map((s, i) => (s - 2 * inset[i]) / (n[i] - 1));
  const min = b.min.toArray().map((v, i) => v + inset[i]);
  const cell = Math.max(0.15, Math.min(step / 3, 1.5), Math.cbrt(vol / (o.voxels || 250000))), pad = cell * 2;
  const V = o.reuse || voxelize(root, new Voxels([b.min.x - pad, b.min.y - pad, b.min.z - pad], [b.max.x + pad, b.max.y + pad, b.max.z + pad], cell));
  let filled = 0; for (let i = 0; i < V.N; i++) filled += V.occ[i] ? 1 : 0;
  if (!filled) return null;
  for (let i = 0; i < V.N; i++) if (V.occ[i]) V.occ[i] = 1;
  V.rad.fill(0);
  const sky = typeof o.sky === 'function' ? o.sky : ((sh => (x, y, z, out) => shRadiance(sh, x, y, z, out))(o.sky || new Float32Array(12)));
  const sun = o.sun ? { d: o.sun.dir, c: o.sun.color } : null;
  const lights = o.lights?.[0]?.world ? solverLights(o.lights) : o.lights || [];
  lightVoxels(V, lights, sun, envSH(sky), o.skyBounce ?? 0.6);
  const r = gather(V, { min, step: st, n }, sky, { rays: o.rays || 64, bounces: o.bounces || 3, bounce: o.bounce ?? 1, maxT: Math.max(size.x, size.y, size.z), sunDir: sun?.d });
  const v = { min, step: st, dims: n, sh: toKit(r.sh), vis: r.vis, sun: sun ? r.sun : null, intensity: o.intensity ?? 1, fade: Math.max(...st) * 1.5, solved: true };
  Object.defineProperty(v, 'voxels', { value: V, enumerable: false });
  return v;
}
// Is the segment between two points free in a solved volume?
export function visible(v, ax, ay, az, bx, by, bz) {
  const V = v?.voxels; if (!V) return true;
  let dx = bx - ax, dy = by - ay, dz = bz - az; const d = Math.hypot(dx, dy, dz); if (d < V.cell * 3) return true;
  dx /= d; dy /= d; dz /= d; const s = V.cell;
  return V.trace(ax + dx * s, ay + dy * s, az + dz * s, dx, dy, dz, d - s * 3) < 0;
}
