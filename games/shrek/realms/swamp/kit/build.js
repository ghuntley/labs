// Helpers for writing set definitions. Pure data, loaded eagerly.
import { block, post, mark, walls, fence, pen, NORTH, SOUTH, EAST, WEST } from '../../../engine/kit.js';
import { random, clamp, mix, fbm } from '../../../engine/math.js';
export { block, post, mark, walls, fence, pen, NORTH, SOUTH, EAST, WEST, random, clamp, mix, fbm };

export const PI = Math.PI;
// Yaw that faces from (x, z) toward (tx, tz).
export const toward = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
// Ground mark facing a point.
export const at = (x, z, tx, tz) => (tx === undefined ? mark(x, z) : mark(x, z, toward(x, z, tx, tz)));
// Fixed-height mark.
export const at3 = (x, y, z, yaw = 0) => [x, y, z, yaw];

// A set definition. `look` is data for the shared view in kit/view.js.
export function set(id, d) {
  const assets = [...new Set([...(d.assets || []), ...glbs(d.look), ...Object.values(d.variants || {}).flatMap(v => glbs(v.look))])];
  return { id, ...d, assets, view: d.view || (() => import('./view.js')) };
}
function glbs(look) { return !look ? [] : [...(look.glb || []), ...(look.place || []).map(p => p.glb), ...(look.inst || []).map(p => p.glb)].filter(Boolean).map(g => (typeof g === 'string' ? g : g.path)); }

// Default sizes of the shared props, so colliders and models agree.
export const SIZE = {
  barrel: [0.8, 1.1, 0.8], barrel_big: [3, 3.4, 3], crate: [1, 1, 1], table: [2.2, 0.95, 1.1], chair: [0.6, 1.1, 0.6], stool: [0.45, 0.5, 0.45],
  bench: [2, 0.5, 0.5], throne: [1.3, 2.2, 1], bed: [1.8, 0.7, 2.4], cart: [1.8, 1.4, 2.8], cage: [1.6, 1.8, 1.6], cage_wagon: [2.4, 3, 4],
  tent: [3.4, 2.8, 3.4], campfire: [1.4, 0.6, 1.4], torch_post: [0.3, 2.2, 0.3], lantern: [0.3, 0.45, 0.3], candle: [0.1, 0.25, 0.1],
  sign: [1.2, 1.8, 0.15], fence: [3, 1.2, 0.15], haybale: [1.3, 0.8, 0.8], sack: [0.6, 0.8, 0.5], bucket: [0.4, 0.4, 0.4], cauldron: [1.1, 1, 1.1],
  chest: [1.1, 0.8, 0.7], banner: [1.2, 3, 0.1], well: [2.2, 3, 2.2], ladder: [0.7, 3, 0.2], rock_big: [3, 2.6, 3], log_bench: [2.4, 0.55, 0.6],
  mug: [0.14, 0.18, 0.14], plate: [0.3, 0.04, 0.3], bottle: [0.1, 0.3, 0.1], chandelier: [3, 1.5, 3], chain_pile: [1.2, 0.4, 1.2], bones: [1.2, 0.4, 1], armor_empty: [0.8, 1.9, 0.6],
};
const SOFT = new Set(['campfire', 'lantern', 'candle', 'mug', 'plate', 'bottle', 'chandelier', 'chain_pile', 'bones', 'banner', 'ladder', 'sign', 'torch_post', 'bucket']);
// A shared prop in a set: thing('barrel', x, z, yaw, o). Pass y in o for a fixed height.
export function thing(model, x, z, yaw = 0, o = {}) {
  const { y, k, ...rest } = o, size = rest.size || (SIZE[model] || [1, 1, 1]).map(v => v * (k || 1));
  return { model, pos: y === undefined ? [x, z] : [x, y, z], yaw, solid: !SOFT.has(model) && size[1] > 0.45, surface: /rock/.test(model) ? 'stone' : /cauldron|cage|armor|chain/.test(model) ? 'metal' : 'wood', ...rest, size };
}
// Many props from a list of [model, x, z, yaw, o].
export function things(prefix, list) { const out = {}; list.forEach(([m, x, z, yaw, o], i) => { out[o?.id || `${prefix}${i}`] = thing(m, x, z, yaw || 0, o); }); return out; }

// Colliders
export const wall = (x0, z0, x1, z1, h = 4, o = {}) => { const l = Math.hypot(x1 - x0, z1 - z0); return { box: [(x0 + x1) / 2, (o.y || 0) + h / 2, (z0 + z1) / 2, o.t || 0.5, h, l], yaw: Math.atan2(x1 - x0, z1 - z0), surface: 'stone', ...o }; };
export const ghost = (x0, z0, x1, z1, o = {}) => wall(x0, z0, x1, z1, 40, { y: -15, t: 1, ghost: true, ...o });
export const ghostPath = (pts, o) => pts.slice(1).map((p, i) => ghost(pts[i][0], pts[i][1], p[0], p[1], o));
// Invisible corridor either side of a path.
export function corridor(pts, half) {
  const side = k => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * half * k, p[1] + dx / l * half * k]; });
  const L = side(1), R = side(-1);
  return [...ghostPath(L), ...ghostPath(R), ghost(...L[0], ...R[0]), ghost(...L.at(-1), ...R.at(-1))];
}
export const slab = (x, y, z, sx, sz, o = {}) => ({ box: [x, y - (o.t || 1) / 2, z, sx, o.t || 1, sz], surface: 'stone', ...o });
// Ramp rising from (x0, y0, z0) to (x1, y1, z1).
export function ramp(x0, y0, z0, x1, y1, z1, w = 3, o = {}) {
  if (y1 < y0) [x0, y0, z0, x1, y1, z1] = [x1, y1, z1, x0, y0, z0];
  return { ramp: [(x0 + x1) / 2, y0, (z0 + z1) / 2, w, y1 - y0, Math.hypot(x1 - x0, z1 - z0)], yaw: Math.atan2(x1 - x0, z1 - z0), surface: 'stone', ...o };
}
// Round room walls with gaps: [{ a, w }] in radians and metres.
export function roundWalls(cx, cz, r, h, gaps = [], o = {}) {
  const n = o.n || 20, out = [];
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * PI * 2;
    if (gaps.some(g => Math.abs(Math.atan2(Math.sin(a - g.a), Math.cos(a - g.a))) * r < (g.w || 2.4) / 2)) continue;
    out.push({ box: [cx + Math.sin(a) * (r + 0.25), (o.y || 0) + h / 2, cz + Math.cos(a) * (r + 0.25), 2 * PI * r / n + 0.3, h, 0.5], yaw: a, surface: o.surface || 'stone' });
  }
  if (o.ceiling !== false) out.push({ box: [cx, (o.y || 0) + h + 0.25, cz, r * 2, 0.5, r * 2], tag: 'ceiling', surface: o.surface || 'stone' });
  return out;
}
// Scatter points deterministically.
export function sprinkle(seed, n, [x0, z0, x1, z1], ok = () => true) {
  const r = random(seed), out = [];
  for (let i = 0; out.length < n && i < n * 20; i++) { const x = r.range(x0, x1), z = r.range(z0, z1); if (ok(x, z)) out.push([+x.toFixed(2), +z.toFixed(2)]); }
  return out;
}
// Marks along a path: marks('p', [[x,z],...]) -> { p0, p1, ... } facing onward.
export function along(prefix, pts) { const o = {}; pts.forEach((p, i) => { const a = pts[Math.min(i, pts.length - 2)], b = pts[Math.min(i + 1, pts.length - 1)]; o[prefix + i] = mark(p[0], p[1], toward(a[0], a[1], b[0], b[1])); }); return o; }
