// Outlines of the floor fights take place on. Pure.

// Convex hull of [[x, z], ...], counter-clockwise.
export function hull(points) {
  const P = points.map(p => [p[0], p[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
  if (P.length < 3) return P;
  const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = list => { const h = []; for (const p of list) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(P), ...half(P.slice().reverse())];
}

// Distance from (x, z) to a convex outline; 0 inside.
export function hullDist(H, x, z) {
  if (!H.length) return Infinity;
  if (H.length === 1) return Math.hypot(x - H[0][0], z - H[0][1]);
  let inside = H.length > 2, best = Infinity;
  for (let i = 0; i < H.length; i++) {
    const a = H[i], b = H[(i + 1) % H.length], dx = b[0] - a[0], dz = b[1] - a[1];
    if (dx * (z - a[1]) - dz * (x - a[0]) < 0) inside = false;
    const l2 = dx * dx + dz * dz, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
    best = Math.min(best, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return inside ? 0 : best;
}

// Split the positions of one fight into clusters that lie within `gap` metres of each other on
// about the same level, and outline each. -> [{y, hull}]
export function arenasOf(points, gap = 8) {
  const left = new Set(points.keys()), out = [];
  for (const s of left) {
    left.delete(s); const grp = [points[s]];
    for (let i = 0; i < grp.length; i++) for (const j of left) {
      const p = points[j], q = grp[i];
      if (Math.abs(p[1] - q[1]) < 2.5 && Math.hypot(p[0] - q[0], p[2] - q[2]) < gap) { left.delete(j); grp.push(p); }
    }
    const ys = grp.map(p => p[1]).sort((a, b) => a - b);
    out.push({ y: ys[ys.length >> 1], hull: hull(grp.map(p => [p[0], p[2]])), n: grp.length });
  }
  return out;
}

export function hullBox(H) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, z] of H) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); }
  return b;
}

// Join outlines that mostly cover the same floor.
export function mergeArenas(list) {
  const out = [], size = b => Math.max(1, (b[2] - b[0]) * (b[3] - b[1]));
  for (const a of list) {
    let cur = { y: a.y, hull: a.hull };
    for (let i = 0; i < out.length; i++) {
      const o = out[i]; if (Math.abs(o.y - cur.y) > 1.2) continue;
      const b = hullBox(cur.hull), c = hullBox(o.hull);
      const w = Math.min(b[2], c[2]) - Math.max(b[0], c[0]), d = Math.min(b[3], c[3]) - Math.max(b[1], c[1]);
      if (w > 0 && d > 0 && w * d > 0.5 * Math.min(size(b), size(c))) { cur = { y: o.y, hull: hull([...o.hull, ...cur.hull]) }; out.splice(i, 1); i = -1; }
    }
    out.push(cur);
  }
  return out;
}

export function hullArea(H) {
  let a = 0;
  for (let i = 0; i < H.length; i++) { const p = H[i], q = H[(i + 1) % H.length]; a += p[0] * q[1] - q[0] * p[1]; }
  return Math.abs(a) / 2;
}
