// Surface table: which scanned texture and shading model each material id uses.
import { MAT } from './mesh.js';

export const NMAT = 80;
const M = { std: 0, wet: 1, snow: 2, pane: 3, facade: 4, water: 5, atlas: 6, glow: 7, dream: 8, terrain: 9, ice: 10, polish: 11, vista: 12, cloth: 13, paint: 14, mass: 15, tri: 16, glassroom: 17 };
// tex, metres per tile, { r: roughness (scale when textured), m: metal, mode, p, n: normal strength, uv: 1 turned | 2 explicit, raw, tex2, wet, snow }
const D = (tex, size = 2, o = {}) => ({ tex, size, r: 1, m: 0, mode: 0, p: 0, n: 1, uv: 0, raw: 0, tex2: null, wet: 0, snow: 0, ...o });

const BASE = {
  plain: D('plaster', 2, { n: 0.5, snow: 1 }),
  matte: D(null, 1, { r: 0.8 }),
  stone: D('stone', 3, { wet: 0.8, snow: 1 }),
  ashlar: D('ashlar', 3.6, { wet: 0.8, snow: 1 }),
  trim: D('plaster', 2.5, { wet: 0.6, snow: 1, n: 0.8 }),
  plaster: D('plaster', 3, { wet: 0.5, snow: 1 }),
  facade: D('facA', 24, { mode: M.facade, raw: 1, p: 0.5 }),
  far: D('facA', 24, { mode: M.facade, raw: 1, p: 0.5, snow: -1 }),
  tower: D('facC', 28, { mode: M.facade, raw: 1, p: 0.1 }),
  facB: D('facA', 24, { mode: M.facade, raw: 1, p: 0.5 }),
  facC: D('facC', 26, { mode: M.facade, raw: 1, p: 0.4 }),
  facD: D('facD', 30, { mode: M.facade, raw: 1, p: 0.6 }),
  wet: D('paving', 2.4, { mode: M.wet, wet: 1 }),
  asphalt: D('asphalt', 3.5, { mode: M.wet, wet: 1, p: 0.03 }),
  cobble: D('cobble', 2.6, { mode: M.wet, wet: 1, n: 1.2 }),
  bitumen: D('asphalt', 5, { mode: M.wet, wet: 0.9, p: -0.04 }),
  carpet: D('carpet', 3, { raw: 1, mode: M.cloth }),
  paper: D('wallcloth', 1.6, { n: 0.8 }),
  snow: D('snow', 5, { mode: M.snow, n: 1.0 }),
  concrete: D('concrete', 4, { wet: 0.7, snow: 1 }),
  board: D('board', 3, { wet: 0.7, snow: 1 }),
  slab: D('slab', 4.6, { wet: 0.7, snow: 1 }),
  cfloor: D('cfloor', 4, { mode: M.polish, p: 0.5 }),
  wood: D('walnut', 1.6, { snow: 0.8 }),
  wood2: D('walnut', 1.6, { uv: 1 }),
  wpanel: D('panels', 3.6),
  panels: D('panels', 3.6),
  parquet: D('parquet', 3.4, { mode: M.polish, p: 0.6 }),
  glow: D(null, 1, { mode: M.glow, r: 0.4 }),
  water: D(null, 1, { mode: M.water, tex2: 'waves', n: 0.5 }),
  sea: D(null, 1, { mode: M.water, tex2: 'waves', n: 0.8, p: 1 }),
  metal: D('metal', 1.5, { m: 1, r: 0.9, n: 0.4 }),
  brass: D('metal', 1.2, { m: 1, r: 0.7, n: 0.25 }),
  chrome: D(null, 1, { m: 1, r: 0.18 }),
  iron: D('metal', 1.5, { m: 0.6, r: 1.1, n: 0.5, snow: 1 }),
  plate: D('metal', 2, { m: 0.7, snow: 1, n: 0.8 }),
  glass: D(null, 1, { mode: M.pane, r: 0.08 }),
  pane: D(null, 1, { mode: M.pane, r: 0.08, uv: 2 }),
  clear: D(null, 1, { mode: M.paint, r: 0.06, m: 0.3 }),
  roof: D('zinc', 3, { m: 0.5, wet: 0.6, snow: 1 }),
  cloth: D('cloth', 0.8, { mode: M.cloth }),
  velvet: D('cloth', 0.6, { mode: M.cloth }),
  leather: D(null, 1, { r: 0.45 }),
  foliage: D('rock', 1.5, { mode: M.cloth, n: 2, snow: 1 }),
  marble: D('marble', 3, { mode: M.polish, p: 0.8, tex2: 'marble2' }),
  dark: D('marble2', 3, { mode: M.polish, p: 0.8 }),
  vault: D('vault', 3, { mode: M.polish, p: 1, raw: 1 }),
  mirror: D(null, 1, { m: 1, r: 0.04 }),
  dream: D(null, 1, { mode: M.dream }),
  skin: D(null, 1, { r: 0.5 }),
  actor: D(null, 1, { r: 0.7 }),
  ice: D('ice', 3, { mode: M.ice }),
  brick: D('brick', 2, { wet: 0.7, snow: 1 }),
  bark: D('planks', 1, { n: 1.5, snow: 0.6 }),
  planks: D('planks', 2.5, { wet: 0.5, snow: 1 }),
  corrugated: D('corrugated', 2.5, { m: 0.6, wet: 0.5, snow: 1 }),
  paint: D(null, 1, { mode: M.paint, r: 0.22, m: 0.35 }),
  lacquer: D('plaster', 2, { r: 0.4, n: 0.3 }),
  rubber: D(null, 1, { r: 0.75 }),
  prop: D(null, 1, { mode: M.atlas, uv: 2, snow: 0.8 }),
  card: D(null, 1, { mode: M.atlas, uv: 2 }),
  leaf: D(null, 1, { mode: M.atlas, uv: 2, p: 1, snow: 0.7 }),
  impostor: D(null, 1, { mode: M.atlas, uv: 2, p: 2, snow: 0 }),
  sign: D(null, 1, { mode: M.atlas, uv: 2 }),
  lit: D(null, 1, { mode: M.atlas, uv: 2 }),
  terrain: D('aerial', 60, { mode: M.terrain, tex2: 'snow', p: 1, n: 1.6 }),
  rock: D('rock', 4, { n: 1.3, snow: 1 }),
  rock2: D('rock2', 6, { n: 1.3, snow: 1 }),
  vista: D(null, 1, { mode: M.vista }),
  sand: D('sand', 9, { n: 1.2 }),
  wetsand: D('sand', 6, { mode: M.polish, p: 0.5, r: 0.5 }),
  rubble: D('rubble', 4, { n: 1.3 }),
  ruin: D('cracked', 5, { wet: 0.6 }),
  cracked: D('cracked', 4, { wet: 0.6 }),
  ribbed: D('concrete', 4, { wet: 0.6 }),
  marking: D(null, 1, { mode: M.mass, r: 0.4 }),
  poche: D('concrete', 4, { r: 1, n: 0.6 }),
};

// per-level substitutions
const SETS = {
  city: { facade: D('hauss1', 12.6, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }), far: D('hauss2', 12, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }), facB: D('mansard', 11.4, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }),
    facC: D('facC', 30, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }), facD: D('facA', 26, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }), tower: D('facA', 26, { mode: M.facade, raw: 1, p: 0.3, uv: 3 }), foliage: D('plaster', 1.5, { mode: M.cloth, n: 2 }), plain: D('plaster', 2, { n: 0.5 }),
    cfloor: D('asphalt', 5, { mode: M.polish, p: 0.6 }), wood: D('planks', 2, { r: 0.6 }), planks: D('planks', 2.5, { wet: 0.5 }), leaf: D(null, 1, { mode: M.atlas, uv: 2, p: 1 }), impostor: D(null, 1, { mode: M.atlas, uv: 2, p: 3 }), rock: D('concrete', 3, { n: 1.5 }), dark: D(null, 1, { mode: M.polish, p: 0.5, r: 0.2 }), roof2: D('zinc', 8, { m: 0.2, r: 1.4 }), street: D('asphalt', 20, { r: 1.2 }), lawn: D('plaster', 12, { n: 2 }) },
  hotel: { stone: D('marble', 4.5, { r: 2.2, n: 0.4 }), mirror: D(null, 1, { mode: M.glassroom, m: 1, r: 0.08, uv: 3 }), concrete: D('concrete', 3.2), plain: D('ceil', 3, { n: 0.4 }), plaster: D('ceil', 3, { n: 0.5 }), lacquer: D('ceil', 2, { r: 0.4, n: 0.3 }), trim: D('ceil', 3), poche: D('ceil', 4), cfloor: D('concrete', 4, { mode: M.polish, p: 0.4 }), plate: D('metal', 2, { m: 0.7 }), foliage: D('cloth', 1, { mode: M.cloth }), rock: D('concrete', 3), leather: D('leather', 0.8), velvet: D('velvet', 1, { mode: M.cloth }), marble: D('marble', 3, { mode: M.polish, p: 0.8, tex2: 'marble2' }) },
  snow: { stone: D('rock', 4, { n: 1.3, snow: 1 }), wood: D('planks', 2.5, { snow: 1 }), cobble: D('cfloor', 4, { snow: 0.8 }), plain: D('concrete', 3, { n: 0.5, snow: 1 }), trim: D('concrete', 3, { snow: 1 }), lacquer: D(null, 1, { r: 0.35 }), bark: D('rock', 1, { snow: 0.3 }), leaf: D(null, 1, { mode: M.atlas, uv: 2, p: 1, snow: 0.3 }), rock2: D('rock2', 8, { mode: M.tri, n: 1.2, snow: 1 }), rock: D('rock', 4, { mode: M.tri, n: 1.2, snow: 1 }), terrain: D('aerial', 90, { mode: M.terrain, tex2: 'snow', p: 0.8, n: 1.6 }), vault: D('vault', 3, { mode: M.polish, p: 1, raw: 1 }), vista: D(null, 1, { mode: M.vista, p: 1 }), plate: D('plate', 2, { m: 0.7, snow: 1 }), dark: D(null, 1, { mode: M.polish, p: 0.5, r: 0.15 }), ice: D('ice', 5, { mode: M.ice, n: 0.8, r: 1.0, snow: 0.8 }) },
  limbo: { facade: D('ruinA', 20, { mode: M.facade, raw: 1, p: 0, uv: 3 }), facB: D('ruinB', 20, { mode: M.facade, raw: 1, p: 0, uv: 3 }), facC: D('facC', 40, { mode: M.facade, raw: 1, p: 0, uv: 3 }), facD: D('facA', 34, { mode: M.facade, raw: 1, p: 0, uv: 3 }), far: D('facD', 40, { mode: M.facade, raw: 1, p: 0, uv: 3 }), snow: D('sand', 9, { n: 0.8 }), sand: D('sand', 9, { n: 0.7 }), stone: D('rubble', 4), rubble: D('rubble', 5, { mode: M.tri, n: 1.3 }), rock: D('rubble', 5, { mode: M.tri }), concrete: D('slab', 4.6, { wet: 0.7 }), wood: D('plaster', 2), trim: D('plaster', 2), dark: D(null, 1, { mode: M.polish, p: 0.5, r: 0.2 }), tower: D('facA', 30, { mode: M.facade, raw: 1, p: 0, uv: 3 }) },
};

// Collect the table for the ids a scene actually uses.
export function materialSet(name, used) {
  const defs = { ...BASE, ...SETS[name] }, layers = [];
  const layer = t => { if (!t) return -1; let i = layers.indexOf(t); if (i < 0) { i = layers.length; layers.push(t); } return i; };
  const A = new Float32Array(NMAT * 4), B = new Float32Array(NMAT * 4), C = new Float32Array(NMAT * 4);
  for (const [k, id] of Object.entries(MAT)) {
    const d = defs[k] || BASE.plain, on = !used || used.has(id);
    const l = on ? layer(d.tex) : -1, l2 = on ? layer(d.tex2) : -1;
    A.set([l, 1 / d.size, l < 0 && d.tex ? Math.min(1, 0.7 * d.r) : d.r, d.m], id * 4);
    B.set([d.mode, d.p, d.n, d.uv], id * 4);
    C.set([d.raw, l2, d.wet, d.snow], id * 4);
  }
  return { layers, A, B, C };
}
export const isCutout = id => id === MAT.prop || id === MAT.leaf || id === MAT.card || id === MAT.impostor || id === MAT.sign || id === MAT.lit;
