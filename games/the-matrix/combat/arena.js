// The Construct arena shared by survival and co-op siege: cover pieces, layouts and bounds.
// Pure simulation data. combat/props.js draws the pieces modelled in tests/the-matrix/combat/build_arena.py.
import { TUNE } from './tuning.js';

// size [x, y, z] in metres; the long side runs along local X.
export const PIECES = {
  counter: { size: [3.2, 1.15, 0.8], mat: 'stone' },
  sofa: { size: [2.8, 1.1, 1.0], mat: 'fabric' },
  cases: { size: [3.0, 1.15, 0.9], mat: 'metal' },
  console: { size: [2.6, 1.25, 0.9], mat: 'metal' },
  column: { size: [1.3, 4.4, 1.3], mat: 'stone' },
  wall: { size: [6.0, 3.4, 0.6], mat: 'tile', run: true },
  shoji: { size: [5.0, 3.2, 0.5], mat: 'wood', run: true },
  booth: { size: [1.2, 2.7, 1.2], mat: 'metal' },
  charge: { size: [0.8, 1.25, 0.8], mat: 'metal' },
  pylon: { size: [0.8, 5.0, 0.8], mat: 'metal' },
};

const Q = Math.PI / 2, TAU = Math.PI * 2;
// [x, z, sx, sy, sz, yaw, piece]
const at = (piece, x, z, yaw = 0) => [+x.toFixed(3), +z.toFixed(3), ...PIECES[piece].size, +yaw.toFixed(4), piece];
// Pieces around a circle, each facing the centre.
const ring = (n, r, pick, off = 0, turn = 0) => Array.from({ length: n }, (_, i) => { const a = off + i / n * TAU; return at(Array.isArray(pick) ? pick[i % pick.length] : pick, Math.sin(a) * r, Math.cos(a) * r, a + Math.PI + turn); });

// Each layout keeps the centre open, leaves lanes of at least 3 m, and mixes low and tall cover.
export const LAYOUTS = [
  // Rotunda: a ring of desks inside three subway walls.
  [...ring(6, 7.5, ['counter', 'sofa', 'cases']), ...ring(3, 13, 'wall', 0.52), ...ring(3, 13.5, 'booth', 0.52 + Math.PI / 3)],
  // Colonnade.
  [...ring(4, 6.5, 'column', Q / 2, -Q / 2), ...ring(4, 10.5, ['counter', 'console']), ...ring(4, 14, 'sofa', Q / 2)],
  // Concourse: two long walls with cover down the middle.
  [at('wall', -6.5, -3, Q), at('wall', -6.5, 3, Q), at('wall', 6.5, -3, -Q), at('wall', 6.5, 3, -Q),
    at('cases', 0, 7), at('counter', 0, -7), at('console', -11.5, 6, 0.8), at('console', 11.5, -6, 0.8), at('sofa', -11.5, -6, -0.8 + Math.PI), at('sofa', 11.5, 6, -0.8), at('booth', 0, 14, Math.PI), at('booth', 0, -14, 0)],
  // Garden court.
  [...ring(4, 11, 'shoji', Q / 2), ...ring(4, 7, ['sofa', 'console']), ...ring(4, 14.5, 'column')],
];
export const LAYOUT_NAMES = ['Rotunda', 'Colonnade', 'Concourse', 'Garden court'];

// Wider and more open, for up to four players.
export const SIEGE_LAYOUT = [
  ...ring(4, 7, ['counter', 'cases'], Q / 2), ...ring(4, 11, ['console', 'sofa']),
  ...ring(4, 13, 'column', Q / 2), at('wall', 0, 16.5, Math.PI), at('wall', 0, -16.5, 0), at('booth', 16.5, 0, -Q), at('booth', -16.5, 0, Q),
];

export const isLow = piece => PIECES[piece].size[1] < 1.6;

export function clearArena(g, prefix = 'cover') {
  for (const p of [...g.props.values()]) if (p.temp && p.model === 'combat-block' && p.id.startsWith(prefix)) { p.show(false); g.props.delete(p.id); }
}

export function placeCover(g, layout, o = {}) {
  const prefix = o.prefix || 'cover'; clearArena(g, prefix);
  return layout.map(([x, z, sx, sy, sz, yaw, piece], i) => {
    const P = PIECES[piece] || {};
    return g.addProp(`${prefix}${i}`, { kind: 'block', model: 'combat-block', pos: [x, 0, z], size: [sx, sy, sz], yaw, solid: true, mat: P.mat || 'concrete', tag: P.run ? 'wallrun' : 'cover', data: { piece, delay: o.instant ? -1 : i * 0.07 } });
  });
}

export function placeCharge(g, id, pos, o = {}) {
  const M = TUNE.modes;
  return g.addProp(id, { kind: 'crate', model: 'combat-block', pos, size: [...PIECES.charge.size], solid: true, breakable: true, hp: M.crateHp, mat: 'metal', explosive: { radius: o.radius || M.crateRadiusM, dmg: o.dmg || M.crateDmg }, data: { crate: true, piece: 'charge' } });
}

// A round boundary of invisible walls, drawn as a ring on the floor with pylons outside it.
export function placeBounds(g, r, o = {}) {
  // The walls outlive a restarted beat in the same set; the floor drawn with them does not.
  const had = g.world.cols.some(c => c.tag === 'arena-edge');
  if (had && g.props.has('arena-floor')) return;
  const n = 32, w = 2 * r * Math.tan(Math.PI / n) + 0.2;
  if (!had) for (let i = 0; i < n; i++) { const a = i / n * TAU; g.world.add({ box: [Math.sin(a) * (r + 0.5), 10, Math.cos(a) * (r + 0.5), w, 40, 1], yaw: a, clip: true, tag: 'arena-edge' }); }
  // hold the haze back beyond the far side so that distant foes stay legible
  if (o.draw !== false && g.lookId === 'construct') g.look('construct', { fog: { start: r * 1.6, density: 0.012 } });
  if (o.draw !== false) g.addProp('arena-floor', { kind: 'marker', model: 'combat-arena', pos: [0, 0, 0], size: [r * 2, 0.01, r * 2], data: { r, pylons: o.pylons ?? 8 } });
}

// Distance from a point to the nearest piece of a layout.
export function gapTo(layout, x, z) {
  let best = Infinity;
  for (const [px, pz, sx, , sz, yaw] of layout) {
    const c = Math.cos(yaw), s = Math.sin(yaw), lx = (x - px) * c - (z - pz) * s, lz = (x - px) * s + (z - pz) * c;
    best = Math.min(best, Math.hypot(Math.max(0, Math.abs(lx) - sx / 2), Math.max(0, Math.abs(lz) - sz / 2)));
  }
  return best;
}
// Nudge a point on a circle until it stands clear of the layout. Deterministic.
export function openSpot(layout, a, r, gap = 1.2) {
  for (let k = 0; k < 40; k++) {
    const an = a + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.07, rr = r + (k > 20 ? -1.5 : 0), x = Math.sin(an) * rr, z = Math.cos(an) * rr;
    if (gapTo(layout, x, z) >= gap) return [x, 0, z];
  }
  return [Math.sin(a) * r, 0, Math.cos(a) * r];
}
