// Helpers for writing the collision layout of a place. North is -Z, east is +X.
import { FACE } from './math.js';
export { FACE };

// A block standing on the floor.
export const block = (x, z, sx, sy, sz, o = {}) => { const { y = 0, ...rest } = o; return { box: [x, y + sy / 2, z, sx, sy, sz], ...rest }; };
export const post = (x, z, r, h, o = {}) => { const { y = 0, ...rest } = o; return { post: [x, y, z, r, h], ...rest }; };
// A straight wall from (x0,z0) to (x1,z1).
export function wall(x0, z0, x1, z1, h = 3, o = {}) {
  const { t = 0.2, y = 0, ...rest } = o, len = Math.hypot(x1 - x0, z1 - z0);
  return { box: [(x0 + x1) / 2, y + h / 2, (z0 + z1) / 2, t, h, len], turn: Math.atan2(x1 - x0, z1 - z0), tag: 'wall', ...rest };
}
// Four walls around the floor x0..x1, z0..z1. doors: [{ side: 'n'|'s'|'e'|'w', at, w = 1.2, h = 2.2 }]
export function room(x0, z0, x1, z1, h = 3, o = {}) {
  const t = o.t ?? 0.2, y = o.y ?? 0, out = [], extra = { tag: 'wall', ...(o.look ? { look: o.look } : {}) };
  const side = (s, a0, a1, fixed, alongX) => {
    const put = (a, b, ya, yb) => {
      if (b - a < 0.01 || yb - ya < 0.01) return;
      const m = (a + b) / 2, c = (ya + yb) / 2;
      out.push({ box: alongX ? [m, c, fixed, b - a, yb - ya, t] : [fixed, c, m, t, yb - ya, b - a], ...extra });
    };
    let a = a0 - t;
    for (const d of (o.doors || []).filter(d => d.side === s).sort((p, q) => p.at - q.at)) {
      const w = (d.w ?? 1.2) / 2; put(a, d.at - w, y, y + h); put(d.at - w, d.at + w, y + (d.h ?? 2.2), y + h); a = d.at + w;
    }
    put(a, a1 + t, y, y + h);
  };
  const skip = o.skip || '';
  if (!skip.includes('n')) side('n', x0, x1, z0 - t / 2, true);
  if (!skip.includes('s')) side('s', x0, x1, z1 + t / 2, true);
  if (!skip.includes('w')) side('w', z0, z1, x0 - t / 2, false);
  if (!skip.includes('e')) side('e', z0, z1, x1 + t / 2, false);
  return out;
}
// Invisible fence around an outdoor area.
export const fence = (x0, z0, x1, z1) => room(x0, z0, x1, z1, 4).map(s => ({ ...s, ghost: true, tag: 'fence' }));
// A mark on the floor: position and heading.
export const mark = (x, z, face = 0, y = 0) => [x, y, z, typeof face === 'string' ? FACE[face] : face];
