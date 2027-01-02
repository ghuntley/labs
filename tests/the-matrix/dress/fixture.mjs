// Synthetic rooms for the placement tests.
import { Soup, F } from '../../../games/the-matrix/dress/soup.js';
import { World } from '../../../games/the-matrix/core/world.js';
import { resolve } from '../../../games/the-matrix/dress/config.js';
import { plan, seedsFor, regionFor } from '../../../games/the-matrix/dress/plan.js';
import { levelFor } from '../../../games/the-matrix/dress/tuning.js';
import { decodeTrace } from '../../../games/the-matrix/dress/trace.js';

export const surf = (s, kind, o = {}) => s.surface({ kind, name: kind, flags: F.SOLID | F.DECAL, albedo: [0.3, 0.3, 0.3], relief: 0, rough: 0.8, metal: 0, ...o });

// Two rooms joined by a doorway, with a table, a pillar and a flight of steps.
export function rooms(o = {}) {
  const s = new Soup(), fl = surf(s, o.floor || 'concrete', o.floorO), wl = surf(s, o.wall || 'concrete', o.wallO), wd = surf(s, 'wood');
  const H = 3.2;
  s.quad([-8, 0, 6], [8, 0, 6], [8, 0, -6], [-8, 0, -6], fl);
  if (o.ceiling !== false) s.quad([-8, H, -6], [8, H, -6], [8, H, 6], [-8, H, 6], wl);
  s.box(-8.2, 0, -6.2, 8.2, H, -6, wl); s.box(-8.2, 0, 6, 8.2, H, 6.2, wl);
  s.box(-8.2, 0, -6, -8, H, 6, wl); s.box(8, 0, -6, 8.2, H, 6, wl);
  // partition with a 1.2 m doorway
  s.box(1.9, 0, -6, 2.1, H, -0.6, wl); s.box(1.9, 0, 0.6, 2.1, H, 6, wl); s.box(1.9, 2.2, -0.6, 2.1, H, 0.6, wl);
  // table
  s.box(-4, 0.72, -1, -2.4, 0.76, 0, wd);
  for (const [x, z] of [[-3.95, -0.95], [-2.5, -0.95], [-3.95, -0.1], [-2.5, -0.1]]) s.box(x, 0, z, x + 0.05, 0.72, z + 0.05, wd);
  s.box(-4, 0, -1, -2.4, 0.72, 0, wd);
  if (o.stairs) for (let i = 0; i < 6; i++) s.box(5 + i * 0.3, 0, 3.5, 7.9, 0.18 * (i + 1), 5.9, fl);
  const def = { id: 'test-room', view: () => {}, bounds: [-9, -1, -7, 9, 5, 7], floor: 0, anchors: { start: [-6, 0, 3, 0], mid: [-1, 0, 2, 0], other: [5, 0, -2, 0] }, colliders: o.colliders || [], env: { interior: true, dress: o.dress ?? { theme: 'industrial', density: 1.5 } } };
  return { soup: s, def };
}

export function run({ soup, def }, o = {}) {
  const cfg = resolve(def, o.variant || '', o.calls || []);
  if (!cfg) return null;
  const level = levelFor({ detail: o.detail ?? 3, shadows: 2048 });
  const trace = { ...decodeTrace(null), ...(o.trace || {}) };
  const seeds = seedsFor(def, trace, cfg), box = regionFor(def, seeds, cfg, level, cfg.place);
  if (!soup.grid) soup.build([box[0], box[2], box[3], box[5]]);
  const warnings = [];
  const out = plan({ soup, box, def, cfg, level, trace, seeds, world: new World(def), props: o.props || [], warn: w => warnings.push(w) });
  return { ...out, cfg, warnings, props: out.P.props, decals: out.P.decals.filter(d => !d.owner) };
}
