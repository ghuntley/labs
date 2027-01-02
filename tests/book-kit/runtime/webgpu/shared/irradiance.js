// Irradiance volumes and a coarse CPU voxel solver for scenes without a bake. Stands in for core/irradiance.js.
import * as THREE from '../../three.js';
import { evalSH } from '../../core/lighting.js';
import { attenuation } from './lights.js';

export function makeVolume(bounds, probes = 1024) {
  const ext = [0, 1, 2].map(i => Math.max(0.5, bounds[i + 3] - bounds[i]));
  let dims;
  if (Array.isArray(probes)) dims = probes.map(n => Math.max(2, n | 0));
  else { const c = Math.cbrt(ext[0] * ext[1] * ext[2] / probes); dims = ext.map(e => Math.max(2, Math.min(48, Math.round(e / c)))); }
  const step = ext.map((e, i) => e / dims[i]), n = dims[0] * dims[1] * dims[2];
  return { min: [0, 1, 2].map(i => bounds[i] + step[i] / 2), step, dims, sh: new Float32Array(n * 12), vis: new Float32Array(n).fill(1), sun: new Float32Array(n).fill(1), intensity: 1, fade: Math.max(...step) };
}

// Trilinear lookup. Fills out.sh, out.vis, out.sun and returns the weight (0 outside).
export function sampleVolume(v, x, y, z, out) {
  const p = [x, y, z], i0 = [0, 0, 0], f = [0, 0, 0]; let outside = 0;
  for (let a = 0; a < 3; a++) {
    const g = (p[a] - v.min[a]) / v.step[a], m = v.dims[a] - 1;
    outside = Math.max(outside, Math.max(-g, g - m, 0) * v.step[a] - v.step[a] * 0.5);
    const c = Math.min(m, Math.max(0, g)); i0[a] = Math.min(Math.max(0, m - 1), Math.floor(c)); f[a] = m > 0 ? c - i0[a] : 0;
  }
  const fade = v.fade ?? 1, w = outside <= 0 ? 1 : Math.max(0, 1 - outside / Math.max(fade, 1e-3));
  out.sh.fill(0); out.vis = 0; out.sun = 0;
  const [nx, ny, nz] = v.dims, k = v.intensity ?? 1;
  for (let c = 0; c < 8; c++) {
    const dx = c & 1, dy = (c >> 1) & 1, dz = c >> 2, wt = (dx ? f[0] : 1 - f[0]) * (dy ? f[1] : 1 - f[1]) * (dz ? f[2] : 1 - f[2]);
    if (wt <= 0) continue;
    const i = Math.min(nx - 1, i0[0] + dx) + nx * (Math.min(ny - 1, i0[1] + dy) + ny * Math.min(nz - 1, i0[2] + dz));
    for (let j = 0; j < 12; j++) out.sh[j] += v.sh[i * 12 + j] * wt * k;
    out.vis += (v.vis ? v.vis[i] : 1) * wt; out.sun += (v.sun ? v.sun[i] : 1) * wt;
  }
  return w;
}

export function albedoOf(m) {
  if (!m) return [0.5, 0.5, 0.5];
  if (m.userData?.avg) return m.userData.avg;
  const c = m.color ? [m.color.r, m.color.g, m.color.b] : [0.5, 0.5, 0.5], k = (m.map ? 0.5 : 1) * (1 - 0.6 * (m.metalness || 0));
  return c.map(x => Math.min(0.9, x * k));
}
function emitOf(m) {
  if (m.userData?.emit) return m.userData.emit;
  if (!m.emissive) return null; const k = m.emissiveIntensity ?? 1, e = [m.emissive.r * k, m.emissive.g * k, m.emissive.b * k];
  return e[0] + e[1] + e[2] > 0 ? e : null;
}
const skip = o => { for (let p = o; p; p = p.parent) { const k = p.userData?.kit; if (!p.visible || p.userData?.fx || (k && (k.noGI || k.dynamic || k.character))) return true; } return false; };

export function sceneBounds(root) {
  const b = new THREE.Box3(), t = new THREE.Box3(); root.updateMatrixWorld(true);
  root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !skip(o) && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); t.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); if (t.max.x - t.min.x < 500) b.union(t); } });
  return b.isEmpty() ? null : [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z];
}

// Voxelises meshes. Each cell keeps, per axis direction, the covered area and albedo, so thin walls and
// slabs whose two faces share a cell still bounce light correctly from both sides.
export function voxelize(root, bounds, cell = 0.35, maxCells = 400000) {
  const ext = [0, 1, 2].map(i => bounds[i + 3] - bounds[i]);
  cell = Math.max(cell, Math.cbrt(ext[0] * ext[1] * ext[2] / maxCells));
  const min = [0, 1, 2].map(i => bounds[i] - cell), dims = ext.map(e => Math.ceil(e / cell) + 2), [nx, ny, nz] = dims, n = nx * ny * nz;
  const cnt = new Float32Array(n), index = new Int32Array(n).fill(-1);
  let cap = 4096, used = 0, area = new Float32Array(cap * 6), alb = new Float32Array(cap * 18), emi = new Float32Array(cap * 3), nrm = new Float32Array(cap * 18);
  const grow = () => { cap *= 2; const g = (a, k) => { const b = new Float32Array(cap * k); b.set(a); return b; }; area = g(area, 6); alb = g(alb, 18); emi = g(emi, 3); nrm = g(nrm, 18); };
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4();
  root.updateMatrixWorld(true);
  let tris = 0;
  const put = (x, y, z, nx_, ny_, nz_, w, a, e) => {
    const i = Math.floor((x - nx_ * cell * 0.2 - min[0]) / cell), j = Math.floor((y - ny_ * cell * 0.2 - min[1]) / cell), k = Math.floor((z - nz_ * cell * 0.2 - min[2]) / cell);
    if (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz) return;
    const c = i + nx * (j + ny * k); let q = index[c];
    if (q < 0) { if (used === cap) grow(); q = index[c] = used++; }
    const ax = Math.abs(nx_), ay = Math.abs(ny_), az = Math.abs(nz_), f = ax >= ay && ax >= az ? (nx_ > 0 ? 0 : 1) : ay >= az ? (ny_ > 0 ? 2 : 3) : (nz_ > 0 ? 4 : 5), o = (q * 6 + f) * 3;
    area[q * 6 + f] += w; cnt[c] += w;
    alb[o] += a[0] * w; alb[o + 1] += a[1] * w; alb[o + 2] += a[2] * w; nrm[o] += nx_ * w; nrm[o + 1] += ny_ * w; nrm[o + 2] += nz_ * w;
    if (e) { emi[q * 3] += e[0] * w; emi[q * 3 + 1] += e[1] * w; emi[q * 3 + 2] += e[2] * w; }
  };
  root.traverse(o => {
    if (!o.isMesh || o.isSkinnedMesh || !o.geometry?.attributes.position || skip(o)) return;
    const g = o.geometry, P = g.attributes.position, idx = g.index, mats = Array.isArray(o.material) ? o.material : [o.material];
    const total = idx ? idx.count : P.count, groups = Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: g.drawRange.start, count: Math.min(total, g.drawRange.count), materialIndex: 0 }];
    const inst = o.isInstancedMesh ? Math.min(o.count, 256) : 1;
    for (let q = 0; q < inst; q++) {
      M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(q, I); M.multiply(I); }
      for (const gr of groups) {
        const m = mats[gr.materialIndex]; if (!m || m.visible === false || (m.transparent && m.opacity < 0.6) || m.transmission > 0.5 || m.userData?.kitSkip) continue;
        const a0 = albedoOf(m), al = 0.2126 * a0[0] + 0.7152 * a0[1] + 0.0722 * a0[2], a = a0.map(x => Math.min(0.85, al + (x - al) * 0.8)), e = emitOf(m), end = Math.min(total, gr.start + gr.count), two = m.side === THREE.DoubleSide;
        for (let t = gr.start; t + 2 < end; t += 3) {
          A.fromBufferAttribute(P, idx ? idx.getX(t) : t).applyMatrix4(M); B.fromBufferAttribute(P, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(M); C.fromBufferAttribute(P, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(M);
          N.subVectors(B, A); E.subVectors(C, A); const len = Math.max(N.length(), E.length(), B.distanceTo(C)); N.cross(E);
          const ar = N.length() / 2; if (ar < 1e-8) continue; N.multiplyScalar(0.5 / ar);
          if (m.side === THREE.BackSide) N.negate();
          const s = Math.min(600, Math.max(1, Math.ceil(len / (cell * 0.6)))), w = ar / ((s + 1) * (s + 2) / 2) / (cell * cell); tris++;
          for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) {
            // sample inside the triangle
            const u = (i + 1 / 3) / (s + 1), v = (j + 1 / 3) / (s + 1), r = 1 - u - v;
            const x = A.x * r + B.x * u + C.x * v, y = A.y * r + B.y * u + C.y * v, z = A.z * r + B.z * u + C.z * v;
            put(x, y, z, N.x, N.y, N.z, w, a, e); if (two) put(x, y, z, -N.x, -N.y, -N.z, w, a, e);
          }
        }
      }
    }
  });
  for (let c = 0; c < n; c++) {
    const q = index[c]; if (q < 0) continue;
    let best = 0;
    for (let f = 0; f < 6; f++) { const w = area[q * 6 + f]; if (!w) continue; best = Math.max(best, w); const o = (q * 6 + f) * 3, l = Math.hypot(nrm[o], nrm[o + 1], nrm[o + 2]) || 1; for (let k = 0; k < 3; k++) { alb[o + k] /= w; nrm[o + k] /= l; } }
    for (let k = 0; k < 3; k++) emi[q * 3 + k] /= cnt[c];
    // sparse clutter (bars, legs, leaves) does not block
    if (best < 0.3 && cnt[c] < 0.8) cnt[c] = 0;
  }
  return { min, dims, cell, cnt, index, area, alb, nrm, emi, used, tris };
}

// Marches a ray; returns the hit cell or -1. `last` receives the last free cell.
function trace(V, ox, oy, oz, dx, dy, dz, maxD, st) {
  const { min, dims: [nx, ny, nz], cell, cnt } = V, inv = 1 / cell;
  let px = (ox - min[0]) * inv, py = (oy - min[1]) * inv, pz = (oz - min[2]) * inv;
  let x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
  const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
  const tdx = Math.abs(1 / (dx || 1e-9)), tdy = Math.abs(1 / (dy || 1e-9)), tdz = Math.abs(1 / (dz || 1e-9));
  let tx = (dx > 0 ? x + 1 - px : px - x) * tdx, ty = (dy > 0 ? y + 1 - py : py - y) * tdy, tz = (dz > 0 ? z + 1 - pz : pz - z) * tdz, t = 0;
  const lim = maxD * inv; st.axis = 0; st.prev = -1;
  while (t <= lim) {
    if (x < 0 || y < 0 || z < 0 || x >= nx || y >= ny || z >= nz) return -1;
    const c = x + nx * (y + ny * z);
    if (cnt[c] && t > 0) { st.t = t * cell; return c; }
    st.prev = c;
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; st.axis = 0; st.sign = -sx; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; st.axis = 1; st.sign = -sy; }
    else { z += sz; t = tz; tz += tdz; st.axis = 2; st.sign = -sz; }
  }
  return -1;
}

// lights: [{ pos, color (premultiplied), range, dir, cosOuter, cosInner, type }]
// sky: L1 irradiance SH. sun: { dir, color (premultiplied) } or null.
export function solveIrradiance(root, { bounds, probes = 1024, rays = 48, bounces = 2, lights = [], sun = null, sky, cell = 0.35, bounce = 1, voxels } = {}) {
  bounds = bounds || sceneBounds(root); if (!bounds) return null;
  const V = voxels || voxelize(root, bounds, cell), vol = makeVolume(bounds, probes), [nx, ny, nz] = V.dims;
  const st = {}, F = V.used * 6, rad = new Float32Array(F * 3), lit = new Uint8Array(F), where = new Int32Array(V.used);
  for (let c = 0; c < V.index.length; c++) if (V.index[c] >= 0) where[V.index[c]] = c;
  const sunOn = sun && sun.color[0] + sun.color[1] + sun.color[2] > 0;
  const center = (c, o) => { const x = c % nx, y = Math.floor(c / nx) % ny, z = Math.floor(c / (nx * ny)); o[0] = V.min[0] + (x + 0.5) * V.cell; o[1] = V.min[1] + (y + 0.5) * V.cell; o[2] = V.min[2] + (z + 0.5) * V.cell; return o; };
  const P = [0, 0, 0];
  // The stored face that best opposes the incoming ray, or -1 for a back face.
  const faceOf = (q, dx, dy, dz) => { let best = -1, bd = 0.05; for (let f = 0; f < 6; f++) { if (!V.area[q * 6 + f]) continue; const o = (q * 6 + f) * 3, d = -(V.nrm[o] * dx + V.nrm[o + 1] * dy + V.nrm[o + 2] * dz) * Math.min(1, 0.3 + V.area[q * 6 + f] * 2); if (d > bd) { bd = d; best = f; } } return best; };
  const direct = (c, q, f) => {
    const id = q * 6 + f; if (lit[id]) return id; lit[id] = 1; center(c, P);
    const o = id * 3, ax = V.nrm[o], ay = V.nrm[o + 1], az = V.nrm[o + 2];
    const ox = P[0] + ax * V.cell * 1.1, oy = P[1] + ay * V.cell * 1.1, oz = P[2] + az * V.cell * 1.1;
    let r = 0, g = 0, b = 0;
    if (sunOn) { const d = ax * sun.dir[0] + ay * sun.dir[1] + az * sun.dir[2]; if (d > 0 && trace(V, ox, oy, oz, sun.dir[0], sun.dir[1], sun.dir[2], 1e3, st) < 0) { r += sun.color[0] * d; g += sun.color[1] * d; b += sun.color[2] * d; } }
    for (const l of lights) {
      let dx = l.pos[0] - ox, dy = l.pos[1] - oy, dz = l.pos[2] - oz; const dist = Math.hypot(dx, dy, dz); if (dist > l.range || dist < 1e-3) continue;
      dx /= dist; dy /= dist; dz /= dist; let k = ax * dx + ay * dy + az * dz; if (k <= 0) continue;
      if (l.dir) { const cs = -(dx * l.dir[0] + dy * l.dir[1] + dz * l.dir[2]); k *= l.type === 'area' ? Math.max(0, cs) : Math.min(1, Math.max(0, (cs - l.cosOuter) / Math.max(1e-3, l.cosInner - l.cosOuter))); if (k <= 0) continue; }
      k *= attenuation(Math.max(dist, 0.7), l.range); if (k * (l.color[0] + l.color[1] + l.color[2]) < 1e-3) continue;
      if (trace(V, ox, oy, oz, dx, dy, dz, dist - V.cell * 1.5, st) >= 0) continue;
      r += l.color[0] * k; g += l.color[1] * k; b += l.color[2] * k;
    }
    const s = bounce / Math.PI;
    rad[o] = r * V.alb[o] * s + V.emi[q * 3]; rad[o + 1] = g * V.alb[o + 1] * s + V.emi[q * 3 + 1]; rad[o + 2] = b * V.alb[o + 2] * s + V.emi[q * 3 + 2];
    return id;
  };
  const [px, py, pz] = vol.dims, np = px * py * pz, pos = new Float32Array(np * 3), valid = new Uint8Array(np);
  const cellAt = (x, y, z) => { const i = Math.floor((x - V.min[0]) / V.cell), j = Math.floor((y - V.min[1]) / V.cell), k = Math.floor((z - V.min[2]) / V.cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? -1 : i + nx * (j + ny * k); };
  for (let i = 0; i < np; i++) {
    const x = vol.min[0] + (i % px) * vol.step[0], y = vol.min[1] + (Math.floor(i / px) % py) * vol.step[1], z = vol.min[2] + Math.floor(i / (px * py)) * vol.step[2];
    pos.set([x, y, z], i * 3); const c = cellAt(x, y, z); valid[i] = c < 0 || !V.cnt[c] ? 1 : 0;
  }
  const D = new Float32Array(rays * 3); for (let i = 0; i < rays; i++) { const y = 1 - 2 * (i + 0.5) / rays, r = Math.sqrt(1 - y * y), a = i * 2.399963; D.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3); }
  const hits = new Int32Array(np * rays), dirs = new Float32Array(np * rays * 3);
  // sky radiance along d that reproduces the L1 irradiance
  const skyAt = (x, y, z, o) => { for (let k = 0; k < 3; k++) o[k] = Math.max(0, (sky[k] + 1.5 * (sky[3 + k] * x + sky[6 + k] * y + sky[9 + k] * z)) / Math.PI); return o; };
  const L = [0, 0, 0];
  for (let i = 0; i < np; i++) {
    if (!valid[i]) continue;
    const a = ((i % px) + 2 * (Math.floor(i / px) % py) + 3 * Math.floor(i / (px * py))) % 4 * 1.5708 + 0.3, ca = Math.cos(a), sa = Math.sin(a); let open = 0, wsum = 0, back = 0;
    for (let r = 0; r < rays; r++) {
      const dx = D[r * 3] * ca - D[r * 3 + 2] * sa, dy = D[r * 3 + 1], dz = D[r * 3] * sa + D[r * 3 + 2] * ca, h = i * rays + r;
      dirs[h * 3] = dx; dirs[h * 3 + 1] = dy; dirs[h * 3 + 2] = dz;
      const c = trace(V, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], dx, dy, dz, 1e3, st);
      const w = Math.max(0, dy) + 0.15; wsum += w;
      if (c < 0) { open += w; hits[h] = -1; continue; }
      const q = V.index[c], f = faceOf(q, dx, dy, dz);
      if (f < 0) { back++; hits[h] = -2; continue; }
      hits[h] = direct(c, q, f);
    }
    if (back > rays * 0.3) valid[i] = 0;
    vol.vis[i] = open / wsum;
    vol.sun[i] = sunOn ? (trace(V, pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], sun.dir[0], sun.dir[1], sun.dir[2], 1e3, st) < 0 ? 1 : 0) : 1;
  }
  const tmp = { sh: new Float32Array(12) }, E = [0, 0, 0]; let extra = null;
  const gather = () => {
    const sh = new Float32Array(np * 12);
    for (let i = 0; i < np; i++) {
      if (!valid[i]) continue; let used = 0;
      for (let r = 0; r < rays; r++) {
        const h = i * rays + r, dx = dirs[h * 3], dy = dirs[h * 3 + 1], dz = dirs[h * 3 + 2], c = hits[h];
        if (c === -2) continue; used++;
        if (c < 0) skyAt(dx, dy, dz, L); else for (let k = 0; k < 3; k++) L[k] = rad[c * 3 + k] + (extra ? extra[c * 3 + k] : 0);
        for (let k = 0; k < 3; k++) { sh[i * 12 + k] += L[k]; sh[i * 12 + 3 + k] += L[k] * dx; sh[i * 12 + 6 + k] += L[k] * dy; sh[i * 12 + 9 + k] += L[k] * dz; }
      }
      for (let j = 0; j < 12; j++) sh[i * 12 + j] *= Math.PI / Math.max(1, used) * (j < 3 ? 1 : 1.7);
      // keep L1 from ringing below zero
      for (let k = 0; k < 3; k++) { const l = Math.hypot(sh[i * 12 + 3 + k], sh[i * 12 + 6 + k], sh[i * 12 + 9 + k]), m = sh[i * 12 + k] * 1.2; if (l > m && l > 0) for (let j = 1; j < 4; j++) sh[i * 12 + j * 3 + k] *= m / l; }
    }
    vol.sh = smooth(sh, vol.dims, valid); dilate(vol, valid);
  };
  gather();
  for (let b = 1; b < bounces; b++) {
    extra = new Float32Array(F * 3);
    for (let id = 0; id < F; id++) if (lit[id]) {
      center(where[Math.floor(id / 6)], P); const o = id * 3, ax = V.nrm[o], ay = V.nrm[o + 1], az = V.nrm[o + 2];
      sampleVolume(vol, P[0] + ax * V.cell * 1.5, P[1] + ay * V.cell * 1.5, P[2] + az * V.cell * 1.5, tmp); evalSH(tmp.sh, ax, ay, az, E);
      for (let k = 0; k < 3; k++) extra[o + k] = E[k] * V.alb[o + k] * Math.min(1.5, bounce) / Math.PI;
    }
    gather();
  }
  return vol;
}

// Fills invalid probes from valid neighbours.
function dilate(vol, valid) {
  const [nx, ny, nz] = vol.dims, n = nx * ny * nz; let ok = Uint8Array.from(valid);
  if (!ok.some(x => x)) return;
  for (let pass = 0; pass < 8; pass++) {
    const next = Uint8Array.from(ok); let left = 0;
    for (let i = 0; i < n; i++) {
      if (ok[i]) continue;
      const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / (nx * ny)), acc = new Float32Array(14); let c = 0;
      for (const [a, b, d] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const X = x + a, Y = y + b, Z = z + d; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
        const j = X + nx * (Y + ny * Z); if (!ok[j]) continue; c++;
        for (let k = 0; k < 12; k++) acc[k] += vol.sh[j * 12 + k]; acc[12] += vol.vis[j]; acc[13] += vol.sun[j];
      }
      if (!c) { left++; continue; }
      for (let k = 0; k < 12; k++) vol.sh[i * 12 + k] = acc[k] / c; vol.vis[i] = acc[12] / c; vol.sun[i] = acc[13] / c; next[i] = 1;
    }
    ok = next; if (!left) break;
  }
}

// One 3x3x3 tent pass over valid probes removes sampling noise.
function smooth(sh, [nx, ny, nz], valid) {
  const out = new Float32Array(sh.length);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = x + nx * (y + ny * z); if (!valid[i]) continue; let ws = 0;
    for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const X = x + a, Y = y + b, Z = z + c; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
      const j = X + nx * (Y + ny * Z); if (!valid[j]) continue;
      const w = (a ? 0.5 : 1) * (b ? 0.5 : 1) * (c ? 0.5 : 1); ws += w;
      for (let k = 0; k < 12; k++) out[i * 12 + k] += sh[j * 12 + k] * w;
    }
    for (let k = 0; k < 12; k++) out[i * 12 + k] /= ws;
  }
  return out;
}
