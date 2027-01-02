// The solid surfaces around one figure, gathered from the set and nearby furniture into the figure's own frame.
// Used once per placement to find seats, tables and floors.

const SKIP = /decal|glass|pane|clear|window|lamp|leaf|leaves|foliage|grass/;

/** Triangles of the meshes under `roots` inside the box [x0, y0, z0, x1, y1, z1] given in the frame of `root`. */
export function solids(roots, root, box) {
  const o = root.position, ry = root.rotation.y, c = Math.cos(ry), s = Math.sin(ry), k = 1 / (root.scale.x || 1);
  const [x0, y0, z0, x1, y1, z1] = box, R = Math.hypot(Math.max(-x0, x1), Math.max(-z0, z1)) / k;
  const wx0 = o.x - R, wx1 = o.x + R, wz0 = o.z - R, wz1 = o.z + R, wy0 = o.y + y0 / k, wy1 = o.y + y1 / k;
  const out = [], v = new Float64Array(9);
  for (const top of roots) {
    if (!top) continue;
    top.updateMatrixWorld(true);
    top.traverseVisible(m => {
      if (!m.isMesh || m.isInstancedMesh || m.isSkinnedMesh || !m.castShadow || !m.geometry?.index) return;
      if (m.userData.m && SKIP.test(m.userData.m)) return;
      const g = m.geometry, A = g.attributes.position; if (!A || A.isInterleavedBufferAttribute || A.itemSize !== 3 || A.normalized) return;
      const P = A.array, I = g.index.array, e = m.matrixWorld.elements;
      const moved = e[12] || e[13] || e[14] || e[0] !== 1 || e[5] !== 1 || e[10] !== 1;
      if (moved) {
        if (!g.boundingSphere) g.computeBoundingSphere();
        const b = g.boundingSphere, r = b.radius * Math.hypot(e[0], e[1], e[2]), q = b.center;
        const cx = e[0] * q.x + e[4] * q.y + e[8] * q.z + e[12], cz = e[2] * q.x + e[6] * q.y + e[10] * q.z + e[14];
        if (Math.hypot(cx - o.x, cz - o.z) > R + r) return;
      }
      for (let i = 0; i < I.length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const n = I[i + j] * 3, x = P[n], y = P[n + 1], z = P[n + 2];
          if (moved) { v[j * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; v[j * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; v[j * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; }
          else { v[j * 3] = x; v[j * 3 + 1] = y; v[j * 3 + 2] = z; }
        }
        if ((v[0] < wx0 && v[3] < wx0 && v[6] < wx0) || (v[0] > wx1 && v[3] > wx1 && v[6] > wx1)) continue;
        if ((v[2] < wz0 && v[5] < wz0 && v[8] < wz0) || (v[2] > wz1 && v[5] > wz1 && v[8] > wz1)) continue;
        if ((v[1] < wy0 && v[4] < wy0 && v[7] < wy0) || (v[1] > wy1 && v[4] > wy1 && v[7] > wy1)) continue;
        for (let j = 0; j < 9; j += 3) { const dx = v[j] - o.x, dz = v[j + 2] - o.z; v[j] = (dx * c - dz * s) * k; v[j + 1] = (v[j + 1] - o.y) * k; v[j + 2] = (dx * s + dz * c) * k; }
        if ((v[0] < x0 && v[3] < x0 && v[6] < x0) || (v[0] > x1 && v[3] > x1 && v[6] > x1) || (v[2] < z0 && v[5] < z0 && v[8] < z0) || (v[2] > z1 && v[5] > z1 && v[8] > z1)) continue;
        for (let j = 0; j < 9; j++) out.push(v[j]);
      }
    });
  }
  return Float32Array.from(out);
}

/** A probe over triangles: (x, y, z, dx, dy, dz, max) => distance to the first surface, or max. */
export function caster(T) {
  const cast = (x, y, z, dx, dy, dz, max) => {
    let best = max;
    const ex = x + dx * max, ey = y + dy * max, ez = z + dz * max;
    const lx = Math.min(x, ex), hx = Math.max(x, ex), ly = Math.min(y, ey), hy = Math.max(y, ey), lz = Math.min(z, ez), hz = Math.max(z, ez);
    for (let i = 0; i < T.length; i += 9) {
      const ax = T[i], bx = T[i + 3], cx = T[i + 6];
      if ((ax < lx && bx < lx && cx < lx) || (ax > hx && bx > hx && cx > hx)) continue;
      const az = T[i + 2], bz = T[i + 5], cz = T[i + 8];
      if ((az < lz && bz < lz && cz < lz) || (az > hz && bz > hz && cz > hz)) continue;
      const ay = T[i + 1], by = T[i + 4], cy = T[i + 7];
      if ((ay < ly && by < ly && cy < ly) || (ay > hy && by > hy && cy > hy)) continue;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      const px = dy * vz - dz * vy, py = dz * vx - dx * vz, pz = dx * vy - dy * vx, det = ux * px + uy * py + uz * pz;
      if (det > -1e-10 && det < 1e-10) continue;
      const inv = 1 / det, tx = x - ax, ty = y - ay, tz = z - az, u = (tx * px + ty * py + tz * pz) * inv;
      if (u < 0 || u > 1) continue;
      const qx = ty * uz - tz * uy, qy = tz * ux - tx * uz, qz = tx * uy - ty * ux, w = (dx * qx + dy * qy + dz * qz) * inv;
      if (w < 0 || u + w > 1) continue;
      const d = (vx * qx + vy * qy + vz * qz) * inv;
      if (d > 0 && d < best) best = d;
    }
    return best;
  };
  cast.tris = T; return cast;
}

/** What surrounds the actor `f`: a probe in its frame, the people beside it and small things on nearby surfaces. */
export function around(f) {
  const C = f.scene, S = C?.stage, root = f.root;
  if (!C) return null;
  const o = root.position, ry = root.rotation.y, c = Math.cos(ry), s = Math.sin(ry), k = 1 / (root.scale.x || 1);
  const loc = (x, y, z) => { const dx = x - o.x, dz = z - o.z; return [(dx * c - dz * s) * k, (y - o.y) * k, (dx * s + dz * c) * k]; };
  const near = [], things = [];
  const g = C.g;
  if (g?.cast) for (const id in g.cast) {
    const a = g.cast[id]; if (a === C.who || a.hidden || a.o?.ghost || a.animal) continue;
    const p = loc(a.b.x, a.b.y + (a.dy || 0), a.b.z); if (Math.hypot(p[0], p[2]) < 2.5 && Math.abs(p[1]) < 1) near.push({ p, extra: !!a.extra, id });
  }
  near.sort((a, b) => Math.hypot(a.p[0], a.p[2]) - Math.hypot(b.p[0], b.p[2]));
  let probe;
  if (S?.v?.world) {
    const roots = [S.v.world];
    for (const id in S.props || {}) {
      const { m, p } = S.props[id]; if (!m || p.hidden || Math.hypot(p.x - o.x, p.z - o.z) > 1.6 || p.data?.hold) continue;
      const q = loc(p.x, p.y, p.z);
      if (/chair|sofa|couch|bench|stool|table|desk|seat|throne|lounger/.test(p.model) && !/powerchair/.test(p.model)) roots.push(m);
      else if (q[1] > 0.5 && q[2] > 0.1 && Math.abs(q[0]) < 0.6) things.push(q);
    }
    const T = solids(roots, root, [-0.9, -0.5, -0.8, 0.9, 1.6, 1.2]);
    probe = caster(T);
  } else if (C.probe) probe = (x, y, z, dx, dy, dz, max) => C.probe(o.x + (x * c + z * s) / k, o.y + y / k, o.z + (z * c - x * s) / k, dx * c + dz * s, dy, dz * c - dx * s, max / k) * k;
  else return null;
  return { probe, near, things };
}

/** Changes when dressing of the set is switched on or off, or furniture comes and goes. */
export function dressed(f) {
  const g = f.scene?.g; if (!g?.tags) return '';
  let k = ''; for (const t of g.tags) k += t + ',';
  return k;
}
