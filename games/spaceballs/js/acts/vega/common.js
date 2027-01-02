// Shared blocking for the second act.
import { v3 } from '../../core/util.js';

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
  const m = g.mark(mark), h = g.models.eagle5.size[1];
  return g.prop('eagle', { model: 'eagle5', at: [m.x, m.y + h / 2, m.z], yaw: m.yaw, st: { thrust: 0, gear: 1, ...o.st }, ...o });
}
// Seat riders in Helmet's desert cruiser.
export function cruiser(g, at) {
  const c = g.prop('cruiser', { model: 'cruiser', at }), M = c.def.marks;
  const ride = (id, cast, k, pose, o = {}) => { const a = g.spawn(id, cast, at, { pose, solid: false, ...o }); a.ride(c, M[k][0], M[k][1] - 0.45, M[k][2]); return a; };
  return { c, driver: ride('driver', 'trooper:desert', 'driver', 'drive'), sandurz: ride('sandurz', 'sandurz:desert', 'seat', 'sit'), helmet: ride('helmet', 'helmet:desert', 'back', 'sit', { st: { visor: 0 } }) };
}
// A point on the ground some way from a to b.
export function along(g, a, b, u) { const p = g.spot(a), q = g.spot(b), x = p.x + (q.x - p.x) * u, z = p.z + (q.z - p.z) * u; return [x, g.world.ground(x, z), z, Math.atan2(q.x - p.x, q.z - p.z)]; }
// A tracking shot ahead of a walker.
export function lead(g, a, o = {}) { g.cam.drive(c => { c.at = v3(a.x, a.y + (o.look ?? 1.2), a.z); const p = a.rel(o.side ?? 1.5, o.up ?? 1.8, o.ahead ?? 5); p.y = Math.max(p.y, g.world.ground(p.x, p.z) + 0.5); c.pos = g.cam.pull(c.at, p); c.fov = o.fov || 48; }, o.blend ?? 0.5); }
