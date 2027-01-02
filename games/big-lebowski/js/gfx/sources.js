// Where the light of a place comes from: its lamps, fires and windows, and whether the sun reaches a point.
import * as THREE from './three.js';
import { SURF } from './surfaces.js';

const ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3(), inv = new THREE.Matrix4(), ball = new THREE.Sphere();

// Whether anything solid in `root` stands between `from` and a point `max` metres along `dir`.
export function blocked(root, from, dir, max = 40) {
  let found = false;
  const world = new THREE.Ray(from, dir);
  const visit = o => {
    if (found || !o.visible) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.castShadow && o.geometry.index && o.geometry.attributes.position) {
      const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
      ball.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if (world.intersectsSphere(ball) && ball.center.distanceTo(from) - ball.radius < max) {
        inv.copy(o.matrixWorld).invert(); ray.copy(world).applyMatrix4(inv);
        const k = 1 / (Math.hypot(o.matrixWorld.elements[0], o.matrixWorld.elements[1], o.matrixWorld.elements[2]) || 1), lim = max * k;
        const P = g.attributes.position.array, I = g.index.array, O = ray.origin, D = ray.direction;
        // box around the segment, to pass over most triangles cheaply
        const ex = O.x + D.x * lim, ey = O.y + D.y * lim, ez = O.z + D.z * lim;
        const x0 = Math.min(O.x, ex), x1 = Math.max(O.x, ex), y0 = Math.min(O.y, ey), y1 = Math.max(O.y, ey), z0 = Math.min(O.z, ez), z1 = Math.max(O.z, ez);
        for (let i = 0; i < I.length; i += 3) {
          const i0 = I[i] * 3, i1 = I[i + 1] * 3, i2 = I[i + 2] * 3;
          const ax = P[i0], bx = P[i1], cx = P[i2]; if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
          const az = P[i0 + 2], bz = P[i1 + 2], cz = P[i2 + 2]; if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
          const ay = P[i0 + 1], by = P[i1 + 1], cy = P[i2 + 1]; if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
          a.set(ax, ay, az); b.set(bx, by, bz); c.set(cx, cy, cz);
          if (ray.intersectTriangle(a, b, c, false, hit) && hit.distanceTo(O) < lim) { found = true; return; }
        }
      }
    }
    for (const ch of o.children) visit(ch);
  };
  visit(root);
  return found;
}

// Patches of glazing in a set, gathered into cells: [{ p: [x,y,z], area, n: [x,y,z] }].
export function windowsOf(groups, cell = 1.5) {
  const cells = new Map();
  for (const g of groups) {
    const S = SURF[g.m]; if (!S || !(S.pane || S.clear) || !g.idx) continue;
    const P = g.pos, I = g.idx;
    for (let i = 0; i < I.length; i += 3) {
      a.fromArray(P, I[i] * 3); b.fromArray(P, I[i + 1] * 3); c.fromArray(P, I[i + 2] * 3);
      const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3;
      b.sub(a); c.sub(a); b.cross(c); const area = b.length() / 2; if (area < 1e-4) continue; b.normalize();
      // large panes are spread over the cells they cover
      const n = Math.min(16, Math.ceil(area / (cell * cell * 0.5)));
      for (let s = 0; s < n; s++) {
        let x = mx, y = my, z = mz;
        if (n > 1) { let u = (s + 0.5) / n, v = ((s * 0.618) % 1); if (u + v > 1) { u = 1 - u; v = 1 - v; } const j = I[i + 1] * 3, k = I[i + 2] * 3; x = a.x + (P[j] - a.x) * u + (P[k] - a.x) * v; y = a.y + (P[j + 1] - a.y) * u + (P[k + 1] - a.y) * v; z = a.z + (P[j + 2] - a.z) * u + (P[k + 2] - a.z) * v; }
        const key = `${Math.floor(x / cell)},${Math.floor(y / (cell * 2))},${Math.floor(z / cell)}`;
        let e = cells.get(key); if (!e) cells.set(key, (e = { p: [0, 0, 0], n: [0, 0, 0], area: 0 }));
        const w = area / n, sg = e.n[0] * b.x + e.n[1] * b.y + e.n[2] * b.z < 0 ? -1 : 1;
        e.p[0] += x * w; e.p[1] += y * w; e.p[2] += z * w; e.n[0] += b.x * w * sg; e.n[1] += b.y * w * sg; e.n[2] += b.z * w * sg; e.area += w;
      }
    }
  }
  const out = [];
  for (const e of cells.values()) {
    if (e.area < 0.15) continue;
    const l = Math.hypot(...e.n) || 1;
    out.push({ p: e.p.map(v => v / e.area), n: e.n.map(v => v / l), area: e.area });
  }
  return out;
}

// Joins neighbouring patches that face the same way into whole windows.
export function joinWindows(cells, gap = 2.4) {
  const out = [], used = new Set();
  cells.forEach((c0, i) => {
    if (used.has(i)) return; used.add(i);
    const list = [c0];
    for (let k = 0; k < list.length; k++) cells.forEach((c1, j) => {
      if (used.has(j)) return; const q = list[k];
      if (Math.hypot(q.p[0] - c1.p[0], q.p[1] - c1.p[1], q.p[2] - c1.p[2]) < gap && Math.abs(q.n[0] * c1.n[0] + q.n[1] * c1.n[1] + q.n[2] * c1.n[2]) > 0.8) { used.add(j); list.push(c1); }
    });
    const area = list.reduce((s, q) => s + q.area, 0);
    out.push({ p: [0, 1, 2].map(a => list.reduce((s, q) => s + q.p[a] * q.area, 0) / area), n: c0.n, area, cells: list });
  });
  return out;
}
