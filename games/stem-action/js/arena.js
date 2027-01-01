// Arena layouts and geometry shared by the simulation and the renderer.
// x right, z toward the camera. Angles: 0 = +x, increasing toward +z.
import { T } from './tuning.js';

const W = T.arenaHalfW, D = T.arenaHalfD, C = 5;
// Chamfered rectangle.
export const BOUNDS = [[-W + C, -D], [W - C, -D], [W, -D + C], [W, D - C], [W - C, D], [-W + C, D], [-W, D - C], [-W, -D + C]];

const mirrorX = (list, f) => list.flatMap(o => [o, f(o)]);
const wall = (x1, z1, x2, z2, kind = 'wall', r = 0.45) => ({ x1, z1, x2, z2, r, kind });
const flipW = w => ({ ...w, x1: -w.x1, x2: -w.x2 });
const post = (x, z, r = 1.1) => ({ x, z, r });
const flipP = p => ({ ...p, x: -p.x });

// pads: conductive floor. shape 'r' rect (x,z centre, w,h) or 'c' circle (x,z,r).
const rect = (x, z, w, h, mat = 'copper') => ({ s: 'r', x, z, w, h, mat });
const disc = (x, z, r, mat = 'water') => ({ s: 'c', x, z, r, mat });

export const ARENAS = {
  garden: {
    posts: [post(-8, -4.5, 1.3), post(8, -4.5, 1.3), post(-8, 5, 1.3), post(8, 5, 1.3)],
    walls: [], pads: [], links: [], gaps: [], relays: [[-13, 0], [13, 0], [0, -9]],
  },
  works: {
    posts: [post(0, -8.6, 1.0)],
    walls: [],
    // 0 centre plate, 1 left plate, 2 right plate, 3 front-left pool, 4 front-right pool, 5 back strip
    pads: [rect(0, 0, 7, 6), rect(-11, -1, 5, 9), rect(11, -1, 5, 9), disc(-6.5, 7.5, 2.8), disc(6.5, 7.5, 2.8), rect(0, -5.2, 3, 4.4), rect(-11, -7.5, 5, 4, 'copper')],
    links: [[0, 5]],
    // gap between pads a and b, closed by knocking the coupler at (x,z) in.
    gaps: [{ a: 0, b: 1, x: -6, z: -0.5 }, { a: 0, b: 2, x: 6, z: -0.5 }, { a: 1, b: 3, x: -9.6, z: 5.2 }, { a: 2, b: 4, x: 9.6, z: 5.2 }, { a: 1, b: 6, x: -11, z: -5.5, fixed: 1 }],
    relays: [[13, 7.5], [-13.5, 7], [8, -8.5]],
  },
  caldera: {
    posts: [post(0, -1, 1.8), post(-11, 0, 1.1), post(11, 0, 1.1)], bossAt: [6, -5],
    walls: [], pads: [disc(-6, -6.5, 3.4, 'ice'), disc(6.5, 6, 3.4, 'ice'), disc(-7, 6.5, 2.4, 'ice'), disc(7, -6.5, 2.4, 'ice')],
    links: [], gaps: [], relays: [[-13, -6], [13, 6], [0, 9]],
  },
  prism: {
    posts: [],
    walls: [
      // mirror panes angled around the floor, and two opaque screens
      ...mirrorX([wall(-14.5, -3.5, -11, -8.5, 'mirror', 0.3), wall(-14.5, 4, -11.5, 8.6, 'mirror', 0.3)], flipW),
      wall(-3.5, -10.6, 3.5, -10.6, 'mirror', 0.3),
      ...mirrorX([wall(-6.5, -2.2, -6.5, 2.2, 'wall', 0.5)], flipW),
    ],
    pads: [], links: [], gaps: [], relays: [[-10, 0], [10, 0], [0, -7.5]],
    vaults: [[-10, 0.5], [10, 0.5]],
  },
};
// The fixed gap is really a plain link.
for (const a of Object.values(ARENAS)) {
  a.links.push(...a.gaps.filter(g => g.fixed).map(g => [g.a, g.b]));
  a.gaps = a.gaps.filter(g => !g.fixed);
  a.edges = BOUNDS.map((p, i) => { const q = BOUNDS[(i + 1) % BOUNDS.length]; return { x1: p[0], z1: p[1], x2: q[0], z2: q[1] }; });
}

export function closest(x, z, s) {
  const dx = s.x2 - s.x1, dz = s.z2 - s.z1, l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((x - s.x1) * dx + (z - s.z1) * dz) / l)) : 0;
  return [s.x1 + dx * t, s.z1 + dz * t];
}

// Push a circle out of the boundary and obstacles. Returns the summed push normal or null.
export function collide(a, o, r) {
  let nx = 0, nz = 0, hit = false;
  for (const e of a.edges) {
    // inward normal of clockwise polygon
    const ex = e.x2 - e.x1, ez = e.z2 - e.z1, l = Math.hypot(ex, ez);
    const ix = -ez / l, iz = ex / l;
    const d = (o.x - e.x1) * ix + (o.z - e.z1) * iz;
    if (d < r) { o.x += ix * (r - d); o.z += iz * (r - d); nx += ix; nz += iz; hit = true; }
  }
  for (const p of a.posts) {
    const dx = o.x - p.x, dz = o.z - p.z, m = r + p.r, d2 = dx * dx + dz * dz;
    if (d2 < m * m) { const d = Math.sqrt(d2) || 0.01, ux = d2 ? dx / d : 1, uz = d2 ? dz / d : 0; o.x = p.x + ux * m; o.z = p.z + uz * m; nx += ux; nz += uz; hit = true; }
  }
  for (const w of a.walls) {
    const [cx, cz] = closest(o.x, o.z, w), dx = o.x - cx, dz = o.z - cz, m = r + w.r, d2 = dx * dx + dz * dz;
    if (d2 < m * m) { const d = Math.sqrt(d2) || 0.01, ux = d2 ? dx / d : 1, uz = d2 ? dz / d : 0; o.x = cx + ux * m; o.z = cz + uz * m; nx += ux; nz += uz; hit = true; }
  }
  return hit ? [nx, nz] : null;
}

export function inside(x, z, m = 0) {
  const ax = Math.abs(x), az = Math.abs(z);
  return ax <= W - m && az <= D - m && ax + az <= W + D - C - m * 1.414;
}
export function blocked(a, x, z, r) {
  if (!inside(x, z, r)) return true;
  for (const p of a.posts) if (Math.hypot(x - p.x, z - p.z) < r + p.r) return true;
  for (const w of a.walls) { const [cx, cz] = closest(x, z, w); if (Math.hypot(x - cx, z - cz) < r + w.r) return true; }
  return false;
}

export function onPad(p, x, z, m = 0) {
  return p.s === 'c' ? Math.hypot(x - p.x, z - p.z) <= p.r + m : Math.abs(x - p.x) <= p.w / 2 + m && Math.abs(z - p.z) <= p.h / 2 + m;
}
export function padAt(a, x, z, m = 0) {
  for (let i = 0; i < a.pads.length; i++) if (onPad(a.pads[i], x, z, m)) return i;
  return -1;
}
// All pads electrically joined to pad i. `closed` is a bitmask of bridged gaps.
export function network(a, i, closed) {
  if (i < 0) return [];
  const seen = new Set([i]), todo = [i];
  const edges = a.links.concat(a.gaps.filter((g, j) => closed & (1 << j)).map(g => [g.a, g.b]));
  while (todo.length) {
    const n = todo.pop();
    for (const [p, q] of edges) {
      const o = p === n ? q : q === n ? p : -1;
      if (o >= 0 && !seen.has(o)) { seen.add(o); todo.push(o); }
    }
  }
  return [...seen].sort((p, q) => p - q);
}

// ---------------------------------------------------------------- light
function raySeg(ox, oz, dx, dz, s) {
  const ex = s.x2 - s.x1, ez = s.z2 - s.z1, den = dx * ez - dz * ex;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((s.x1 - ox) * ez - (s.z1 - oz) * ex) / den, u = ((s.x1 - ox) * dz - (s.z1 - oz) * dx) / den;
  return t > 1e-4 && u >= 0 && u <= 1 ? t : null;
}
function rayCircle(ox, oz, dx, dz, c) {
  const fx = ox - c.x, fz = oz - c.z, b = fx * dx + fz * dz, q = fx * fx + fz * fz - c.r * c.r, h = b * b - q;
  if (h < 0) return null;
  const t = -b - Math.sqrt(h);
  return t > 1e-4 ? t : null;
}
// Trace a beam. Mirrors reflect with equal angles; everything else absorbs.
export function trace(a, x, z, ang, maxLen = T.beamLength, bounces = T.beamBounces) {
  let dx = Math.cos(ang), dz = Math.sin(ang), left = maxLen;
  const pts = [[x, z]];
  for (let b = 0; b <= bounces && left > 0.01; b++) {
    let best = left, hit = null;
    for (const e of a.edges) { const t = raySeg(x, z, dx, dz, e); if (t !== null && t < best) { best = t; hit = e; } }
    for (const w of a.walls) { const t = raySeg(x, z, dx, dz, w); if (t !== null && t < best) { best = t; hit = w; } }
    for (const p of a.posts) { const t = rayCircle(x, z, dx, dz, p); if (t !== null && t < best) { best = t; hit = p; } }
    x += dx * best; z += dz * best; left -= best;
    pts.push([x, z]);
    if (!hit || hit.kind !== 'mirror') break;
    const ex = hit.x2 - hit.x1, ez = hit.z2 - hit.z1, l = Math.hypot(ex, ez), nx = -ez / l, nz = ex / l, d = dx * nx + dz * nz;
    dx -= 2 * d * nx; dz -= 2 * d * nz;
  }
  return pts;
}
export function pathDist(pts, x, z, from = 0) {
  let best = Infinity;
  for (let i = Math.max(1, from + 1); i < pts.length; i++) {
    const [cx, cz] = closest(x, z, { x1: pts[i - 1][0], z1: pts[i - 1][1], x2: pts[i][0], z2: pts[i][1] });
    best = Math.min(best, Math.hypot(x - cx, z - cz));
  }
  return best;
}
