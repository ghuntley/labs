import { AVG } from './matinfo.js';
// layer order is fixed by matinfo.js; scale is metres per tile
const S = { ash: 3.2, ashfloor: 3.5, boards: 2.4, oldboards: 2.4, plaster: 3, paper: 2, carpet: 1.6, lino: 2, siding: 2.6, roof: 2.5, timber: 2, grass: 3, weeds: 3, leaves: 3, snow: 4, asphalt: 4, paving: 3, brick: 2.2, stucco: 3, ruin: 3, tile: 1.5, lab: 2.5, rust: 2, steel: 2, marble: 2.5, concrete: 3, bark: 1.5, planks: 2, sand: 4, panel: 2.4, ceiling: 2.5, leather: 0.8, cloth: 0.6, wood: 1.2, corrugated: 2, dirt: 3, cinder: 3, velvet: 0.8, rock: 5 };
const X = { rust: { metal: 0.4 }, corrugated: { metal: 0.6 }, marble: { rough: 0.6 }, ash: { rough: 1.15 }, ashfloor: { rough: 1.2 }, boards: { rough: 0.9 }, lab: { rough: 1.2 }, tile: { rough: 0.45 }, wood: { rough: 0.75 }, oldboards: { rough: 1.15 },
  asphalt: { rough: 1.3 }, grass: { rough: 1.5 }, cinder: { rough: 1.6 }, roof: { rough: 1.6 }, plaster: { rough: 1.4 }, planks: { rough: 1.3 }, cloth: { rough: 1.5 }, velvet: { rough: 1.3 }, carpet: { rough: 1.3 }, ceiling: { rough: 1.3 }, bark: { rough: 1.4 }, paving: { rough: 1.2 }, lino: { rough: 0.85 }, steel: { metal: 0.8, rough: 0.75 } };
export const MAT_NAMES = Object.keys(AVG);
export const MATS = Object.fromEntries(MAT_NAMES.map((k, id) => [k, { id, scale: S[k] || 2, avg: AVG[k], ...X[k] }]));

// How each surface is made and how it ages.
// depth: millimetres of relief at the scale above. kind: what shows when an edge wears through.
// scatter: how far light travels beneath the surface.
export const KIND = { stone: 0, wood: 1, paint: 2, metal: 3, cloth: 4, earth: 5, glaze: 6, ash: 7, bark: 8 };
const SURF = {
  ash: [14, 'ash'], ashfloor: [9, 'ash'],
  boards: [7, 'wood'], oldboards: [12, 'wood'],
  plaster: [4, 'paint'], paper: [5, 'paint'],
  carpet: [5, 'cloth'], lino: [3, 'glaze'],
  siding: [26, 'paint'], roof: [30, 'stone'], timber: [22, 'wood'],
  grass: [12, 'earth'], weeds: [12, 'earth'], leaves: [18, 'earth'], snow: [24, 'earth', 0.8],
  asphalt: [10, 'stone'], paving: [16, 'stone'], brick: [24, 'stone'],
  stucco: [8, 'paint'], ruin: [16, 'paint'], tile: [7, 'glaze'],
  lab: [2.5, 'glaze'], rust: [10, 'metal'], steel: [8, 'metal'],
  marble: [2.5, 'glaze', 0.35], concrete: [10, 'stone'], bark: [40, 'bark'],
  planks: [18, 'wood'], sand: [16, 'earth'], panel: [16, 'wood'],
  ceiling: [4, 'paint'], leather: [3, 'cloth', 0.15], cloth: [3, 'cloth', 0.5],
  wood: [2.5, 'wood'], corrugated: [36, 'metal'], dirt: [22, 'earth'], cinder: [28, 'earth'],
  velvet: [4, 'cloth', 0.2], rock: [70, 'stone'],
};
for (const k of MAT_NAMES) {
  const [mm, kind, scatter] = SURF[k] || [5, 'stone'];
  Object.assign(MATS[k], { depth: mm / 1000, kind: KIND[kind], scatter: scatter || 0 });
}
export const matAt = id => (id < MAT_NAMES.length ? MATS[MAT_NAMES[id]] : null);
// Whether relief on this material is deep enough to break an outline.
export const carves = id => (matAt(id)?.depth || 0) >= 0.012;
export const organic = id => { const m = matAt(id); return !!m && (m.kind === KIND.bark || m.kind === KIND.earth); };

// Joints between the panels that walls, floors and ceilings are built from.
// [width m, height m, pattern, groove half-width mm]. Patterns: 1 grid, 2 running bond, 3 upright strips,
// 4 riveted plates, 5 moulded panels, 6 ceiling tiles in a frame, 7 formwork with tie holes.
export const SEAMS = {
  none: [0, 0, 0, 0],
  formwork: [2.4, 1.2, 7, 5], slab: [3, 3, 1, 6], tiles: [0.6, 0.6, 6, 11], strips: [0.53, 0, 3, 1.6],
  rivets: [1.6, 1.0, 4, 4], plate: [1.0, 2.0, 4, 4], moulded: [0.75, 0.81, 5, 6], boards: [0.14, 0, 3, 3],
  lining: [1.2, 3.6, 1, 2.5], terrazzo: [1.2, 1.2, 1, 3], ashlar: [1.1, 0.55, 2, 5], flags: [1.5, 1.0, 2, 6],
  cladding: [1.5, 3.0, 1, 8], coffer: [2.0, 2.0, 5, 10], acoustic: [1.2, 0.6, 1, 8],
};
export const SEAM_NAMES = Object.keys(SEAMS);
export const seamId = k => Math.max(0, SEAM_NAMES.indexOf(k));

// Tables for the shader: relief as a share of a tile, kind, scatter, scale | seams.
export function surfaceTables() {
  const a = new Float32Array(MAT_NAMES.length * 4), c = new Float32Array(SEAM_NAMES.length * 4);
  MAT_NAMES.forEach((k, i) => { const m = MATS[k]; a.set([m.depth / m.scale, m.kind, m.scatter, m.scale], i * 4); });
  SEAM_NAMES.forEach((k, i) => { const s = SEAMS[k]; c.set([s[0], s[1], s[2], s[3] / 1000], i * 4); });
  return { a, c };
}
