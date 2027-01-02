// Surface table: which scanned texture and shading model each material uses.
const M = { std: 0, wet: 1, pane: 3, facade: 4, water: 5, atlas: 6, glow: 7, dream: 8, terrain: 9, backlit: 10, polish: 11, vista: 12, cloth: 13, paint: 14, mass: 15, tri: 16, sign: 18, grime: 19, heap: 20, yard: 21, hall: 22, road: 23 };
// tex, metres per tile, { r: roughness (scale when textured), m: metal, mode, p, n: normal strength, uv: 1 turned | 2 explicit | 3 metres, raw, tex2, wet, snow: cover }
const D = (tex, size = 2, o = {}) => ({ tex, size, r: 1, m: 0, mode: 0, p: 0, n: 1, uv: 0, raw: 0, tex2: null, wet: 0, snow: 0, ...o });
const alt = (r, g, b) => Math.round(r * 16) * 4096 + Math.round(g * 16) * 64 + Math.round(b * 16);
const out = { wet: 0.6, snow: 1 };
const fac = (t, s, p = 0.5) => D(t, s, { mode: M.facade, raw: 1, p, uv: 3 });

export const BASE = {
  plain: D('plaster', 2, { n: 0.5 }),
  matte: D(null, 1, { r: 0.8 }),
  satin: D(null, 1, { r: 0.42 }),
  gloss: D(null, 1, { mode: M.paint, r: 0.2 }),
  paint: D('plaster', 1.5, { r: 0.5, n: 0.3, m: 0.1 }),
  rubber: D(null, 1, { r: 0.75 }),
  stone: D('stone', 3, out),
  ashlar: D('ashlar', 3.6, out),
  trim: D('plaster', 2.5, { ...out, n: 0.8 }),
  plaster: D('plaster', 3, { wet: 0.25, snow: 1 }),
  ceil: D('ceil', 3, { n: 0.4 }),
  peel: D('peel', 3.5, { wet: 0.3, snow: 1, n: 0.7 }),
  brick: D('brick', 2, out),
  redbrick: D('redbrick', 2, out),
  mossbrick: D('mossbrick', 2.5, out),
  castle: D('castle', 4, { wet: 0.3, snow: 1, n: 0.8 }),
  flag: D('flag', 4.5, { mode: M.polish, p: 0.35, r: 0.8, n: 0.7 }),
  concrete: D('concrete', 5, { ...out, n: 0.8 }),
  board: D('board', 3, out),
  slab: D('slab', 4.6, out),
  cracked: D('cracked', 7, { mode: M.wet, wet: 0.8 }),
  cfloor: D('cfloor', 4, { mode: M.polish, p: 0.5 }),
  tiles: D('tiles', 1.6, { mode: M.polish, p: 0.5, r: 0.7 }),
  lino: D('lino', 3, { mode: M.polish, p: 0.4, r: 0.8 }),
  checker: D('checker', 1.8, { mode: M.polish, p: 0.5, r: 0.8 }),
  marble: D('marble', 3, { mode: M.polish, p: 0.8, tex2: 'marble2' }),
  dark: D('marble2', 3, { mode: M.polish, p: 0.8 }),
  parquet: D('parquet', 3.4, { mode: M.polish, p: 0.6 }),
  boards: D('boards', 3, { n: 0.6 }),
  wood: D('walnut', 1.6),
  wood2: D('walnut', 1.6, { uv: 1 }),
  panelw: D('panelw', 3),
  panels: D('panels', 3.6),
  planks: D('planks', 2.5, out),
  thatch: D('thatch', 3, { n: 1.5 }),
  carpet: D('carpet', 2, { mode: M.cloth }),
  rug: D('persian', 1, { raw: 1, mode: M.cloth, uv: 3, n: 0.5 }),
  paper: D('wallcloth', 1.6, { n: 0.8 }),
  damask: D('damask', 1.1, { n: 0.6 }),
  cloth: D('cloth', 0.8, { mode: M.cloth }),
  velvet: D('velvet', 1, { mode: M.cloth }),
  leather: D('leather', 0.8),
  fur: D('cloth', 0.5, { mode: M.cloth, n: 2 }),
  books: D('books', 2, { raw: 1 }),
  racks: D('racks', 2, { mode: M.backlit, p: 1, raw: 1 }),
  binary: D('binary', 2, { mode: M.backlit, p: 2, raw: 1 }),
  metal: D('metal', 1.5, { m: 1, r: 0.9, n: 0.4 }),
  brass: D('metal', 1.2, { m: 1, r: 0.7, n: 0.25 }),
  chrome: D(null, 1, { m: 1, r: 0.15 }),
  iron: D('metal', 1.5, { m: 0.6, r: 1.1, n: 0.5, snow: 1 }),
  plate: D('plate', 2, { m: 0.7, snow: 1 }),
  grate: D('grate', 1.5, { m: 0.7 }),
  rust: D('rust', 2, { m: 0.3, mode: M.grime, p: 0.45, snow: 1 }),
  corr: D('corrugated', 2.5, { m: 0.6, ...out }),
  corrust: D('corrust', 2.5, { m: 0.3, mode: M.grime, p: 0.5, snow: 1 }),
  junk: D('junk', 6, { raw: 1, m: 0.25, mode: M.heap, n: 1.2, snow: 1 }),
  roof: D('zinc', 3, { m: 0.5, ...out }),
  slate: D('slate', 3, out),
  glow: D(null, 1, { mode: M.glow, r: 0.4 }),
  holo: D(null, 1, { mode: M.dream }),
  water: D(null, 1, { mode: M.water, tex2: 'waves', n: 0.5 }),
  lake: D(null, 1, { mode: M.water, tex2: 'waves', n: 0.06 }),
  sludge: D(null, 1, { mode: M.water, tex2: 'waves', n: 0.16, p: -1 }),
  glass: D(null, 1, { mode: M.pane, r: 0.08 }),
  pane: D(null, 1, { mode: M.pane, r: 0.08, uv: 2 }),
  clear: D(null, 1, { mode: M.paint, r: 0.06, m: 0.3 }),
  mirror: D(null, 1, { m: 1, r: 0.04 }),
  vista: D(null, 1, { mode: M.vista }),
  vista2: D(null, 1, { mode: M.vista, p: 1 }),
  paving: D('paving', 2.4, { mode: M.wet, wet: 1 }),
  asphalt: D('asphalt', 4, { mode: M.wet, wet: 1, p: 0.02 }),
  road: D('road', 5, { mode: M.wet, wet: 1 }),
  cobble: D('cobble', 2.6, { mode: M.wet, wet: 1, n: 1.2 }),
  marking: D(null, 1, { mode: M.mass, r: 0.4 }),
  gravel: D('gravel', 3, { mode: M.grime }),
  grass: D('grass', 4, { mode: M.grime }),
  dirt: D('dirt', 5, { mode: M.grime, r: 1.2 }),
  sand: D('sand', 6, { mode: M.grime }),
  rubble: D('rubble', 4, { n: 1.3, mode: M.tri }),
  debris: D('debris', 4, { n: 1.3 }),
  rock: D('rock', 4, { n: 1.3, mode: M.tri, snow: 1 }),
  rock2: D('rock2', 8, { n: 1.3, mode: M.tri, snow: 1 }),
  cliff: D('cliff', 12, { n: 1.3, mode: M.tri, snow: 1 }),
  bark: D('bark', 1.5, { n: 1.5 }),
  foliage: D('leaves', 1.5, { mode: M.cloth, n: 2 }),
  // ground blends: vertex weight mixes in the second layer
  meadow: D('grass', 4, { mode: M.terrain, tex2: 'dirt', p: alt(1.3, 0.95, 1.1), wet: 0.8 }),
  wild: D('drygrass', 4, { mode: M.terrain, tex2: 'dirt', p: alt(1.1, 0.95, 0.9), wet: 0.8 }),
  moor: D('drygrass', 4, { mode: M.terrain, tex2: 'dirt', p: alt(0.8, 0.95, 1.25), wet: 0.8 }),
  lot: D('dirt', 6, { mode: M.terrain, tex2: 'debris', p: alt(0.75, 0.95, 1.35), wet: 0.8 }),
  woods: D('leaves', 4, { mode: M.terrain, tex2: 'dirt', p: alt(1.1, 1, 1), wet: 0.8 }),
  waste: D('dirt', 6, { mode: M.terrain, tex2: 'cracks', p: alt(1.1, 1.1, 1.1), wet: 0.8 }),
  ash: D('ash', 6, { mode: M.terrain, tex2: 'debris', p: alt(1.1, 1.1, 1.1), wet: 0.8 }),
  dunes: D('sand', 7, { mode: M.terrain, tex2: 'cracks', p: alt(0.9, 0.8, 0.75), wet: 0.8 }),
  scree: D('gravel', 4, { mode: M.terrain, tex2: 'rock', p: alt(1, 1, 1), wet: 0.8 }),
  facA: fac('facA', 24), facC: fac('facC', 26, 0.4), facD: fac('facD', 30, 0.6), ruinA: fac('ruinA', 20, 0), ruinB: fac('ruinB', 20, 0),
  prop: D(null, 1, { mode: M.atlas, uv: 2, snow: 0.6 }),
  card: D(null, 1, { mode: M.atlas, uv: 2 }),
  leaf: D(null, 1, { mode: M.atlas, uv: 2, p: 1 }),
  impostor: D(null, 1, { mode: M.atlas, uv: 2, p: 3 }),
  sign: D(null, 1, { mode: M.sign, uv: 2, r: 0.6 }),
  screen: D(null, 1, { mode: M.sign, uv: 2, r: 0.2, p: 1 }),
  hall: D(null, 1, { mode: M.hall, uv: 2 }),
  tarmac: D('road', 5, { mode: M.road, tex2: 'asphalt', uv: 3, wet: 1 }),
  track: D('gravel', 3, { mode: M.road, tex2: 'dirt', uv: 3, p: 1, wet: 0.8 }),
  plaza: D('paving', 3.2, { mode: M.yard, tex2: 'debris', p: 6.4, wet: 0.7 }),
  yard: D('concrete', 4.5, { mode: M.yard, tex2: 'debris', p: 4.5, wet: 1 }),
};
export const MAT = Object.fromEntries(Object.keys(BASE).map((k, i) => [k, i]));
export const NMAT = Object.keys(BASE).length;

// Collect the table for the ids a scene actually uses.
export function materialSet(name, used) {
  const layers = [];
  const layer = t => { if (!t) return -1; let i = layers.indexOf(t); if (i < 0) { i = layers.length; layers.push(t); } return i; };
  const A = new Float32Array(NMAT * 4), B = new Float32Array(NMAT * 4), C = new Float32Array(NMAT * 4);
  for (const [k, id] of Object.entries(MAT)) {
    const d = BASE[k], on = !used || used.has(id);
    const l = on ? layer(d.tex) : -1, l2 = on ? layer(d.tex2) : -1;
    A.set([l, 1 / d.size, l < 0 && d.tex ? Math.min(1, 0.7 * d.r) : d.r, d.m], id * 4);
    B.set([d.mode, d.p, d.n, d.uv], id * 4);
    C.set([d.raw, l2, d.wet, d.snow], id * 4);
  }
  const Dm = new Float32Array(NMAT * 4), Em = new Float32Array(NMAT * 4);
  FINISH.forEach((q, id) => {
    const on = A[id * 4] >= 0;
    Dm.set([on ? q.depth : 0, q.fam, q.seam, q.sss], id * 4);
    Em.set([C[id * 4 + 1] >= 0 ? q.depth2 : 0, q.cut ? 1 : 0, q.soil, 0], id * 4);
  });
  return { layers, A, B, C, D: Dm, E: Em };
}
export const isCutout = id => id === MAT.prop || id === MAT.leaf || id === MAT.card || id === MAT.impostor;

// ------------------------------------------------------------ relief and finish
// Surface families, which decide how a thing weathers, wears and takes marks.
export const FAM = { none: 0, stone: 1, wood: 2, paint: 3, metal: 4, cloth: 5, leaf: 6, earth: 7, gloss: 8, paper: 9, render: 10 };
// depth of the relief in metres for each height field, at the size it is laid
const RELIEF = {
  stone: 0.022, ashlar: 0.022, brick: 0.025, redbrick: 0.025, mossbrick: 0.035, castle: 0.035, flag: 0.008, concrete: 0.02, board: 0.006, slab: 0.025,
  cracked: 0.015, cfloor: 0.008, tiles: 0.006, lino: 0.002, checker: 0.006, marble: 0.004, marble2: 0.002, parquet: 0.004, boards: 0.004, walnut: 0.001,
  panelw: 0.04, panels: 0.012, planks: 0.025, thatch: 0.05, carpet: 0.006, persian: 0.004, wallcloth: 0.002, damask: 0.002, cloth: 0.002, velvet: 0.002,
  leather: 0.003, books: 0.07, racks: 0.03, metal: 0.003, plate: 0.008, grate: 0.04, rust: 0.003, corrugated: 0.035, corrust: 0.03, junk: 0.16, zinc: 0.03,
  slate: 0.035, paving: 0.02, asphalt: 0.015, road: 0.012, cobble: 0.045, gravel: 0.03, grass: 0.03, drygrass: 0.03, dirt: 0.05, sand: 0.04, ash: 0.04,
  cracks: 0.04, leaves: 0.04, rubble: 0.06, debris: 0.08, rock: 0.08, rock2: 0.16, cliff: 0.3, bark: 0.04, plaster: 0.002, ceil: 0.003, peel: 0.005,
  facA: 0.35, facC: 0.3, facD: 0.12, ruinA: 0.4, ruinB: 0.4,
};
const FAMILY = Object.fromEntries(Object.entries({
  stone: 'stone ashlar trim brick redbrick mossbrick castle concrete board slab cracked cfloor paving asphalt road cobble slate tarmac plaza yard facA facC facD ruinA ruinB',
  render: 'plain plaster ceil peel',
  wood: 'parquet boards wood wood2 panelw planks bark',
  paint: 'paint matte satin panels corr',
  metal: 'metal brass chrome iron plate grate rust corrust junk roof',
  cloth: 'carpet rug cloth velvet fur thatch leather',
  leaf: 'foliage leaf impostor',
  earth: 'gravel grass dirt sand rubble debris rock rock2 cliff meadow wild moor lot woods waste ash dunes scree track',
  gloss: 'gloss flag tiles lino checker marble dark clear rubber',
  paper: 'paper damask books racks',
}).flatMap(([f, l]) => l.split(' ').map(k => [k, FAM[f]])));
// panel pitch in metres where a broad face is made up of sheets or pours
const SEAMS = { paint: 1.2, satin: 1.2, gloss: 1.6, metal: 1.0, iron: 1.2, plate: 1.5, rust: 1.5, concrete: 4.8 };
// how far light travels under the surface
const SCATTER = { foliage: 1, leaf: 1, impostor: 0.5, cloth: 0.6, velvet: 0.4, fur: 0.5, marble: 0.35, dark: 0.1, gloss: 0.15, leather: 0.2, thatch: 0.3, grass: 0.3, meadow: 0.25, satin: 0.08, paper: 0.2, clear: 0.2, carpet: 0.1 };
// relief too shallow or too fine to cut an outline
const NOCUT = new Set(['books', 'racks', 'facA', 'facC', 'facD', 'ruinA', 'ruinB', 'rug', 'grate', 'foliage']);

export const FINISH = Object.keys(BASE).map(k => {
  const d = BASE[k];
  const fam = FAMILY[k] || 0;
  const depth = d.tex ? (RELIEF[d.tex] || 0) * (k === 'paint' ? 0.3 : k === 'trim' ? 1.5 : k === 'brass' ? 0.3 : 1) : 0;
  const depth2 = d.tex2 ? RELIEF[d.tex2] || 0 : 0;
  const cut = depth >= 0.018 && !NOCUT.has(k) && [M.std, M.wet, M.grime].includes(d.mode);
  // how readily it takes dirt and wear: kept finishes resist both
  const soil = { brass: 0.25, chrome: 0.1, gloss: 0.4, marble: 0.3, dark: 0.3, clear: 0.2, parquet: 0.5, trim: 0.7, flag: 0.7, tiles: 0.6, panelw: 0.6 }[k] ?? 1;
  return { name: k, fam, depth, depth2, seam: SEAMS[k] || 0, sss: SCATTER[k] || 0, cut, soil };
});
export const hasRelief = t => !!RELIEF[t];
