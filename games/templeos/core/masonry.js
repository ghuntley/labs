// Works out which edges of each block of scenery stand free, run on into a
// neighbour, or meet another surface in an inside corner. Pure data, no WebGL.

export const FLUSH = 0, FREE = 1, INNER = 2;
// in-plane axes (u, v) for faces across x, y and z
export const AXES = [[2, 1], [0, 2], [0, 1]];
const EPS = .012;

const aabb = b => ({ b, lo: [b.x - b.w / 2, b.y - b.h / 2, b.z - b.d / 2], hi: [b.x + b.w / 2, b.y + b.h / 2, b.z + b.d / 2] });
const inside = (B, p) => p[0] > B.lo[0] && p[0] < B.hi[0] && p[1] > B.lo[1] && p[1] < B.hi[1] && p[2] > B.lo[2] && p[2] < B.hi[2];
const turned = b => !!(b.rx || b.ry || b.rz);
const uniq = (a, lo, hi) => {
  a = a.filter(v => v > lo + .02 && v < hi - .02).sort((p, q) => p - q); const o = [lo];
  for (const v of a) if (v - o[o.length - 1] > .02) o.push(v);
  o.push(hi); return o;
};

/**
 * Split every block into exposed rectangular patches.
 * Each patch: { b, ax, sg, c (centre of block), half, u0,u1,v0,v1 (block space),
 *   edge: [4] for -u,+u,-v,+v as { k, at } where `at` is the bounding coordinate in block space }.
 * solid(b) says whether a block hides what it touches; ground(x,z) is the floor height or null.
 */
export function layout(blocks, { ground = null, solid = b => b.opacity === undefined } = {}) {
  const boxes = blocks.filter(b => !turned(b) && solid(b)).map(aabb), out = [];
  for (const b of blocks) {
    const half = [b.w / 2, b.h / 2, b.d / 2], c = [b.x, b.y, b.z];
    if (turned(b) || !solid(b)) {
      for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
        const [ua, va] = AXES[ax], down = !!ground && b.y - half[1] <= ground(b.x, b.z) + .05, low = ax !== 1 && down;
        if (ax === 1 && sg < 0 && down) continue;
        out.push({ b, ax, sg, c, half, u0: -half[ua], u1: half[ua], v0: -half[va], v1: half[va], edge: [{ k: FREE, at: -half[ua] }, { k: FREE, at: half[ua] }, { k: low ? INNER : FREE, at: -half[va] }, { k: FREE, at: half[va] }] });
      }
      continue;
    }
    const B = aabb(b), R = .05;
    const near = boxes.filter(o => o.b !== b && [0, 1, 2].every(i => o.lo[i] < B.hi[i] + R && o.hi[i] > B.lo[i] - R));
    // blocks hover a little over uneven ground; close that gap
    const g0 = ground ? ground(b.x, b.z) : -Infinity, lift = B.lo[1] > g0 && B.lo[1] - g0 < .12 ? B.lo[1] - g0 + .001 : 0;
    const filled = p => { for (const o of near) if (inside(o, p)) return true; return !!ground && p[1] < ground(p[0], p[2]) + lift - .005; };
    for (let ax = 0; ax < 3; ax++) for (const sg of [1, -1]) {
      const [ua, va] = AXES[ax], f = sg > 0 ? B.hi[ax] : B.lo[ax];
      const touch = near.filter(o => o.lo[ax] < f + R && o.hi[ax] > f - R);
      const cu = uniq(touch.flatMap(o => [o.lo[ua], o.hi[ua]]), B.lo[ua], B.hi[ua]);
      let cv = touch.flatMap(o => [o.lo[va], o.hi[va]]);
      // a wall sunk into the ground ends where the ground begins
      if (ground && ax !== 1) { const g = ground(b.x, b.z); if (g > B.lo[1] + .02 && g < B.hi[1] - .02 && Math.abs(ground(B.lo[0], B.lo[2]) - g) < .3) cv = cv.concat(g); }
      cv = uniq(cv, B.lo[va], B.hi[va]);
      const nu = cu.length - 1, nv = cv.length - 1, P = [0, 0, 0];
      const at = (u, v, n) => { P[ua] = u; P[va] = v; P[ax] = f + sg * n; return filled(P); };
      const open = new Uint8Array(nu * nv);
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) open[j * nu + i] = at((cu[i] + cu[i + 1]) / 2, (cv[j] + cv[j + 1]) / 2, EPS) ? 0 : 1;
      const kind = (u, v, du, dv) => {
        const pu = u + du * EPS, pv = v + dv * EPS;
        if (at(pu, pv, EPS)) return INNER;
        return at(pu, pv, -EPS) ? FLUSH : FREE;
      };
      // walk out from each cell to the edge that bounds it
      const cells = [];
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        if (!open[j * nu + i]) continue;
        const mu = (cu[i] + cu[i + 1]) / 2, mv = (cv[j] + cv[j + 1]) / 2;
        let i0 = i, i1 = i, j0 = j, j1 = j;
        while (i0 > 0 && open[j * nu + i0 - 1]) i0--; while (i1 < nu - 1 && open[j * nu + i1 + 1]) i1++;
        while (j0 > 0 && open[(j0 - 1) * nu + i]) j0--; while (j1 < nv - 1 && open[(j1 + 1) * nu + i]) j1++;
        const E = (k, w, a) => ({ k, at: w - c[a] });
        cells.push({ i, j, i1: i, j1: j, edge: [
          E(i0 > 0 ? INNER : kind(cu[0], mv, -1, 0), cu[i0], ua), E(i1 < nu - 1 ? INNER : kind(cu[nu], mv, 1, 0), cu[i1 + 1], ua),
          E(j0 > 0 ? INNER : kind(mu, cv[0], 0, -1), cv[j0], va), E(j1 < nv - 1 ? INNER : kind(mu, cv[nv], 0, 1), cv[j1 + 1], va)] });
      }
      // join neighbours that share their bounds
      const same = (p, q) => p.edge.every((e, k) => e.k === q.edge[k].k && e.at === q.edge[k].at);
      const rows = [];
      for (const q of cells) { const p = rows[rows.length - 1]; if (p && p.j === q.j && p.i1 === q.i - 1 && same(p, q)) p.i1 = q.i; else rows.push(q); }
      const done = [];
      for (const q of rows) { const p = done.find(p => p.i === q.i && p.i1 === q.i1 && p.j1 === q.j - 1 && same(p, q)); if (p) p.j1 = q.j; else done.push(q); }
      for (const q of done) out.push({ b, ax, sg, c, half, u0: cu[q.i] - c[ua], u1: cu[q.i1 + 1] - c[ua], v0: cv[q.j] - c[va], v1: cv[q.j1 + 1] - c[va], edge: q.edge });
    }
  }
  return out;
}

/** The highest walkable surface under (x,z) at or below y. */
export function floorFinder(blocks, ground) {
  const tops = blocks.filter(b => !turned(b) && b.opacity === undefined).map(aabb);
  return (x, y, z) => {
    let f = ground ? ground(x, z) : -Infinity;
    for (const B of tops) if (x >= B.lo[0] && x <= B.hi[0] && z >= B.lo[2] && z <= B.hi[2] && B.hi[1] <= y + .15 && B.hi[1] > f) f = B.hi[1];
    return f;
  };
}
