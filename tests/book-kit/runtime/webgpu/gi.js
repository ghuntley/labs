// Runtime irradiance for interiors, built on the solver in core/irradiance.js with three refinements:
// sparse clutter (glazing bars, chair legs, rails) does not seal whole voxels; probes that sit outside the
// shell or inside geometry are refilled from their neighbours; and the result is lightly smoothed.
import * as THREE from '../three.js';
import { Voxels, lightVoxels, gather, envSH, materialLight, solverLights, shRadiance, solveIrradiance as coreSolve } from '../core/irradiance.js';
import { TUNE } from './tuning.js';

const skip = o => { for (let p = o; p; p = p.parent) { const k = p.userData?.kit; if (k && (k.noGI || k.dynamic || k.character)) return true; if (p.userData?.noGI || p.userData?.fx || p.isBone) return true; } return false; };

// Voxelises with area-weighted coverage per axis.
export function voxelizeCovered(root, V, budget = 400000) {
  const meshes = []; root.updateMatrixWorld(true);
  root.traverseVisible(o => { if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && !skip(o)) meshes.push(o); });
  const cover = new Float32Array(V.N * 6), back = new Float32Array(V.N * 3), c = V.cell, inv = 1 / (c * c);
  const max = V.min.map((v, i) => v + V.n[i] * c);
  let total = 0; for (const o of meshes) { const g = o.geometry; total += ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? Math.min(o.count, 256) : 1); }
  const stride = Math.max(1, Math.ceil(total / budget));
  const M = new THREE.Matrix4(), IM = new THREE.Matrix4();
  const put = (x, y, z, nx, ny, nz, w, m) => {
    const i = V.at(x - nx * c * 0.1, y - ny * c * 0.1, z - nz * c * 0.1); if (i < 0) return; const o = i * 3;
    const f = i * 6; cover[f + (nx > 0 ? 0 : 1)] += Math.abs(nx) * w; cover[f + (ny > 0 ? 2 : 3)] += Math.abs(ny) * w; cover[f + (nz > 0 ? 4 : 5)] += Math.abs(nz) * w;
    V.occ[i] = 1; if (V.cnt[i] < 65000) V.cnt[i]++;
    const q = w + 1e-4;
    V.alb[o] += m[0] * q; V.alb[o + 1] += m[1] * q; V.alb[o + 2] += m[2] * q; V.emi[o] += m[3] * q; V.emi[o + 1] += m[4] * q; V.emi[o + 2] += m[5] * q;
    V.nrm[o] += nx * q; V.nrm[o + 1] += ny * q; V.nrm[o + 2] += nz * q; V.rad[o] += q;
  };
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, m, gain, depth = 0) => {
    if (Math.max(ax, bx, cx) < V.min[0] || Math.min(ax, bx, cx) > max[0] || Math.max(ay, by, cy) < V.min[1] || Math.min(ay, by, cy) > max[1] || Math.max(az, bz, cz) < V.min[2] || Math.min(az, bz, cz) > max[2]) return;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-10) return;
    nx /= l; ny /= l; nz /= l;
    const e1 = Math.hypot(ux, uy, uz), e2 = Math.hypot(vx, vy, vz), e3 = Math.hypot(cx - bx, cy - by, cz - bz), e = Math.max(e1, e2, e3);
    if (e > c * 12 && depth < 16) {   // split the longest edge, which also handles slivers
      if (e === e1) { const x = (ax + bx) / 2, y = (ay + by) / 2, z = (az + bz) / 2; tri(ax, ay, az, x, y, z, cx, cy, cz, m, gain, depth + 1); tri(x, y, z, bx, by, bz, cx, cy, cz, m, gain, depth + 1); }
      else if (e === e2) { const x = (ax + cx) / 2, y = (ay + cy) / 2, z = (az + cz) / 2; tri(ax, ay, az, bx, by, bz, x, y, z, m, gain, depth + 1); tri(x, y, z, bx, by, bz, cx, cy, cz, m, gain, depth + 1); }
      else { const x = (bx + cx) / 2, y = (by + cy) / 2, z = (bz + cz) / 2; tri(ax, ay, az, bx, by, bz, x, y, z, m, gain, depth + 1); tri(ax, ay, az, x, y, z, cx, cy, cz, m, gain, depth + 1); }
      return;
    }
    const s = Math.max(1, Math.ceil(e / (c * 0.5))), w = (l / 2) * inv * gain / ((s * (s + 1)) / 2);
    for (let i = 0; i < s; i++) for (let j = 0; j < s - i; j++) { const a = (i + 1 / 3) / s, b = (j + 1 / 3) / s; put(ax + ux * a + vx * b, ay + uy * a + vy * b, az + uz * a + vz * b, nx, ny, nz, w, m); }
  };
  for (const o of meshes) {
    const g = o.geometry, pos = g.attributes.position, ia = g.index ? g.index.array : null, count = ia ? ia.length : pos.count;
    const groups = Array.isArray(o.material) ? g.groups : [{ start: g.drawRange.start, count: Math.min(count, g.drawRange.count), materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, 256) : 1, W = new Float32Array(pos.count * 3);
    for (let s = 0; s < inst; s++) {
      if (o.isInstancedMesh) { o.getMatrixAt(s, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
      const e = M.elements, flip = M.determinant() < 0;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); W[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; W[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; W[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      for (const gr of groups) {
        const mat = Array.isArray(o.material) ? o.material[gr.materialIndex] : o.material, mi = materialLight(mat); if (!mi) continue;
        // coarse multi-bounce over-saturates; pull albedo a little toward grey
        const al = 0.2126 * mi[0] + 0.7152 * mi[1] + 0.0722 * mi[2], m = mi.slice(); for (let k = 0; k < 3; k++) m[k] = al + (mi[k] - al) * TUNE.giSaturation;
        const end = Math.min(gr.start + gr.count, count), st = end - gr.start > 3000 ? stride : 1, rev = flip !== (mat.side === THREE.BackSide), two = mat.side === THREE.DoubleSide;
        for (let t = gr.start; t + 2 < end; t += 3 * st) {
          const a = (ia ? ia[t] : t) * 3; let b = (ia ? ia[t + 1] : t + 1) * 3, d = (ia ? ia[t + 2] : t + 2) * 3; if (rev) [b, d] = [d, b];
          tri(W[a], W[a + 1], W[a + 2], W[b], W[b + 1], W[b + 2], W[d], W[d + 1], W[d + 2], m, st);
          if (two) tri(W[a], W[a + 1], W[a + 2], W[d], W[d + 1], W[d + 2], W[b], W[b + 1], W[b + 2], m, st);
        }
      }
    }
  }
  let filled = 0;
  for (let i = 0; i < V.N; i++) {
    if (!V.occ[i]) continue; const o = i * 3, q = V.rad[o], f = i * 6; V.rad[o] = 0;
    // one side per axis, so a thin closed bar counts once
    const cv = Math.hypot(Math.max(cover[f], cover[f + 1]), Math.max(cover[f + 2], cover[f + 3]), Math.max(cover[f + 4], cover[f + 5]));
    const l = Math.hypot(V.nrm[o], V.nrm[o + 1], V.nrm[o + 2]);
    for (let k = 0; k < 3; k++) { V.alb[o + k] /= q; V.emi[o + k] /= q; back[o + k] = l > 1e-6 ? V.nrm[o + k] / l : 0; V.nrm[o + k] = l > q * 0.3 ? V.nrm[o + k] / l : 0; }
    if (cv < TUNE.giMinCover) { V.occ[i] = 0; continue; }
    filled++;
  }
  V.facing = back;
  return filled;
}

export function solveIrradiance(root, o = {}) {
  if (!o.indoor || !o.bounds) return coreSolve(root, o);
  let b = o.bounds; b = b.isBox3 ? b.clone() : new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5]));
  const size = b.getSize(new THREE.Vector3());
  for (const a of ['x', 'y', 'z']) if (size[a] < 1) { b.min[a] -= 0.5; b.max[a] += a === 'y' ? 3 : 0.5; }
  const S = b.getSize(size).toArray(), vol = S[0] * S[1] * S[2], step = Math.max(o.minStep || 0.5, Math.cbrt(vol / (o.probes || 1500)));
  const n = S.map(s => Math.max(2, Math.min(40, Math.round(s / step) + 1))), inset = S.map((s, i) => Math.min(s / n[i] * 0.3, 0.3));
  const st = S.map((s, i) => (s - 2 * inset[i]) / (n[i] - 1)), min = b.min.toArray().map((v, i) => v + inset[i]);
  const cell = Math.max(0.15, Math.min(step / 3, 1.5), Math.cbrt(vol / (o.voxels || 250000))), pad = cell * 2;
  const V = o.reuse || new Voxels(b.min.toArray().map(v => v - pad), b.max.toArray().map(v => v + pad), cell);
  if (!o.reuse && !voxelizeCovered(root, V)) return null;
  for (let i = 0; i < V.N; i++) if (V.occ[i]) V.occ[i] = 1;
  V.rad.fill(0);
  const sky = typeof o.sky === 'function' ? o.sky : ((sh => (x, y, z, out) => shRadiance(sh, x, y, z, out))(o.sky || new Float32Array(12)));
  const sun = o.sun ? { d: o.sun.dir, c: o.sun.color } : null, rays = o.rays || 64, maxT = Math.max(...S) * 1.8;
  lightVoxels(V, o.lights?.[0]?.world ? solverLights(o.lights) : o.lights || [], sun, envSH(sky), o.skyBounce ?? 0.6);
  const r = gather(V, { min, step: st, n }, sky, { rays, bounces: o.bounces || 3, bounce: o.bounce ?? 1, maxT, sunDir: sun?.d });
  const N = n[0] * n[1] * n[2], valid = Uint8Array.from(r.valid), at = i => [min[0] + (i % n[0]) * st[0], min[1] + (Math.floor(i / n[0]) % n[1]) * st[1], min[2] + Math.floor(i / (n[0] * n[1])) * st[2]];

  // Probes that mostly see back faces or open sky are outside the room (above a vault, behind a wall).
  const D = []; for (let i = 0; i < 26; i++) { const y = 1 - 2 * (i + 0.5) / 26, q = Math.sqrt(1 - y * y), a = i * 2.39996; D.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
  const keep = Uint8Array.from(valid); let kept = 0, all = 0;
  for (let i = 0; i < N; i++) {
    if (!valid[i]) continue; all++; const p = at(i); let bad = 0, hits = 0, up = 0, open = 0;
    for (const d of D) { const h = V.trace(p[0], p[1], p[2], d[0], d[1], d[2], maxT); if (d[1] > 0.3) { up++; if (h < 0) open++; } if (h < 0) continue; hits++; const f = V.facing; if (f && f[h * 3] * d[0] + f[h * 3 + 1] * d[1] + f[h * 3 + 2] * d[2] > 0.3) bad++; }
    if ((hits > 4 && bad > hits * 0.4) || open > up * 0.7) keep[i] = 0; else kept++;
  }
  if (kept > all * 0.3) valid.set(keep);

  // Neighbours that can see each other.
  const [nx, ny, nz] = n, link = new Uint8Array(N), AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], OFF = [1, nx, nx * ny];
  for (let i = 0; i < N; i++) {
    if (!valid[i]) continue; const c = [i % nx, Math.floor(i / nx) % ny, Math.floor(i / (nx * ny))], p = at(i);
    for (let a = 0; a < 3; a++) if (c[a] < n[a] - 1 && valid[i + OFF[a]] && V.trace(p[0], p[1], p[2], ...AX[a], st[a]) < 0) link[i] |= 1 << a;
  }
  const blur = (src, S2, k) => {
    const out = Float32Array.from(src), acc = new Float32Array(S2);
    for (let i = 0; i < N; i++) {
      if (!valid[i]) continue; acc.fill(0); let w = 0;
      const add = j => { for (let q = 0; q < S2; q++) acc[q] += src[j * S2 + q]; w++; };
      for (let a = 0; a < 3; a++) { if (link[i] & (1 << a)) add(i + OFF[a]); const j = i - OFF[a]; if (j >= 0 && (link[j] & (1 << a))) add(j); }
      if (w) for (let q = 0; q < S2; q++) out[i * S2 + q] += (acc[q] / w - src[i * S2 + q]) * k;
    }
    return out;
  };
  const sh = blur(r.sh, 12, TUNE.giSmooth), vis = blur(r.vis, 1, TUNE.giSmooth), sv = blur(r.sun, 1, TUNE.giSmooth);
  for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) {   // keep L1 from ringing below zero
    const q = i * 12 + c * 4, l = Math.hypot(sh[q + 1], sh[q + 2], sh[q + 3]), m = sh[q] * 1.25; if (l > m && l > 0) for (let j = 1; j < 4; j++) sh[q + j] *= m / l;
  }
  // refill the rest from valid neighbours
  let ok = Uint8Array.from(valid);
  for (let pass = 0; pass < 12; pass++) {
    const next = Uint8Array.from(ok); let left = 0;
    for (let i = 0; i < N; i++) {
      if (ok[i]) continue; const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny)), acc = new Float32Array(14); let w = 0;
      for (const [j, inb] of [[i + 1, x < nx - 1], [i - 1, x > 0], [i + nx, y < ny - 1], [i - nx, y > 0], [i + nx * ny, z < nz - 1], [i - nx * ny, z > 0]]) {
        if (!inb || !ok[j]) continue; w++; for (let q = 0; q < 12; q++) acc[q] += sh[j * 12 + q]; acc[12] += vis[j]; acc[13] += sv[j];
      }
      if (!w) { left++; continue; }
      for (let q = 0; q < 12; q++) sh[i * 12 + q] = acc[q] / w; vis[i] = acc[12] / w; sv[i] = acc[13] / w; next[i] = 1;
    }
    ok = next; if (!left) break;
  }
  const kit = new Float32Array(sh.length); for (let i = 0; i < sh.length; i += 12) for (let c = 0; c < 3; c++) for (let q = 0; q < 4; q++) kit[i + q * 3 + c] = sh[i + c * 4 + q];
  const v = { min, step: st, dims: n, sh: kit, vis, sun: sun ? sv : null, intensity: o.intensity ?? 1, fade: Math.max(...st) * 1.5, solved: true };
  Object.defineProperty(v, 'voxels', { value: V, enumerable: false });
  return v;
}
