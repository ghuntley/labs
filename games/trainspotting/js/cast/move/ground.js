// Finds the surfaces under and in front of people: seats, beds, tables, floors.
import * as THREE from '../../gfx/three.js';

// Heights of every upward-facing surface crossed by a vertical line at (x, z), between lo and hi.
export function levels(tris, x, z, lo, hi, out = []) {
  out.length = 0;
  for (let i = 0; i < tris.length; i += 9) {
    const ax = tris[i], bx = tris[i + 3], cx = tris[i + 6];
    if ((ax < x && bx < x && cx < x) || (ax > x && bx > x && cx > x)) continue;
    const az = tris[i + 2], bz = tris[i + 5], cz = tris[i + 8];
    if ((az < z && bz < z && cz < z) || (az > z && bz > z && cz > z)) continue;
    const ay = tris[i + 1], by = tris[i + 4], cy = tris[i + 7];
    if ((ay < lo && by < lo && cy < lo) || (ay > hi && by > hi && cy > hi)) continue;
    const ux = bx - ax, uz = bz - az, vx = cx - ax, vz = cz - az, det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-9) continue;
    const uy = by - ay, vy = cy - ay;
    // skip steep faces
    const nx = uy * vz - uz * vy, nz = ux * vy - uy * vx;
    if (Math.abs(det) < 0.6 * Math.hypot(nx, det, nz)) continue;
    const px = x - ax, pz = z - az, s = (px * vz - pz * vx) / det, t = (ux * pz - uz * px) / det;
    if (s < -1e-4 || t < -1e-4 || s + t > 1 + 1e-4) continue;
    const y = ay + uy * s + vy * t;
    if (y >= lo && y <= hi) out.push(y);
  }
  return out;
}

const box = new THREE.Box3();
// Triangles of the scenery near a point, plus the tops of any props standing there.
export function nearby(stage, x, y, z, r = 1) {
  let tris = null;
  try { tris = stage.sight?.(new THREE.Vector3(x, y, z), r); } catch { tris = null; }
  const extra = [];
  for (const id in stage.props || {}) {
    const { P, m } = stage.props[id];
    if (!m || P.hidden || Math.hypot(P.x - x, P.z - z) > r + 1.5) continue;
    m.updateMatrixWorld(true); box.setFromObject(m);
    if (box.isEmpty() || box.max.x - box.min.x < 0.25 || box.max.z - box.min.z < 0.25 || box.max.x - box.min.x > 4) continue;
    const { min: a, max: b } = box, h = b.y;
    extra.push(a.x, h, a.z, b.x, h, a.z, b.x, h, b.z, a.x, h, a.z, b.x, h, b.z, a.x, h, b.z);
  }
  if (!extra.length) return tris || new Float32Array(0);
  const all = new Float32Array((tris?.length || 0) + extra.length);
  if (tris) all.set(tris); all.set(extra, tris?.length || 0);
  return all;
}

const L = [];
// The surface nearest `want` under a small patch around (x, z), or null. Several probes vote, so that slats and gaps don't fool it.
export function under(tris, x, z, want, lo, hi, spread = 0.08) {
  const found = [];
  for (const [dx, dz] of [[0, 0], [spread, 0], [-spread, 0], [0, spread], [0, -spread]]) {
    let best = null;
    for (const y of levels(tris, x + dx, z + dz, lo, hi, L)) if (best === null || Math.abs(y - want) < Math.abs(best - want)) best = y;
    if (best !== null) found.push(best);
  }
  if (found.length < 2) return null;
  found.sort((a, b) => a - b);
  return found[found.length >> 1];
}

// The highest surface under (x, z) within the range.
export function top(tris, x, z, lo, hi) {
  let best = null;
  for (const y of levels(tris, x, z, lo, hi, L)) if (best === null || y > best) best = y;
  return best;
}
