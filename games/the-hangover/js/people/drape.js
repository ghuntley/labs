// The outer surface of a dressed torso, sampled from its mesh, so that straps and carriers lie on the clothes and move with them.
import * as THREE from '../../vendor/three.js';
import { B, SIDE, clamp, mix } from './rig.js';

const NA = 48, NY = 40, CELL = 0.04;
const LIMB = new Uint8Array(64);
for (const S of SIDE) { for (const b of [S.arm, S.fore, S.hand, S.twist, ...S.fingers.flat()]) LIMB[b] = 1; }
const UPPER = new Uint8Array(64); for (const S of SIDE) UPPER[S.arm] = 1;

// mesh: decoded body. Returns null without one.
export function surface(mesh, F) {
  if (!mesh) return null;
  if (mesh.surface) return mesh.surface;
  const P = mesh.pos, J = mesh.attrs.skinIndex.array, W = mesh.attrs.skinWeight.array, I = mesh.index.array, k = F.k;
  const shY = F.J[B.upperArmL * 3 + 1], shX = F.J[B.upperArmL * 3], shZ = F.J[B.upperArmL * 3 + 2];
  const y0 = F.hip - 0.2 * k, y1 = shY + 0.16 * k, cz = F.fit.shell?.cz || 0;
  const R = new Float32Array(NA * NY);
  const limb = new Float32Array(mesh.n);
  for (let i = 0; i < mesh.n; i++) { let l = 0; for (let q = 0; q < 4; q++) if (LIMB[J[i * 4 + q]]) l += W[i * 4 + q] / 255; limb[i] = l; }
  const grid = new Map(), key = (x, y, z) => ((Math.floor(x / CELL) + 64) * 128 + Math.floor(y / CELL)) * 128 + Math.floor(z / CELL) + 64;
  const pts = [], src = [];
  const splat = (x, y, z) => {
    if (y < y0 || y > y1) return;
    const dz = z - cz, r = Math.hypot(x, dz), a = Math.floor(((Math.atan2(x, dz) / (Math.PI * 2) + 1) % 1) * NA) % NA, row = Math.min(NY - 1, Math.floor(((y - y0) / (y1 - y0)) * NY));
    const c = row * NA + a; if (r > R[c]) R[c] = r;
  };
  for (let t = 0; t < mesh.near; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2];
    if (limb[a] > 0.5 || limb[b] > 0.5 || limb[c] > 0.5) continue;
    const A = a * 3, Bb = b * 3, C = c * 3;
    if (P[A + 1] < y0 - 0.05 || P[A + 1] > y1 + 0.05) continue;
    const e = Math.max(Math.hypot(P[A] - P[Bb], P[A + 1] - P[Bb + 1], P[A + 2] - P[Bb + 2]), Math.hypot(P[A] - P[C], P[A + 1] - P[C + 1], P[A + 2] - P[C + 2]));
    const n = clamp(Math.ceil(e / 0.015), 1, 8);
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) {
      const u = i / n, v = j / n, w = 1 - u - v;
      const x = P[A] * w + P[Bb] * u + P[C] * v, y = P[A + 1] * w + P[Bb + 1] * u + P[C + 1] * v, z = P[A + 2] * w + P[Bb + 2] * u + P[C + 2] * v;
      const s = w >= u && w >= v ? a : u >= v ? b : c;
      splat(x, y, z);
      const kk = key(x, y, z); let L = grid.get(kk); if (!L) grid.set(kk, (L = []));
      if (L.length < 24) { L.push(src.length); pts.push(x, y, z); src.push(s); }
    }
  }
  // fill gaps and bridge hollows, as cloth under tension would
  for (let r = 0; r < NY; r++) {
    const o = r * NA; let any = false; for (let a = 0; a < NA; a++) if (R[o + a] > 0) any = true;
    if (!any) { for (let a = 0; a < NA; a++) R[o + a] = r ? R[o - NA + a] : F.girth(y0, (a / NA) * Math.PI * 2); continue; }
    for (let a = 0; a < NA; a++) if (!R[o + a]) {
      let l = 1, m = 1; while (!R[o + ((a - l + NA) % NA)]) l++; while (!R[o + ((a + m) % NA)]) m++;
      const L = (a - l + NA) % NA, M = (a + m) % NA;
      for (let q = 0; q < m; q++) { R[o + ((a + q) % NA)] = mix(R[o + L], R[o + M], (l + q) / (l + m)); }
      a += m - 1;
    }
  }
  const S = R.slice();
  for (let it = 0; it < 2; it++) {
    const T = S.slice();
    for (let r = 0; r < NY; r++) for (let a = 0; a < NA; a++) {
      const g = (dr, da) => T[clamp(r + dr, 0, NY - 1) * NA + ((a + da + NA) % NA)];
      S[r * NA + a] = Math.max(R[r * NA + a] * 0.985, (g(0, 0) * 2 + g(0, 1) + g(0, -1) + g(1, 0) + g(-1, 0)) / 6);
    }
  }
  const girth = (y, a) => {
    const fy = clamp(((y - y0) / (y1 - y0)) * NY - 0.5, 0, NY - 1.001), r = Math.floor(fy), ty = fy - r;
    const fa = (((a / (Math.PI * 2)) % 1) + 1) % 1 * NA - 0.5, f0 = Math.floor(fa), ta = fa - f0, c0 = (f0 + NA) % NA, c1 = (c0 + 1) % NA;
    return mix(mix(S[r * NA + c0], S[r * NA + c1], ta), mix(S[(r + 1) * NA + c0], S[(r + 1) * NA + c1], ta), ty);
  };
  const each = (x, y, z, rad, fn) => {
    const n = Math.ceil(rad / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let l = -n; l <= n; l++) { const L = grid.get(key(x + i * CELL, y + j * CELL, z + l * CELL)); if (L) for (const q of L) fn(pts[q * 3], pts[q * 3 + 1], pts[q * 3 + 2], src[q]); }
  };
  // Outermost depth along Z at (x, y), on the front (sg 1) or back (sg -1).
  const depth = (x, y, sg = 1, rad = 0.025) => {
    let best = -9; const n = Math.ceil(rad / CELL);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (let z = cz + sg * 0.6; sg * (z - cz) > -0.15; z -= sg * CELL) {
      const L = grid.get(key(x + i * CELL, y + j * CELL, z)); if (!L) continue;
      for (const q of L) if (Math.abs(pts[q * 3] - x) < rad && Math.abs(pts[q * 3 + 1] - y) < rad) best = Math.max(best, pts[q * 3 + 2] * sg);
      if (best > -9 && sg * z < best - CELL) break;
    }
    return best > -9 ? best * sg : null;
  };
  // Height of the shoulder at (x, z).
  const height = (x, z, rad = 0.02) => {
    let best = -9;
    for (let y = y1; y > shY - 0.2; y -= CELL) for (let i = -1; i <= 1; i++) for (let l = -1; l <= 1; l++) {
      const L = grid.get(key(x + i * CELL, y, z + l * CELL)); if (L) for (const q of L) if (Math.abs(pts[q * 3] - x) < rad && Math.abs(pts[q * 3 + 2] - z) < rad) best = Math.max(best, pts[q * 3 + 1]);
    }
    return best > -9 ? best : null;
  };
  // Skin weights of the cloth around a point.
  const acc = new Float32Array(64);
  const skin = (x, y, z) => {
    acc.fill(0); let tot = 0;
    for (const rad of [0.04, 0.08]) {
      each(x, y, z, rad, (px, py, pz, s) => {
        const d = Math.hypot(px - x, py - y, pz - z); if (d > rad) return; const w = 1 - d / rad + 0.05;
        for (let q = 0; q < 4; q++) { let b = J[s * 4 + q]; const v = W[s * 4 + q] * w; if (!v) continue; if (LIMB[b]) b = UPPER[b] ? (b === B.upperArmL ? B.shoulderL : B.shoulderR) : B.upperChest; acc[b] += v; tot += v; }
      });
      if (tot > 0) break;
    }
    if (!tot) return null;
    const out = []; for (let b = 0; b < 64; b++) if (acc[b] > tot * 0.04) out.push([b, acc[b]]);
    return out.sort((p, q) => q[1] - p[1]).slice(0, 4);
  };
  // Distance from centre c along direction d to the outermost cloth.
  const reach = (c, d, max = 0.6, rad = 0.022) => {
    let best = 0;
    for (let t = 0.04; t <= max; t += CELL * 0.75) each(c[0] + d[0] * t, c[1] + d[1] * t, c[2] + d[2] * t, CELL * 0.5, (px, py, pz) => {
      const x = px - c[0], y = py - c[1], z = pz - c[2], s = x * d[0] + y * d[1] + z * d[2]; if (s <= best || s > max) return;
      if (Math.hypot(x - d[0] * s, y - d[1] * s, z - d[2] * s) < rad) best = s;
    });
    return best;
  };
  return (mesh.surface = { girth, depth, height, skin, reach, cz, shX, shY, shZ });
}

// Lays a path of points onto the surface. centre(p, i) gives the point inside the body each one is pushed out from.
export function drape(S, path, centre, pad, closed = false, relax = 3) {
  const n = path.length, C = [], D = [], L = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = path[i], c = centre(p, i); let x = p[0] - c[0], y = p[1] - c[1], z = p[2] - c[2]; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    C.push(c); D.push([x, y, z]); L[i] = S.reach(c, D[i], Math.max(l + 0.15, 0.5)) || l;
  }
  const at = i => (closed ? (i + n) % n : clamp(i, 0, n - 1));
  let M = L.slice();
  for (let i = 0; i < n; i++) M[i] = Math.max(L[i], (L[at(i - 1)] + L[at(i + 1)]) / 2);
  for (let it = 0; it < relax; it++) { const T = M.slice(); for (let i = 0; i < n; i++) M[i] = Math.max(L[i], (T[at(i - 1)] + 2 * T[i] + T[at(i + 1)]) / 4); }
  return { P: Array.from(M, (m, i) => [C[i][0] + D[i][0] * (m + pad), C[i][1] + D[i][1] * (m + pad), C[i][2] + D[i][2] * (m + pad)]), N: D };
}

// Measurements of the baby held in front, in its own space. Defaults fit the shared baby model.
// rim: where the hands rest over the front edge; knee: the top of the thighs.
export const BABY = { w: 0.092, back: -0.063, front: 0.105, chest: 0.085, low: 0.03, arm: 0.278, neck: 0.324, top: 0.5, head: -0.075, rim: 0.238, knee: 0.13 };
const measured = new WeakMap();
export function measureBaby(root) {
  if (!/baby/.test(root.name)) return null;
  let mesh = null; root.traverse(o => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  if (!mesh) return null;
  const g = mesh.geometry; if (measured.has(g)) return measured.get(g);
  const bones = mesh.skeleton.bones, trunk = bones.map(b => /^(hips|spine|chest|pelvis|torso|body)/i.test(b.name)), head = bones.map(b => /^head/i.test(b.name)), thigh = bones.map(b => /^thigh/i.test(b.name));
  const hands = bones.filter(b => /^hand/i.test(b.name));
  const armB = bones.find(b => /arm.*l$|^l.*arm/i.test(b.name)), neckB = bones.find(b => /neck/i.test(b.name));
  if (!trunk.some(Boolean) || !armB || !neckB) { measured.set(g, BABY); return BABY; }
  root.updateMatrixWorld(true); mesh.skeleton.update();
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), v = new THREE.Vector3();
  const arm = armB.getWorldPosition(v).applyMatrix4(inv).y, neck = neckB.getWorldPosition(v).applyMatrix4(inv).y;
  const P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, step = Math.max(1, Math.floor(P.count / 3000));
  const m = { w: 0, back: 0, front: 0, chest: 0, low: 1, arm, neck, top: 0, head: 0, rim: arm - 0.05, knee: 0 };
  // the lower hand, in case the other is waving
  if (hands.length) m.rim = clamp(Math.min(...hands.map(b => b.getWorldPosition(v).applyMatrix4(inv).y)) - 0.012, arm - 0.07, arm - 0.02);
  for (let i = 0; i < P.count; i += step) {
    let bj = 0, bw = -1; for (let q = 0; q < 4; q++) { const w = W.getComponent(i, q); if (w > bw) { bw = w; bj = J.getComponent(i, q); } }
    if (!trunk[bj] && !head[bj] && !thigh[bj]) continue;
    mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
    if (thigh[bj]) { m.knee = Math.max(m.knee, v.y); continue; }
    if (head[bj]) { m.top = Math.max(m.top, v.y); m.head = Math.min(m.head, v.z); continue; }
    m.low = Math.min(m.low, v.y); m.back = Math.min(m.back, v.z); m.front = Math.max(m.front, v.z);
    if (v.y < arm - 0.04) m.w = Math.max(m.w, Math.abs(v.x));
    if (Math.abs(v.y - (arm - 0.03)) < 0.02) m.chest = Math.max(m.chest, v.z);
  }
  const ok = m.w > 0.05 && m.w < 0.16 && m.front > 0.05 && m.front < 0.22 && arm > 0.15 && arm < 0.4 && m.chest > 0.03;
  const out = ok ? { ...m, top: m.top || neck + 0.16, head: m.head || m.back, knee: clamp(m.knee || m.low + 0.09, m.low + 0.06, m.low + 0.12) } : BABY;
  measured.set(g, out); return out;
}
