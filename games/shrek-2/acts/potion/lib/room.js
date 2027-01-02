// Finds usable spots in fiona-room, which another act owns. Everything derives from its marks and solids.
import { rel, clear, offset, yawTo, flatDist } from './kit.js';

// Top of the furniture just ahead of a mark.
function surfaceAhead(g, m, fallback, reach = 1.6) {
  let best = null;
  for (let f = 0.4; f <= reach + 0.6; f += 0.15) {
    const p = offset(m, m[3], 0, 0, f), gr = g.world.ground(p[0], m[1] + 2.2, p[2], 0);
    if (gr?.solid && gr.y - m[1] > 0.4 && gr.y - m[1] < 2.2) { best = { y: gr.y, f, solid: gr.solid }; break; }
  }
  return best || { y: m[1] + fallback, f: reach * 0.6, solid: null };
}
function wallAhead(g, m, max = 4, fallback = 1.2) {
  const o = [m[0], m[1] + 2, m[2]], d = [Math.sin(m[3]), 0, Math.cos(m[3])], h = g.world.ray(o, d, max, 'walk');
  return h ? h.t : fallback;
}

export function room(g) {
  const M = n => g.mark(n), R = {};
  for (const n of ['start', 'door', 'center', 'balcony', 'balcony_in', 'window', 'bed', 'bed_l', 'bed_r', 'mantel', 'wardrobe', 'vanity', 'chest', 'a', 'b']) R[n] = M(n);
  // Bed: marks lie on the mattress facing its foot.
  const l = R.bed_l, r = R.bed_r;
  R.bedY = l[1]; R.bedMid = [(l[0] + r[0]) / 2, l[1], (l[2] + r[2]) / 2, l[3]];
  R.bedSide = Math.sign((r[0] - l[0]) * -Math.cos(l[3]) + (r[2] - l[2]) * Math.sin(l[3])) || 1; // +1 if bed_r is to the right of bed_l
  R.bedHalf = Math.max(0.6, flatDist(l, r) / 2);
  const ms = surfaceAhead(g, R.mantel, 1.4);
  R.mantelTop = (side = 0, depth = 0.22) => { const p = offset(R.mantel, R.mantel[3], side, 0, ms.f + depth); return [p[0], ms.y, p[2], R.mantel[3] + Math.PI]; };
  R.hearth = offset(R.mantel, R.mantel[3], 0, 0.4, ms.f + 0.3);
  const d = g.thing('diary');
  R.chestTop = d ? [...d.home.pos] : offset(R.chest, R.chest[3], 0, 0.8, 0.6);
  R.chestHasTable = !!surfaceAhead(g, R.chest, 0.8).solid || !!g.world.ground(R.chestTop[0], R.chestTop[1] + 0.1, R.chestTop[2], 0.2)?.solid;
  // A bedside spot on the outer side of bed_r for the clock.
  const out = R.bedSide * (R.bedHalf + 1.3);
  R.bedside = clear(g, offset(R.bedMid, l[3], out, -l[1], -0.6), 0.35, 0);
  R.bedside[3] = yawTo(R.bedside, R.center);
  const head = wallAhead(g, [R.bedMid[0], 0, R.bedMid[2], l[3] + Math.PI], 4, 1.6);
  R.headWall = (side, u) => [...offset([R.bedMid[0], 0, R.bedMid[2]], l[3], side, u, -head + 0.08), l[3]];
  R.getUp = clear(g, offset([R.bedMid[0], 0, R.bedMid[2]], l[3], R.bedSide * (R.bedHalf + 1.5), 0, 0.6), 0.45, 0);
  R.getUp[3] = yawTo(R.getUp, R.center);
  R.spot = (x, z) => clear(g, [x, 0, z], 0.45, 0);
  R.between = (a, b, t, side = 0) => { const A = R[a] || a, B = R[b] || b, y = yawTo(A, B); return clear(g, offset([A[0] + (B[0] - A[0]) * t, 0, A[2] + (B[2] - A[2]) * t], y, side, 0, 0), 0.4, 0); };
  return R;
}

// Lay an actor in bed. Lying poses put the head behind the origin.
export function inBed(a, m) { a.mode = 'fixed'; a.place(offset(m, m[3], 0, 0.05, 0.3), m[3]); a.idle('sleep'); a.data.seat = 0; return a; }
export function outOfBed(a, at) { a.mode = 'ground'; a.idle('idle'); a.stopMove(); a.roll = 0; a.place(at); return a; }
