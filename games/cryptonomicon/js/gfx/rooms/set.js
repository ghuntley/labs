// Placing extra furnishings in a finished layout without blocking the way.
import { SCANS } from './scans.js';
import { scans } from './furniture.js';
import { mark } from './pictures.js';
import { budget } from './budget.js';

const clear = (S, x, z, r) => S.free(x, z, r) && Math.hypot(x - S.spawn.x, z - S.spawn.z) > r + 1.2 && !S.spots.some(p => Math.hypot(p.x - x, p.z - z) < r + 0.8);

// A scanned piece standing on the floor. o.force skips the clearance test; o.solid false leaves it passable.
export function put(S, n, x, z, ry = 0, s = 1, o = {}) {
  if (!scans()) return 0;
  const [w, h, d] = SCANS[n].map(v => v * s);
  if (!o.force && !clear(S, x, z, Math.min(w, d) / 2)) return 0;
  S.b.raw(n, x, o.y || 0, z, ry, s);
  if (o.solid !== false && !o.y && h > 0.3) { S.solid(x, z, w * 0.85, d * 0.85, ry, h < 1.3); S.cols[S.cols.length - 1].tall = h; }
  return h;
}
// A scanned piece resting on something.
export function on(S, n, x, y, z, ry = 0, s = 1) { if (scans()) S.b.raw(n, x, y, z, ry, s); }
// A built piece: fn(b) in its own frame. size [w, h, d].
export function piece(S, x, z, ry, size, fn, o = {}) {
  const [w, h, d] = size;
  if (!o.force && !o.y && !clear(S, x, z, Math.min(w, d) / 2)) return false;
  S.b.at(x, o.y || 0, z, ry, fn);
  if (o.solid !== false && !o.y && h > 0.3) { S.solid(x, z, w * 0.9, d * 0.9, ry, h < 1.3); S.cols[S.cols.length - 1].tall = h; }
  mark(S, o.name || 'piece', x, o.y || 0, z, ry, size);
  return true;
}
export const plant = (S, x, z, s = 1.5, o) => put(S, 'r_plant', x, z, x * 3 + z, s, o);
// How many of n small things this tier affords.
export const some = n => Math.max(1, Math.round(n * budget().dens));
