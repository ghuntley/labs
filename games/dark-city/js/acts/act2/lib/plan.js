// Collision for rooms that are drawn by hand. Runs without a renderer.
import { solid } from '../../../core/world.js';
import { PROPS } from '../../../core/vocab.js';

// A solid that stops bodies and the camera. Walls are given by their inner faces.
export const block = (k, x, y, z, w, h, d, o = {}) => k.world.add(solid(x, y, z, w, h, d, { cam: h > 1.5 && Math.max(w, d) > 0.8, ...o }));
export const span = (k, x0, y0, z0, x1, y1, z1, o) => block(k, (x0 + x1) / 2, Math.min(y0, y1), (z0 + z1) / 2, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), o);

// A wall whose inner face runs along the line, thickened outward. side names which side of a room it closes.
// gaps: [[centre (world x or z), width, height = 2.2, sill = 0]]
export function wall(k, side, at, a, b, h, gaps = [], o = {}) {
  const t = o.t || 0.25, y = o.y || 0, out = side === 'n' || side === 'w' ? -1 : 1, alongX = side === 'n' || side === 's';
  const c = at + out * t / 2;
  const put = (p, q, y0, y1) => { if (q - p < 0.01 || y1 - y0 < 0.01) return; const m = (p + q) / 2; if (alongX) block(k, m, y + y0, c, q - p, y1 - y0, t, { cam: true }); else block(k, c, y + y0, m, t, y1 - y0, q - p, { cam: true }); };
  let p = a - (o.ext ?? t);
  for (const [g, w = 1.1, gh = 2.2, sill = 0] of [...gaps].sort((m, n) => m[0] - n[0])) { put(p, g - w / 2, 0, h); put(g - w / 2, g + w / 2, 0, sill); put(g - w / 2, g + w / 2, sill + gh, h); p = g + w / 2; }
  put(p, b + (o.ext ?? t), 0, h);
}
// Four walls, a ceiling and optionally a floor. R = [x0, z0, x1, z1]. sides: { n: gaps | false, ... }
export function room(k, R, h, sides = {}, o = {}) {
  const [x0, z0, x1, z1] = R, y = o.y || 0;
  for (const [s, at, a, b] of [['n', z0, x0, x1], ['s', z1, x0, x1], ['w', x0, z0, z1], ['e', x1, z0, z1]]) if (sides[s] !== false) wall(k, s, at, a, b, h, sides[s] || [], { y, t: o.t });
  if (o.ceil !== false) block(k, (x0 + x1) / 2, y + h, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, { cam: true, walk: false });
  if (o.floor || y) block(k, (x0 + x1) / 2, y - 0.3, (z0 + z1) / 2, x1 - x0, 0.3, z1 - z0, { cam: true });
  k.ceil = h; k.grow(x0, y, z0, x1, y + h, z1);
}
// A partition between two rooms, centred on the line.
export function partition(k, x0, z0, x1, z1, h, gaps = [], o = {}) {
  const t = o.t || 0.2;
  if (z0 === z1) wall(k, 's', z0 - t / 2, Math.min(x0, x1), Math.max(x0, x1), h, gaps, { ...o, t, ext: 0 });
  else wall(k, 'e', x0 - t / 2, Math.min(z0, z1), Math.max(z0, z1), h, gaps, { ...o, t, ext: 0 });
}
// A shared prop with collision, drawn by the stage.
export const prop = (k, id, x, z, yaw = 0, o = {}) => k.prop(id, x, z, yaw, o);
// Collision alone for a prop that the scene draws itself.
export function hold(k, id, x, z, yaw = 0, o = {}) { const [w, h, d] = PROPS[id] || [0.5, 0.5, 0.5], s = o.s || 1; return block(k, x, o.y || 0, z, w * s * 0.9, h * s, d * s * 0.9, { yaw, cam: h * s > 1.5 }); }

// Converts a world coordinate along a wall into that wall's own frame (see parts.wallFrame).
export function u(R, side, c) { const [x0, z0, x1, z1] = R, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; return side === 'n' ? c - cx : side === 's' ? cx - c : side === 'w' ? cz - c : c - cz; }
// A hole for shell(): centre in world coordinates.
export const hole = (R, side, c, w, y0, y1, t) => (t === undefined ? [u(R, side, c), w, y0, y1] : [u(R, side, c), w, y0, y1, t]);
