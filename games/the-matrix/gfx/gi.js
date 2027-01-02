// Irradiance volume computed at load time. Static geometry is voxelised, voxels receive direct
// light from the sun and practicals, and a grid of L1 spherical-harmonic probes gathers sky
// visibility and bounced light. Pure numeric core plus a thin three.js adapter.
import * as THREE from '../vendor/three.module.min.js';
import { G } from './shaders.js';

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
export function gather(V, P, sky, { rays = 64, bounces = 2, bounce = 1, maxT = 60 } = {}) {
  const [px, py, pz] = P.n, N = px * py * pz, dirs = sphereDirs(rays);
  const sh = new Float32Array(N * 12), valid = new Uint8Array(N), vis = new Float32Array(N);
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
        evalSH(sh, pi, V.nrm[o], V.nrm[o + 1], V.nrm[o + 2], e);
        for (let ch = 0; ch < 3; ch++) V.rad[o + ch] = direct[o + ch] + (V.alb[o + ch] * e[ch]) / Math.PI;
      }
    }
  }
  dilate(sh, valid, P.n);
  return { sh, vis, valid };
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
// Lend every probe some of an environment's direction. `shape` is ambientShape()'s output.
// The constant term, and so the level, stays.
export function lendShape(sh, shape, k) {
  for (let o = 0; o < sh.length; o += 12) for (let c = 0; c < 12; c += 4) {
    const m = sh[o + c] * k;
    sh[o + c + 1] += m * shape[c]; sh[o + c + 2] += m * shape[c + 1]; sh[o + c + 3] += m * shape[c + 2];
  }
  return sh;
}
export function evalSH(sh, i, x, y, z, out) {
  for (let c = 0; c < 3; c++) { const q = i * 12 + c * 4; out[c] = Math.max(0, sh[q] + sh[q + 1] * x + sh[q + 2] * y + sh[q + 3] * z); }
  return out;
}
function dilate(sh, valid, [px, py, pz]) {
  let v = valid.slice();
  for (let pass = 0; pass < 6; pass++) {
    const nv = v.slice(); let left = 0;
    for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
      const id = i + px * (j + py * k); if (v[id]) continue;
      const acc = new Float32Array(12); let n = 0;
      for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const x = i + a, y = j + b, z = k + c; if (x < 0 || y < 0 || z < 0 || x >= px || y >= py || z >= pz) continue;
        const o = x + px * (y + py * z); if (!v[o]) continue; n++;
        for (let q = 0; q < 12; q++) acc[q] += sh[o * 12 + q];
      }
      if (n) { for (let q = 0; q < 12; q++) sh[id * 12 + q] = acc[q] / n; nv[id] = 1; } else left++;
    }
    v = nv; if (!left) break;
  }
}

// ---------------------------------------------------------------- three.js adapter
function matInfo(m) {
  if (!m || m.visible === false) return null;
  const c = m.userData?.mx;
  if (c) {
    if (c.kind === 'glass' || c.kind === 'void' || c.id === 'metal_grate') return null;
    const k = c.metal > 0.5 ? 0.6 : 1, e = c.emit || [0, 0, 0], ek = c.kind === 'emissive' ? 0.5 : 1;
    const glow = c.P[22] || 0;
    return [Math.min(0.9, c.avg[0] * k + 0.02), Math.min(0.9, c.avg[1] * k + 0.02), Math.min(0.9, c.avg[2] * k + 0.02), e[0] * ek + c.avg[0] * glow, e[1] * ek + c.avg[1] * glow, e[2] * ek + c.avg[2] * glow];
  }
  if (m.transparent && (m.opacity < 0.6 || m.depthWrite === false)) return null;
  if (m.isShaderMaterial || m.transmission > 0.5) return null;
  const col = m.color || { r: 0.5, g: 0.5, b: 0.5 }, t = m.map ? 0.45 : 1;
  if (m.isMeshBasicMaterial) return [0, 0, 0, col.r * t * 0.5, col.g * t * 0.5, col.b * t * 0.5];
  const e = m.emissive, ei = (m.emissiveIntensity ?? 1) * (m.emissiveMap ? 0.3 : 0.6);
  return [Math.min(0.9, col.r * t), Math.min(0.9, col.g * t), Math.min(0.9, col.b * t), e ? e.r * ei : 0, e ? e.g * ei : 0, e ? e.b * ei : 0];
}

export function voxelize(root, V, budget = 400000) {
  const meshes = [];
  root.updateMatrixWorld(true);
  root.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes.position && !o.userData.noGI && !o.userData.noAO) meshes.push(o); });
  let total = 0; for (const o of meshes) { const g = o.geometry; total += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1); }
  const stride = Math.max(1, Math.ceil(total / budget));
  const M = new THREE.Matrix4(), IM = new THREE.Matrix4(), box = new THREE.Box3(new THREE.Vector3(...V.min), new THREE.Vector3(...V.min.map((v, i) => v + V.n[i] * V.cell))), bb = new THREE.Box3();
  for (const o of meshes) {
    const g = o.geometry, pos = g.attributes.position, index = g.index;
    if (!g.boundingBox) g.computeBoundingBox();
    const groups = Array.isArray(o.material) ? g.groups : [{ start: 0, count: index ? index.count : pos.count, materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, 256) : 1;
    // decode once
    const n = pos.count, P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { P[i * 3] = pos.getX(i); P[i * 3 + 1] = pos.getY(i); P[i * 3 + 2] = pos.getZ(i); }
    for (let s = 0; s < inst; s++) {
      if (o.isInstancedMesh) { o.getMatrixAt(s, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
      if (!bb.copy(g.boundingBox).applyMatrix4(M).intersectsBox(box)) continue;
      const e = M.elements, W = new Float32Array(n * 3);
      for (let i = 0; i < n * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; W[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      for (const gr of groups) {
        const mi = matInfo(Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material); if (!mi) continue;
        const end = Math.min(gr.start + gr.count, index ? index.count : n), ia = index ? index.array : null;
        const st = end - gr.start > 3000 ? stride : 1;
        for (let t = gr.start; t + 2 < end; t += 3 * st) {
          const a = (ia ? ia[t] : t) * 3, b = (ia ? ia[t + 1] : t + 1) * 3, c = (ia ? ia[t + 2] : t + 2) * 3;
          V.tri(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[c], W[c + 1], W[c + 2], mi);
        }
      }
    }
  }
  V.finish();
}

function makeTex(n, sh) {
  const [px, py, pz] = n, W = px * 3, d = new Uint16Array(W * py * pz * 4), h = THREE.DataUtils.toHalfFloat;
  for (let k = 0; k < pz; k++) for (let j = 0; j < py; j++) for (let i = 0; i < px; i++) {
    const s = (i + px * (j + py * k)) * 12;
    for (let c = 0; c < 3; c++) { const o = ((i + c * px) + W * (j + py * k)) * 4; for (let q = 0; q < 4; q++) d[o + q] = h(sh[s + c * 4 + q]); }
  }
  const t = new THREE.Data3DTexture(d, W, py, pz);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// Offline probe grids (.mxgi): 'MXGI', uint32 header length, JSON header {min, step, n, scale}, then
// int16[12] per probe in the same layout as gather().
export function decodeGI(buf) {
  const dv = new DataView(buf);
  if (String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3)) !== 'MXGI') throw new Error('not an MXGI file');
  const hl = dv.getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, hl)));
  const N = h.n[0] * h.n[1] * h.n[2] * 12, sh = new Float32Array(N), k = (h.scale || 8) / 32767;
  for (let i = 0; i < N; i++) sh[i] = dv.getInt16(8 + hl + i * 2, true) * k;
  return { min: h.min, step: h.step, n: h.n, sh, offline: true };
}
export function encodeGI(vol) {
  let mx = 1e-3; for (const v of vol.sh) mx = Math.max(mx, Math.abs(v));
  let head = JSON.stringify({ min: vol.min, step: vol.step, n: vol.n, scale: mx }); while (head.length % 4) head += ' ';
  const hb = new TextEncoder().encode(head), buf = new ArrayBuffer(8 + hb.length + vol.sh.length * 2), dv = new DataView(buf);
  new Uint8Array(buf).set([77, 88, 71, 73]); dv.setUint32(4, hb.length, true); new Uint8Array(buf, 8).set(hb);
  for (let i = 0; i < vol.sh.length; i++) dv.setInt16(8 + hb.length + i * 2, Math.round((vol.sh[i] / mx) * 32767), true);
  return buf;
}

export function createGI(R, globals) {
  const empty = makeTex([1, 1, 1], new Float32Array(12));
  globals.U.mxGI.value = empty;
  const gi = {
    vol: null, tex: null, V: null, ms: 0,
    clear() { if (gi.tex) gi.tex.dispose(); gi.tex = null; gi.vol = null; gi.V = null; globals.U.mxGI.value = empty; globals.set(G.GI1, 1, 1, 1, 0); },
    // Precomputed or freshly gathered probes: {min, step, n, sh}
    stash() { const s = { vol: gi.vol, tex: gi.tex, V: gi.V, P: gi.P, ms: gi.ms, filled: gi.filled }; gi.tex = null; gi.clear(); return s; },
    unstash(s) { gi.clear(); if (!s) return; Object.assign(gi, s); if (s.vol) gi.upload(s.vol, s.tex); },
    drop(s) { s?.tex?.dispose(); },
    dispose() { gi.clear(); empty.dispose(); },
    upload(vol, tex) {
      if (gi.tex && gi.tex !== tex) gi.tex.dispose();
      gi.vol = vol; gi.tex = tex || makeTex(vol.n, vol.sh); globals.U.mxGI.value = gi.tex;
      let m = 0, n = 0; const N = vol.n[0] * vol.n[1] * vol.n[2];
      for (let i = 0; i < N; i++) { const l = 0.2126 * vol.sh[i * 12] + 0.7152 * vol.sh[i * 12 + 4] + 0.0722 * vol.sh[i * 12 + 8]; if (l > 0) { m += l; n++; } }
      vol.mean = n ? m / n : 0;
      const ext = vol.n.map((n, i) => Math.max(1e-3, (n - 1) * vol.step[i]));
      globals.set(G.GI0, vol.min[0], vol.min[1], vol.min[2], 1);
      globals.set(G.GI1, 1 / ext[0], 1 / ext[1], 1 / ext[2], 1);
      globals.set(G.GI2, vol.n[0], vol.n[1], vol.n[2], Math.min(0.6, Math.max(...vol.step) * 0.35));
    },
    prepare(root, box, maxProbes) {
      const size = box.getSize(new THREE.Vector3()), vol = size.x * size.y * size.z;
      let step = Math.max(0.6, Math.cbrt(vol / maxProbes));
      const n = [size.x, size.y, size.z].map(s => Math.max(2, Math.min(48, Math.round(s / step) + 1)));
      const st = [size.x / (n[0] - 1), size.y / (n[1] - 1), size.z / (n[2] - 1)];
      const cell = Math.max(0.2, Math.min(step / 3, 1.5), Math.cbrt(vol / 350000));
      const pad = cell * 2;
      const V = new Voxels([box.min.x - pad, box.min.y - pad, box.min.z - pad], [box.max.x + pad, box.max.y + pad, box.max.z + pad], cell);
      const t0 = performance.now();
      voxelize(root, V);
      gi.V = V; gi.P = { min: box.min.toArray(), step: st, n };
      gi.ms = performance.now() - t0;
      let filled = 0; for (let i = 0; i < V.N; i++) filled += V.occ[i];
      gi.filled = filled;
      return filled;
    },
    solve(lights, sun, sky, o = {}) {
      if (!gi.V) return null;
      const t0 = performance.now();
      if (gi.V.rad) gi.V.rad.fill(0); else gi.V.rad = new Float32Array(gi.V.N * 3);
      lightVoxels(gi.V, lights, sun, o.skyBounce > 0 ? envSH(sky) : null, o.skyBounce);
      const r = gather(gi.V, gi.P, sky, o);
      if (o.lend && o.lendK > 0) lendShape(r.sh, o.lend, o.lendK);
      gi.V.rad = gi.V.cnt = null; // scratch, rebuilt for the next solve
      gi.upload({ ...gi.P, sh: r.sh, vis: r.vis });
      gi.ms += performance.now() - t0;
      return gi.vol;
    },
    // Irradiance at a point toward n (or mean if n omitted).
    sample(p, n, out = [0, 0, 0]) {
      const v = gi.vol; if (!v) return null;
      const f = [0, 1, 2].map(i => Math.min(v.n[i] - 1, Math.max(0, (p[i] - v.min[i]) / v.step[i])));
      const i0 = f.map((x, i) => Math.min(v.n[i] - 2, Math.floor(x))), t = f.map((x, i) => x - i0[i]);
      out[0] = out[1] = out[2] = 0; const e = [0, 0, 0], nn = n || [0, 0, 0];
      for (let c = 0; c < 8; c++) {
        const a = c & 1, b = (c >> 1) & 1, d = (c >> 2) & 1, w = (a ? t[0] : 1 - t[0]) * (b ? t[1] : 1 - t[1]) * (d ? t[2] : 1 - t[2]);
        if (w <= 0) continue;
        evalSH(v.sh, i0[0] + a + v.n[0] * (i0[1] + b + v.n[1] * (i0[2] + d)), nn[0], nn[1], nn[2], e);
        out[0] += e[0] * w; out[1] += e[1] * w; out[2] += e[2] * w;
      }
      return out;
    },
  };
  return gi;
}
