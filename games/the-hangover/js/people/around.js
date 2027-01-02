// Finds what a seated body can rest its hands on: the table in front of it, or the steering wheel of its car.
import * as THREE from '../../vendor/three.js';
import { FEEL } from './tuning.js';

const NX = 9, NZ = 20, X0 = -0.24, DX = 0.06, Z0 = 0.1, DZ = 0.04; // patch in front of the sitter, in figure space
const Z1 = Z0 + (NZ - 1) * DZ;
const top = new Float32Array(NX * NZ), V = new Float32Array(9);
const M = new THREE.Matrix4(), I = new THREE.Matrix4(), inv = new THREE.Matrix4(), box = new THREE.Box3(), patch = new THREE.Box3();

// Height of the highest surface over each cell of the patch. Returns false when there was nothing to look at.
function survey(roots, pos, heading, y0, y1) {
  top.fill(-1);
  const s = Math.sin(heading), c = Math.cos(heading);
  // world -> figure
  inv.set(c, 0, -s, -(pos[0] * c - pos[2] * s), 0, 1, 0, -pos[1], s, 0, c, -(pos[0] * s + pos[2] * c), 0, 0, 0, 1);
  patch.min.set(X0 - DX, y0, Z0 - DZ); patch.max.set(-X0 + DX, y1, Z0 + NZ * DZ);
  let any = false;
  const scan = (g, m) => {
    box.copy(g.boundingBox).applyMatrix4(m); if (!box.intersectsBox(patch)) return;
    const P = g.attributes.position, idx = g.index, e = m.elements;
    const plain = !P.isInterleavedBufferAttribute && !P.normalized && P.itemSize === 3 ? P.array : null;
    const end = Math.min(idx ? idx.count : P.count, g.drawRange.start + g.drawRange.count), ix = idx?.array;
    const v = V;
    for (let i = g.drawRange.start; i + 2 < end; i += 3) {
      for (let k = 0; k < 3; k++) {
        const j = ix ? ix[i + k] : i + k;
        const x = plain ? plain[j * 3] : P.getX(j), y = plain ? plain[j * 3 + 1] : P.getY(j), z = plain ? plain[j * 3 + 2] : P.getZ(j);
        const o = k * 3;
        v[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      }
      if ((v[1] < y0 && v[4] < y0 && v[7] < y0) || (v[1] > y1 && v[4] > y1 && v[7] > y1)) continue;
      if ((v[0] < X0 && v[3] < X0 && v[6] < X0) || (v[0] > -X0 && v[3] > -X0 && v[6] > -X0)) continue;
      if ((v[2] < Z0 && v[5] < Z0 && v[8] < Z0) || (v[2] > Z1 && v[5] > Z1 && v[8] > Z1)) continue;
      fill(v, y0, y1);
    }
  };
  const walk = o => {
    if (!o.visible || o.userData.hgIgnore || o.userData.car || o.name === 'crowd' || o.name.startsWith('person:') || o.name.startsWith('car:')) return;
    const g = o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.geometry;
    if (g && g.attributes.position?.count) {
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (mat && mat.visible !== false && mat.colorWrite !== false && !mat.isMeshBasicMaterial && !mat.isShaderMaterial && mat.blending !== THREE.AdditiveBlending && !(mat.transparent && mat.opacity < 0.15)) {
        if (!g.boundingBox) g.computeBoundingBox();
        any = true;
        if (o.isInstancedMesh) {
          if (!o.boundingBox) o.computeBoundingBox();
          M.multiplyMatrices(inv, o.matrixWorld);
          if (box.copy(o.boundingBox).applyMatrix4(M).intersectsBox(patch)) for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, I); scan(g, I.premultiply(M)); }
        } else scan(g, M.multiplyMatrices(inv, o.matrixWorld));
      }
    }
    for (const ch of o.children) walk(ch);
  };
  for (const r of roots) if (r) { r.updateMatrixWorld(); walk(r); }
  return any;
}

function fill(v, y0, y1) {
  const ax = v[0], az = v[2], bx = v[3] - ax, bz = v[5] - az, cx = v[6] - ax, cz = v[8] - az, det = bx * cz - cx * bz;
  if (Math.abs(det) < 1e-9) return;
  const by = v[4] - v[1], cy = v[7] - v[1];
  // only faces that lie fairly flat
  const nx = by * cz - bz * cy, nz = bx * cy - by * cx;
  if (Math.abs(det) < 0.6 * Math.hypot(nx, det, nz)) return;
  const i0 = Math.max(0, Math.ceil((Math.min(ax, v[3], v[6]) - X0) / DX)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, v[3], v[6]) - X0) / DX));
  const j0 = Math.max(0, Math.ceil((Math.min(az, v[2], v[8]) - Z0) / DZ)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, v[5], v[8]) - Z0) / DZ));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const px = X0 + i * DX - ax, pz = Z0 + j * DZ - az, u = (px * cz - cx * pz) / det, w = (bx * pz - px * bz) / det;
    if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
    const y = v[1] + by * u + cy * w; if (y < y0 || y > y1) continue;
    const k = j * NX + i; if (y > top[k]) top[k] = y;
  }
}

// Reads a table out of the surveyed patch: { y, edge: [left, right] } in figure space.
function readTable(T) {
  const row = j => { let n = 0; for (let i = 1; i < NX - 1; i++) if (T[j * NX + i] > 0) n++; return n >= 4; };
  let j0 = -1;
  for (let j = 1; j < NZ - 3; j++) if (row(j) && row(j + 1) && row(j + 2)) { j0 = j; break; }
  if (j0 < 0) return null;
  // the commonest height just past the edge, ignoring what stands on it
  const hs = [];
  for (let j = j0; j < Math.min(NZ, j0 + 6); j++) for (let i = 0; i < NX; i++) if (T[j * NX + i] > 0) hs.push(T[j * NX + i]);
  hs.sort((a, b) => a - b);
  // the broadest level; of two close together (a slab and its top) the upper one
  let y = hs[0], most = 0;
  for (const h of hs) { const n = hs.filter(o => Math.abs(o - h) < 0.012).length; if (n > most * 1.15 || (n >= most * 0.6 && n >= hs.length * 0.25 && h > y + 0.012 && h < y + 0.08)) { most = Math.max(most, n); y = h; } }
  const near = hs.filter(h => Math.abs(h - y) < 0.012); y = near.reduce((a, b) => a + b, 0) / near.length;
  const side = (a, b) => {
    for (let j = 0; j < NZ - 1; j++) { let n = 0, m = 0; for (let i = a; i <= b; i++) { if (T[j * NX + i] > y - 0.06) n++; if (T[(j + 1) * NX + i] > y - 0.06) m++; } if (n >= 2 && m >= 2) return Z0 + j * DZ - DZ / 2; }
    return Z0 + j0 * DZ;
  };
  // height under each hand, which may be a raised rail
  const under = (a, b, e) => {
    const j = Math.round((e + 0.1 - Z0) / DZ), L = [];
    for (let q = Math.max(0, j - 1); q <= Math.min(NZ - 1, j + 1); q++) for (let i = a; i <= b; i++) { const h = T[q * NX + i]; if (h > y - 0.08 && h < y + 0.08) L.push(h); }
    L.sort((m, n) => m - n); return L.length ? L[L.length >> 1] : y;
  };
  const edge = [side(5, 8), side(0, 3)];
  return { y, edge, top: [under(5, 8, edge[0]), under(0, 3, edge[1])] };
}

// The table in front of a seated actor. `roots` are the groups holding the scenery.
export function findTable(roots, world, pos, heading, seat, keys = false) {
  const y0 = seat + (keys ? 0.12 : FEEL.tableMinM), y1 = seat + (keys ? 0.4 : FEEL.tableMaxM);
  const seen = roots && survey(roots, pos, heading, y0, y1);
  if (seen) { const t = readTable(top); if (t) return t; }
  // collision is coarser than what is drawn, so it only stands in for named tables once scenery has been read
  return keys ? null : fromSolids(world, pos, heading, y0, y1, seen);
}

function fromSolids(world, pos, heading, y0, y1, strict) {
  if (!world?.solids) return null;
  const s = Math.sin(heading), c = Math.cos(heading);
  const at = (x, z) => { const wx = pos[0] + x * c + z * s, wz = pos[2] - x * s + z * c; let best = null; for (const q of world.solids) { const y = q.y1 - pos[1]; if (q.kind !== 'ramp' && !q.soft && y >= y0 && y <= y1 && world.inside(q, wx, wz)) best = q; } return best; };
  if (at(0, 0.05)) return null; // the sitter is inside it: a sofa or a padded block
  for (let z = 0.15; z < 0.8; z += 0.03) {
    const q = at(0, z); if (!q || !at(0, z + 0.15)) continue;
    if (strict && !/table|desk|bar|counter|bj|blackjack/i.test(q.tag)) return null;
    const e = x => { for (let d = 0.1; d < 0.9; d += 0.03) if (at(x, d)) return d; return z; };
    return { y: q.y1 - pos[1], edge: [e(0.15), e(-0.15)] };
  }
  return null;
}

// The steering wheel of the car an actor drives, in the actor's figure space: { x, y, z, r, tilt, turn }.
const wheels = new WeakMap();
export function findWheel(live, host, pos, heading) {
  if (!live || !host) return null;
  let car = null;
  for (const o of live.children) { const k = o.userData.car; if (k && k.t === host) { car = k; break; } }
  const st = car?.ready && car.parts?.steer; if (!st) return null;
  let w = wheels.get(st);
  if (!w) {
    const tilt = st.userData.tilt || 0.4; let r = 0;
    st.traverse(m => { const g = m.isMesh && m.geometry; if (!g) return; if (!g.boundingBox) g.computeBoundingBox(); r = Math.max(r, g.boundingBox.max.x, -g.boundingBox.min.x); });
    wheels.set(st, (w = { r: r > 0.1 && r < 0.4 ? r - 0.018 : 0.18, tilt }));
  }
  car.root.updateMatrixWorld();
  const p = st.getWorldPosition(_p), s = Math.sin(heading), c = Math.cos(heading), dx = p.x - pos[0], dz = p.z - pos[2];
  const x = dx * c - dz * s, z = dx * s + dz * c;
  if (Math.abs(x) > 0.35 || z < 0.15 || z > 0.9) return null;
  // how far the wheel has turned
  const q = st.quaternion, ax = car.steerAxis; let turn = 0;
  if (ax) turn = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w);
  return { x, y: p.y - pos[1], z, r: w.r, tilt: w.tilt, turn };
}
const _p = new THREE.Vector3();
