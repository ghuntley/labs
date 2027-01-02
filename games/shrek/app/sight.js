// A coarse voxel copy of a set's solid scenery, so the camera can avoid looking through things that have no collider.
import * as THREE from '../vendor/three.module.min.js';

const SOFT = /leaf|leaves|foliage|fringe|tuft|hangmoss|needle|grass|fern|rope|chain|glass|glow|web|decal|water|ivy|vine/i;
const M = new THREE.Matrix4(), I = new THREE.Matrix4();

export function sightOf(root, world, o = {}) {
  const B = world.bounds, span = Math.max(B[3] - B[0], B[5] - B[2]);
  const cell = (span < 40 ? 0.25 : span < 120 ? 0.4 : 0.5) * (o.coarse ? 1.5 : 1), inv = 1 / cell;
  const x0 = B[0] - 6, y0 = B[1] - 2, z0 = B[2] - 6, nx = Math.ceil((B[3] + 6 - x0) * inv), ny = Math.ceil((Math.min(B[4], B[1] + 60) + 4 - y0) * inv), nz = Math.ceil((B[5] + 6 - z0) * inv);
  // Outdoors only what stands near the ground matters.
  const T = world.terrain, gn = T ? Math.ceil(nx * cell / 4) + 1 : 0, gm = T ? Math.ceil(nz * cell / 4) + 1 : 0, G = T && new Float32Array(gn * gm).fill(NaN);
  const ground = (x, z) => { const i = Math.max(0, Math.min(gn - 1, Math.round((x - x0) / 4))), k = Math.max(0, Math.min(gm - 1, Math.round((z - z0) / 4))), q = i * gm + k; let h = G[q]; if (h !== h) h = G[q] = T.height(x0 + i * 4, z0 + k * 4); return h; };
  const grid = new Set(); let last = -1;
  const mark = (x, y, z) => { const i = Math.floor((x - x0) * inv), j = Math.floor((y - y0) * inv), k = Math.floor((z - z0) * inv); if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) { const q = (i * nz + k) * ny + j; if (q !== last) { last = q; grid.add(q); } } };
  let budget = o.coarse ? 120000 : 300000;
  const P = new Float32Array(9);
  const bake = (geo, m) => {
    const A = geo.attributes.position, X = geo.index, n = X ? X.count : A.count, e = m.elements;
    budget -= n / 3;
    for (let t = 0; t + 2 < n; t += 3) {
      for (let v = 0; v < 3; v++) { const q = X ? X.getX(t + v) : t + v, x = A.getX(q), y = A.getY(q), z = A.getZ(q); P[v * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[v * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[v * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
      const ux = P[3] - P[0], uy = P[4] - P[1], uz = P[5] - P[2], vx = P[6] - P[0], vy = P[7] - P[1], vz = P[8] - P[2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx, area = Math.hypot(cx, cy, cz);
      if (area < 2e-4) continue;
      // Floors never stand in the way.
      const base = T ? ground(P[0], P[2]) : world.floor;
      if (T && P[1] > base + 14 && P[4] > base + 14) continue;
      if (base !== null && Math.abs(cy) / area > 0.8 && P[1] < base + 0.35) continue;
      const l = Math.sqrt(Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz)), s = Math.min(40, Math.ceil(l * inv * 1.3));
      if (s <= 1) { mark(P[0], P[1], P[2]); continue; }
      for (let a = 0; a <= s; a++) for (let b = 0; a + b <= s; b++) { const fa = a / s, fb = b / s; mark(P[0] + ux * fa + vx * fb, P[1] + uy * fa + vy * fb, P[2] + uz * fa + vz * fb); }
    }
  };
  root.updateMatrixWorld(true);
  const jobs = [];
  const walk = o => {
    if (!o.visible || /^(bound_|spin_|sway_)/.test(o.name) || o.userData.update || o.userData.set) return;
    if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes.position) {
      const mat = [].concat(o.material)[0];
      if (mat && !mat.transparent && !(mat.alphaTest > 0) && mat.visible !== false && mat.colorWrite !== false && !SOFT.test(mat.name || '')) {
        const W = o.matrixWorld.clone();
        if (o.isInstancedMesh) { for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, I); jobs.push([o.geometry, M.multiplyMatrices(W, I).clone()]); } }
        else jobs.push([o.geometry, W]);
      }
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  // Bake a slice at a time; `ready` once everything is in.
  const work = ms => { const end = performance.now() + ms; while (jobs.length && budget > 0) { bake(...jobs.pop()); if (performance.now() > end) return false; } jobs.length = 0; return true; };
  const at = (x, y, z) => { const i = Math.floor((x - x0) * inv), j = Math.floor((y - y0) * inv), k = Math.floor((z - z0) * inv); return i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && grid.has((i * nz + k) * ny + j); };
  return {
    work, get size() { return grid.size; },
    // Fraction along a→b of the first obstruction, or -1.
    hit(a, b, from = 0.5) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz); if (l <= from) return -1;
      const st = cell * 0.7;
      for (let d = Math.max(from, cell * 1.5); d <= l; d += st) { const t = d / l; if (at(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t)) return t; }
      return at(b[0], b[1], b[2]) ? 1 : -1;
    },
  };
}
