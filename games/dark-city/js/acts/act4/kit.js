// Helpers used while describing a set (no rendering here).
import { solid } from '../../core/world.js';
export { N, S, E, W } from '../../sets/common.js';

// Clears everything the base set drew, keeping collision, marks, things and shots.
export function clear(k, keep = () => false) { k.strip(o => !keep(o)); }
// Empties a thing so that it can be redrawn.
export function redraw(k, name, fn, props) {
  const th = k.things[name]; if (!th) return null;
  th.ops.length = 0; if (props) Object.assign(th, props);
  return k.within(name, fn);
}
// Keeps collision but drops what the base drew for boxes.
export const unbox = (k, pred = () => true) => k.strip(o => (o.t === 'box' || o.t === 'cyl' || o.t === 'ball') && pred(o));
export const drop = (k, ...types) => k.strip(o => types.includes(o.t));
export function unsolid(k, pred) { k.world.solids = k.world.solids.filter(s => !pred(s)); k.world.nav = null; }
export const collide = (k, x, y, z, w, h, d, o = {}) => k.world.add(solid(x, y, z, w, h, d, o));

// Light thrown through a window at (x, y, z) facing `yaw` into the room.
export function through(k, x, y, z, yaw, w, h, o = {}) {
  const nx = Math.sin(yaw), nz = Math.cos(yaw), back = o.back ?? 5, rise = o.rise ?? 0.55, skew = o.skew ?? 0.25;
  const sx = Math.cos(yaw), sz = -Math.sin(yaw);
  const pos = [x - nx * back + sx * back * skew, y + back * rise, z - nz * back + sz * back * skew];
  const L = { type: 'spot', through: [x, y, z], target: [x + (x - pos[0]), y + (y - pos[1]), z + (z - pos[2])], size: [w, h], gobo: o.gobo || 'window', intensity: o.i ?? 220, range: o.range ?? back + 12, color: o.color ?? 0xa8c0c8, shadow: o.shadow ?? true, priority: o.priority ?? 1 };
  for (const f of ['slats', 'vol', 'haze', 'cast', 'flicker']) if (o[f] !== undefined) L[f] = o[f];
  return k.light(pos[0], pos[1], pos[2], L);
}
export const spot = (k, pos, target, i, o = {}) => k.light(pos[0], pos[1], pos[2], { type: 'spot', target, intensity: i, range: 14, angle: 0.6, penumbra: 0.6, ...o });
export const lampAt = (k, x, y, z, i = 8, o = {}) => k.light(x, y, z, { intensity: i, range: 8, ...o });

// A thing that only carries a value for the view to follow.
export const dial = (k, name, v = 0, o = {}) => k.thing(name, { at: [0, -50, 0], v, ...o });

// Scatters decals on a wall. (x, z) centre of the span on the wall face, yaw facing out.
export function grime(k, x, z, yaw, len, n = 4, kinds = ['stain', 'leak', 'crack', 'grime'], o = {}) {
  const r = k.rand, nx = Math.sin(yaw), nz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
  for (let i = 0; i < n; i++) {
    const t = (r() - 0.5) * len, kind = r.pick(kinds), y = kind === 'leak' ? (o.top || 2.6) - 0.6 : r.range(o.y0 ?? 0.6, o.y1 ?? 2.4);
    k.decal(kind, x + sx * t + nx * 0.01, y, z + sz * t + nz * 0.01, r.range(0.7, 1.6) * (o.s || 1), { n: [nx, 0, nz] });
  }
}
export function floorWear(k, x0, z0, x1, z1, n = 6, kinds = ['stain', 'grime', 'scuff', 'crack'], y = 0.005, s = 1) {
  const r = k.rand;
  for (let i = 0; i < n; i++) k.decal(r.pick(kinds), r.range(x0, x1), y, r.range(z0, z1), r.range(0.6, 1.8) * s, { rot: r() * 6 });
}
// Props that never block the way.
export const deco = (k, id, x, z, yaw = 0, o = {}) => k.prop(id, x, z, yaw, { solid: false, ...o });

// Collision for a room whose inner faces lie on the given lines; gaps as for k.room.
export function hull(k, x0, z0, x1, z1, h, o = {}) {
  const t = 0.1, n = k.ops.length, g = {};
  for (const s of ['n', 's', 'e', 'w']) if (o[s] !== undefined) g[s] = o[s];
  k.room(x0 - t, z0 - t, x1 + t, z1 + t, { h, wall: 'concrete', floor: o.floor === null ? null : 'concrete', ceil: o.ceil === null ? null : 'concrete', ...g });
  k.ops.length = n;
}
// A picture in a frame drawn by the modeller. (x, z) on the wall face.
export const pic = (k, kind, x, y, z, yaw, w, h, o = {}) => k.picture(kind, x + Math.sin(yaw) * (o.out ?? 0.03), y, z + Math.cos(yaw) * (o.out ?? 0.03), w, h, yaw, o);
// A thing drawn by a modeller.
export const thingOf = (k, model) => (name, props, fn, o) => k.thing(name, props, t => model(t, fn, { seed: name.length * 17 + name.charCodeAt(name.length - 1), ...o }));
