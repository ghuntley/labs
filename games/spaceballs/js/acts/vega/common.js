// Shared blocking for the second act.
import { v3, turn, damp } from '../../core/util.js';
import { park } from '../../core/blocking.js';

export const FOUR = ['starr', 'barf', 'vespa', 'dot'];
// The four travellers around a point.
export function party(g, at, o = {}) {
  const offs = [[0, 0], [1.4, -0.8], [-1.3, -1.2], [-2.4, -2.4]], out = {};
  FOUR.forEach((k, i) => { if (o.skip?.includes(k)) return; out[k] = g.spawn(k, o[k] || k, g.free(g.by(at, offs[i][0], offs[i][1])), { pose: o.pose }); });
  return out;
}
export function tag(g, list, leader = g.player) { list.forEach((a, i) => a && a !== leader && a.follow(leader, 2 + i * 0.7, [-1.2, 1.2, 0, 2][i % 4])); }
export function halt(list) { for (const a of list) if (a) a.follow(null).stop(); }
// Gather the party on the temple marks.
export function gather(g, P, now) { const m = ['hero', 'p2', 'p3', 'p4']; return g.all(FOUR.map((k, i) => { const a = P[k]; if (!a) return; a.follow(null); if (now) { a.place(m[i]); return; } return a.go(m[i], { speed: 3 }); })); }

export const statue = (g, o = {}) => g.prop('idol', { model: 'statue', at: 'statue', solid: 'round', ...o });
export function dinks(g, at, n = 6, o = {}) {
  return Array.from({ length: n }, (_, i) => g.spawn(i ? 'dink' + i : 'dink', i ? 'dink' : 'dink:chief', g.free(g.by(at, ((i % 3) - 1) * 1.1, -Math.floor(i / 3) * 1.3 - (i % 2) * 0.4)), { extra: i > 0, solid: false, ...o }));
}
// Eagle 5 parked on the sand.
export function parked(g, mark = 'landing', o = {}) {
  return park(g, 'eagle', 'eagle5', mark, o);
}
// Seat riders in Helmet's desert cruiser.
export function cruiser(g, at) {
  const c = g.prop('cruiser', { model: 'cruiser', at }), M = c.def.marks;
  const ride = (id, cast, k, pose, o = {}) => { const a = g.spawn(id, cast, at, { pose, solid: false, ...o }); a.ride(c, M[k][0], M[k][1] - 0.45, M[k][2]); return a; };
  return { c, driver: ride('driver', 'trooper:desert', 'driver', 'drive'), sandurz: ride('sandurz', 'sandurz:desert', 'seat', 'sit'), helmet: ride('helmet', 'helmet:desert', 'back', 'sit', { st: { visor: 0 } }) };
}
// A point on the ground some way from a to b.
export function along(g, a, b, u) { const p = g.spot(a), q = g.spot(b), x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u; return [x, g.world.ground(x, z), z, Math.atan2(q.x - p.x, q.z - p.z)]; }
// A tracking shot ahead of a walker, low and close as the film shoots its desert walks.
// o: { ahead, side, up, look, shift, fore (aim this far to the walker's right and ahead), fov, yaw }
export function lead(g, a, o = {}) {
  let yaw = o.yaw ?? a.yaw, y = a.y; const tall = g.aspect < 1 ? 1.5 : 1;
  const at = (r, u, f) => { const s = Math.sin(yaw), c = Math.cos(yaw); return v3(a.x + s * f - c * r, y + u, a.z + c * f + s * r); };
  g.cam.drive((c, dt) => {
    if (dt) { yaw = turn(yaw, a.yaw, 2.5, dt); y = damp(y, a.y, 6, dt); }
    c.at = at(o.shift || 0, o.look ?? 1.2, o.fore || 0);
    const p = at((o.side ?? 1.2) * tall, o.up ?? 1.1, (o.ahead ?? 4) * tall); p.y = Math.max(p.y, g.world.ground(p.x, p.z) + 0.4);
    c.pos = g.cam.pull(c.at, p); c.fov = o.fov || 38;
  }, o.blend ?? 0, { subject: a, dof: 0.3 });
}
// Coverage for the riders of the cruiser: the three together over the bonnet, each from their own side, Helmet over the heads in front.
export function riders(g, { c, helmet, sandurz }) {
  let n = 0;
  const wide = () => g.rel(c, [2.3, 2.3, 3.6], [0, 1.75, 0.1], { fov: 36, subject: helmet });
  const cover = (a, L, pre) => {
    if (!a || a.attach?.on !== c) return false;
    if (!pre && !L.beat && n++ % 3 === 0 && g.durOf(L) < 4) { wide(); return true; }
    const e = a.eye, d = pre || L.beat ? 1.9 : 2.4, p = a === helmet ? a.rel(2.2, 0, 1.6) : a.rel((a === sandurz ? 1 : -1) * 1.5, 0, d * 0.8);
    g.cam.shot({ pos: [p.x, e.y + (a === helmet ? 0.1 : 0.2), p.z], at: [e.x, e.y - 0.12, e.z], fov: a === helmet ? 27 : 24, dof: 0.6 }); Object.assign(g.cam.s, { auto: true, on: a, kind: 'mcu', fit: { a, ea: e, k: 1 } }); return true;
  };
  return { wide, cover };
}
