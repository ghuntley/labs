// Finds what stands in the way of a camera, from the triangles near its subject.
import * as THREE from './three.js';

const ray = new THREE.Ray(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), hit = new THREE.Vector3();

// The triangles of `roots` within `r` of point `p`, in world space.
export function gather(roots, p, r) {
  const out = [];
  const x0 = p.x - r, x1 = p.x + r, y0 = p.y - r, y1 = p.y + r, z0 = p.z - r, z1 = p.z + r;
  for (const root of roots) root.traverseVisible(o => {
    if (!o.isMesh || o.isInstancedMesh || !o.castShadow || !o.geometry.index) return;
    const g = o.geometry, P = g.attributes.position.array, I = g.index.array, e = o.matrixWorld.elements;
    const moved = e[12] || e[13] || e[14] || e[0] !== 1 || e[10] !== 1;
    if (moved && Math.hypot(e[12] - p.x, e[14] - p.z) > r + (g.boundingSphere?.radius || 10) * Math.hypot(e[0], e[1], e[2])) return;
    for (let i = 0; i < I.length; i += 3) {
      const i0 = I[i] * 3, i1 = I[i + 1] * 3, i2 = I[i + 2] * 3;
      a.fromArray(P, i0); b.fromArray(P, i1); c.fromArray(P, i2);
      if (moved) { a.applyMatrix4(o.matrixWorld); b.applyMatrix4(o.matrixWorld); c.applyMatrix4(o.matrixWorld); }
      if ((a.x < x0 && b.x < x0 && c.x < x0) || (a.x > x1 && b.x > x1 && c.x > x1) || (a.z < z0 && b.z < z0 && c.z < z0) || (a.z > z1 && b.z > z1 && c.z > z1) || (a.y < y0 && b.y < y0 && c.y < y0) || (a.y > y1 && b.y > y1 && c.y > y1)) continue;
      out.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    }
  });
  return Float32Array.from(out);
}

// How far one can see from `from` toward `to` before meeting a triangle.
export function reach(tris, from, to) {
  ray.origin.copy(from); ray.direction.subVectors(to, from);
  let best = ray.direction.length(); if (best < 1e-4) return 0;
  ray.direction.divideScalar(best);
  const x0 = Math.min(from.x, to.x), x1 = Math.max(from.x, to.x), y0 = Math.min(from.y, to.y), y1 = Math.max(from.y, to.y), z0 = Math.min(from.z, to.z), z1 = Math.max(from.z, to.z);
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], bx = tris[i + 3], cx = tris[i + 6];
    if ((ax < x0 && bx < x0 && cx < x0) || (ax > x1 && bx > x1 && cx > x1)) continue;
    const az = tris[i + 2], bz = tris[i + 5], cz = tris[i + 8];
    if ((az < z0 && bz < z0 && cz < z0) || (az > z1 && bz > z1 && cz > z1)) continue;
    const ay = tris[i + 1], by = tris[i + 4], cy = tris[i + 7];
    if ((ay < y0 && by < y0 && cy < y0) || (ay > y1 && by > y1 && cy > y1)) continue;
    a.set(ax, ay, az); b.set(bx, by, bz); c.set(cx, cy, cz);
    if (ray.intersectTriangle(a, b, c, false, hit)) { const d = hit.distanceTo(from); if (d < best) best = d; }
  }
  return best;
}
