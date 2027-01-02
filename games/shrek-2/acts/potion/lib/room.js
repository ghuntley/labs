// Finds usable spots in fiona-room, which another act owns. Everything derives from its marks and solids.
import { clear, offset, yawTo, flatDist, W, prop } from './kit.js';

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
  // The furnished room has dressing without collision. Keep cameras and feet out of it.
  R.known = !!g.stageDef.marks.dollhouse && Math.abs(l[0] - 4.3) < 0.3 && Math.abs(l[2] + 2.1) < 0.3;
  if (R.known) {
    R.clockAt = [5.92, 1.85, 0.75, W];
    R.mantelTop = (side = 0) => [-1 - side, 1.4, 4.37, Math.PI];
    R.hearth = [-1, 0.4, 4.6];
    R.getUp = [3.6, 0, 0.9, -2.2];
    if (!g.world.potRoom) {
      g.world.potRoom = true;
      const add = (x0, y0, z0, x1, y1, z1, walk = false) => g.world.add({ min: [x0, y0, z0], max: [x1, y1, z1], walk, cam: false, tag: 'dressing' });
      for (const x of [2.85, 5.75]) for (const z of [-2.75, -0.25]) add(x - 0.22, 0, z - 0.22, x + 0.22, 3.4, z + 0.22);
      add(2.8, 3.0, -2.8, 5.8, 3.5, -0.2); add(5.7, 0, -2.75, 5.9, 1.7, -0.25);
      for (const z of [-3.35, 0.35]) add(5.35, 0, z - 0.3, 5.9, 0.7, z + 0.3, true);
      add(5.05, 0, 1.65, 5.6, 0.95, 2.95, true); add(5.2, 0, 4.2, 5.9, 1.4, 4.9, true); add(2.35, 0, 4.15, 2.85, 0.45, 4.65, true);
      add(-2.2, 1.4, 4.5, 0.2, 5, 5); add(-0.6, 3.6, -0.3, 0.6, 4.6, 0.9);
    }
  }
  R.spot = (x, z) => clear(g, [x, 0, z], 0.45, 0);
  R.between = (a, b, t, side = 0) => { const A = R[a] || a, B = R[b] || b, y = yawTo(A, B); return clear(g, offset([A[0] + (B[0] - A[0]) * t, 0, A[2] + (B[2] - A[2]) * t], y, side, 0, 0), 0.4, 0); };
  return R;
}

// Lay an actor in bed. Lying poses put the head behind the origin.
export function inBed(a, m, o = {}) {
  a.mode = 'fixed'; a.place(offset(m, m[3], 0, 0.04, o.f ?? -0.2), m[3]); a.idle('sleep'); a.data.seat = 0;
  if (o.cover) prop(a.g, 'quilt_' + a.id, 'quilt', [...a.pos, m[3]], { size: [1.4, 0.5, 1.7], data: typeof o.cover === 'object' ? o.cover : {} });
  return a;
}
export function outOfBed(a, at) { a.g.thing('quilt_' + a.id)?.remove(); delete a.data.seat; a.mode = 'ground'; a.idle('idle'); a.stopMove(); a.roll = 0; a.place(at); return a; }

// Keep the open door leaves out of camera lines.
export function openLeaves(g, R, on = true) {
  if (!R.known) return;
  if (!g.world.potLeaves) g.world.potLeaves = [1.1, 2.9].map(z => g.world.add({ min: [-6.1, 0, z - 0.1], max: [-5.2, 2.8, z + 0.1], walk: false, cam: false, off: true, tag: 'dressing' }));
  for (const s of g.world.potLeaves) s.off = !on;
}
