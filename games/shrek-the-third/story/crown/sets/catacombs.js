// The sewer catacombs under the castle. Walkways at y = 0, water at y = -0.9.
// The route runs north from the stairs (z = 40) along a ledge, through the cistern hall,
// east over a drawbridge and on to the ladder shaft.
// Props: `bridge`.state 0 raised .. 1 down (collider `gap` blocks it), `grate`.state 0..1 lifts the portcullis (collider `grate`).
import { block, pillar, N, S, E, W } from '../../../core/kit.js';

export const CELL = 2, WATER = -0.9;
// Open space: [x0, z0, x1, z1, height]. Water basins lie inside these.
export const OPEN = [
  [-4, 12, 4, 46, 6],     // ledge tunnel
  [-12, -12, 12, 12, 10], // cistern hall
  [-20, -4, -12, 4, 5],   // west alcove (secret)
  [12, -4, 40, 4, 6],     // east tunnel
  [40, -10, 56, 10, 8],   // crossing chamber
  [44, -34, 52, -10, 6],  // north tunnel
  [42, -46, 54, -34, 16], // ladder shaft
];
export const POOLS = [
  [0, 14, 4, 40],          // channel beside the ledge
  [-6, -6, 6, 6],          // cistern
  [22, -4, 30, 4],         // gap under the drawbridge
  [44, -4, 52, 4],         // crossing pool
];
export const BRIDGE = [22, -2, 30, 2];
export const PILLARS = [[-8, -8], [8, -8], [-8, 8], [8, 8], [-3, -3], [3, -3], [-3, 3], [3, 3], [43, -7], [53, -7], [43, 7], [53, 7]];
export const BRAZIERS = [[-11, -5.5], [11, 6], [4, -11]];
export const TORCHES = [[-4, 2.4, 36, E], [-4, 2.4, 24, E], [-12, 2.6, 7, E], [12, 2.6, -7, W], [6, 2.6, -12, S], [18, 2.4, -4, S], [34, 2.4, 4, N], [56, 2.6, 0, W], [44, 2.4, -20, E], [52, 2.4, -28, W]];

const inside = (r, x, z) => x > r[0] && x < r[2] && z > r[1] && z < r[3];
export const openAt = (x, z) => OPEN.find(r => inside(r, x, z));
export const wetAt = (x, z) => POOLS.some(r => inside(r, x, z));

// Merge grid cells into wall runs.
export function edges() {
  const out = [];
  for (let x = -24; x < 60; x += CELL) for (let z = -50; z < 50; z += CELL) {
    const o = openAt(x + 1, z + 1); if (!o) continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!openAt(x + 1 + dx * CELL, z + 1 + dz * CELL)) out.push({ x: x + 1 + dx, z: z + 1 + dz, dx, dz, h: o[4] });
  }
  return out;
}
// Join neighbouring edges into long segments: {x, z, dx, dz, h, len}.
export function segments() {
  const E_ = edges(), out = [], key = e => `${e.dx},${e.dz},${e.h},${e.dx ? e.x : e.z}`, groups = {};
  for (const e of E_) (groups[key(e)] ||= []).push(e);
  for (const list of Object.values(groups)) {
    const c = e => (e.dx ? e.z : e.x); list.sort((a, b) => c(a) - c(b));
    let run = [list[0]];
    const flush = () => { const a = run[0], b = run[run.length - 1]; out.push({ ...a, x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, len: run.length * CELL }); };
    for (const e of list.slice(1)) { if (c(e) - c(run[run.length - 1]) === CELL) run.push(e); else { flush(); run = [e]; } }
    flush();
  }
  return out;
}
const walls = segments().map(s => (s.dx ? { min: [Math.min(s.x, s.x + s.dx), -2, s.z - s.len / 2], max: [Math.max(s.x, s.x + s.dx), 16, s.z + s.len / 2] } : { min: [s.x - s.len / 2, -2, Math.min(s.z, s.z + s.dz)], max: [s.x + s.len / 2, 16, Math.max(s.z, s.z + s.dz)] }));
const pool = (r, o = {}) => ({ min: [r[0], -2, r[1]], max: [r[2], 3, r[3]], clip: true, ...o });

export default {
  id: 'c-catacombs', look: 'catacomb', ambience: 'dungeon', floor: 0, floorMat: 'stone', bounds: [-24, -5, -50, 60, 20, 50],
  colliders: [...walls, ...OPEN.map(r => ({ min: [r[0], r[4] + 1, r[1]], max: [r[2], r[4] + 2, r[3]], tag: 'ceiling' })),
    ...POOLS.filter((_, i) => i !== 2).map(r => pool(r)), pool([22, -4, 30, -2]), pool([22, 2, 30, 4]), pool(BRIDGE, { id: 'gap' }),
    { min: [-4, 0, 24.8], max: [0, 4, 25.2], id: 'web', clip: true, off: true },
    { min: [12.5, 0, -4], max: [13, 6, 4], id: 'grate', cam: false },
    ...PILLARS.map(([x, z]) => pillar(x, z, 0.8, 10)), ...BRAZIERS.map(([x, z]) => pillar(x, z, 0.5, 1.2, { cam: false })),
    block(-2, 45, 4, 4, 2), block(48, -45.3, 3, 16, 1.4)],
  marks: { start: [-2, 0, 40, N], center: [0, 0, 9, N], ledge: [-2, 0, 22, N], hall: [0, 0, 9, N], gate: [10.5, 0, 0, E], crank: [20, 0, 2.6, E], far: [33, 0, 0, E], cross: [48, 0, -7, N], tunnel: [48, 0, -30, N], ladder: [48, 0, -43.6, N], secret: [-18, 0, 0, 0] },
  props: { bridge: { kind: 'c-none', pos: [30, 0, 0], size: [8, 0.3, 4] }, grate: { kind: 'c-none', pos: [12.75, 0, 0], size: [0.3, 5, 8] } },
  env: { interior: true, reverb: 0.8, ambient: { intensity: 1.05, color: '#6a7090', ground: '#2a2430' }, sun: { dir: [0.3, 0.9, 0.2], color: '#7088c0', intensity: 0.7 }, fog: { color: '#10121c', density: 0.022 }, rim: { color: '#ff9a50', intensity: 1 }, exposure: 1.6, wet: 0.5, dress: { theme: 'cave', density: 0.35, maxHeight: 0.8, keepOut: [[21, -3, 31, 3], [11, -4, 14.5, 4]] } },
  emitters: [{ fx: 'drip', pos: [2, 5, 26], size: [3, 1, 20] }, { fx: 'drip', pos: [0, 8, 0], size: [10, 1, 10] }, { fx: 'drip', pos: [48, 7, 0], size: [8, 1, 8] }],
  assets: ['assets/crown/gargoyle.glb'],
  cams: [[-2, 2.5, 42, -1, 2, 20], [-9, 3, 10, 4, 2, -6], [15, 2.5, 2, 35, 2, 0], [42, 3, 8, 52, 2, -8], [48, 2.5, -28, 48, 5, -45]],
};
