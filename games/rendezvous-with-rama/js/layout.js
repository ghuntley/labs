// Procedural placement of scattered things, kept clear of where people walk and work.
import { rng } from './util.js';

// Chooses spots in loose groups. `size(kind)` gives the radius of one thing; `ok(x, z, r)` says whether a spot is free.
export function spread({ seed = 1, kinds, groups, around, per = [2, 5], spread: gap = 1.5, scale = [0.85, 1.15], ground = () => 0, ok = () => true, density = 1, sink = 0, size }) {
  const R = rng(seed), placed = [], n = Math.round(groups * density);
  for (let g = 0, tries = 0; g < n && tries < n * 12; tries++) {
    const [cx, cz] = around(R, g); if (!ok(cx, cz, gap * 0.5)) continue;
    g++;
    const k = R.int(per[0], per[1]), lead = R.pick(kinds);
    for (let i = 0; i < k; i++) {
      const kind = i === 0 || R() < 0.4 ? lead : R.pick(kinds), s = R.range(scale[0], scale[1]), r0 = size(kind); if (!r0) continue;
      const r = r0 * s;
      for (let t = 0; t < 6; t++) {
        const a = R() * 6.283, d = i ? gap * (0.4 + R() * 0.8) + r : 0, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        if (!ok(x, z, r) || placed.some(p => Math.hypot(p.x - x, p.z - z) < p.r + r)) continue;
        placed.push({ k: kind, x, y: ground(x, z) - sink * s, z, ry: R() * 6.283, s, r }); break;
      }
    }
  }
  return placed;
}

// Spots between r0 and r1 of any of the given points.
export const beside = (pts, r0, r1) => R => { const [x, z] = R.pick(pts), a = R() * Math.PI * 2, d = R.range(r0, r1); return [x + Math.cos(a) * d, z + Math.sin(a) * d]; };

const segD = (x, z, [ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };

// Keeps things off the places people walk, stand and work. paths: [ax, az, bx, bz, half width]; extra: [x, z, r].
export function clearance(L, { pad = 2.5, paths = [], extra = [] } = {}) {
  const pts = [[L.spawn[0], L.spawn[2], pad * 1.5], ...L.spots.map(s => [s[0], s[1], pad]), ...Object.values(L.anchors).map(a => [a.x, a.z, Math.max(pad, Math.min(a.reach || 0, 6))]), ...extra];
  return (x, z, r) => {
    for (const [px, pz, pr] of pts) if (Math.hypot(x - px, z - pz) < pr + r) return false;
    for (const s of paths) if (segD(x, z, s) < (s[4] ?? pad) + r) return false;
    for (const c of L.cols) {
      const dx = x - c.x, dz = z - c.z;
      if (c.r) { if (Math.hypot(dx, dz) < c.r + r) return false; continue; }
      const cs = Math.cos(c.ry || 0), sn = Math.sin(c.ry || 0);
      if (Math.abs(dx * cs - dz * sn) < c.hw + r && Math.abs(dx * sn + dz * cs) < c.hd + r) return false;
    }
    for (const p of L.props) if (!p.r && !p.b && !p.inst && Math.hypot(x - p.x, z - p.z) < 1 + r) return false;
    return true;
  };
}

// Every straight way between the start and the places to visit.
export function ways(L, w) {
  const P = [[L.spawn[0], L.spawn[2]], ...Object.values(L.anchors).map(a => [a.x, a.z])], out = [];
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) out.push([...P[i], ...P[j], w]);
  return out;
}

// Street-level Raman machinery, too large to walk through: [reach, half width, half depth] in metres.
export const WORKS = { node: [2.7, 2.2, 2.4], duct: [5.3, 5, 1], vent: [2.1, 1.9, 1.4] };
export function works(L, o) {
  const list = spread({ kinds: Object.keys(WORKS), per: [1, 3], size: k => WORKS[k][0], ground: L.ground, sink: 0.2, ...o });
  for (const p of list) { const [, hw, hd] = WORKS[p.k]; L.cols.push({ x: p.x, z: p.z, hw: hw * p.s, hd: hd * p.s, ry: p.ry }); }
  L.works = list;
  return list;
}
