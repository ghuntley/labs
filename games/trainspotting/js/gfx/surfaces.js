// The table of physically based surfaces. Every lit surface has a base colour, a normal and roughness map,
// and a height, occlusion and metalness map under assets/tex/.

// kind decides how a surface ages and wears:
// stone, wood, cloth, ground, paint, metal, gilt, glaze, glass, soft
// o: depth (metres of parallax relief), rough (mean, for plain finishes), vary (spread of roughness), bump (normal strength),
//    tone (how much the finish map shows in the colour), metal, metalMap, seams [w, h] in metres, sss, sheen, coat, f0, clip,
//    wet (1 holds puddles in rain, 2 is always wet), sharp (keeps full size on the middle tier), atlas (a sheet of separate pictures)
import north from './more/north.js';
import south from './more/south.js';
import lead from './more/lead.js';

const S = (tex, tile, kind, o = {}) => ({ tex, tile, kind, depth: 0, bump: 1, metal: 0, ...o });
const F = (tex, tile, kind, rough, o = {}) => S(tex, tile, kind, { rough, vary: 0.5, tone: 0.5, bump: 0.5, plain: true, ...o });

export const SURF = {
  grass: S('grass', 3, 'ground', { depth: 0.03 }), meadow: S('meadow', 6, 'ground', { depth: 0.04 }), leaves: S('leaves', 2.5, 'ground', { depth: 0.04 }),
  forest: S('forest', 3, 'ground', { depth: 0.04 }), mud: S('mud', 3, 'ground', { depth: 0.04 }), soil: S('soil', 3, 'ground', { depth: 0.05 }),
  path: S('path', 2.5, 'ground', { depth: 0.035 }), gravel: S('gravel', 2, 'ground', { depth: 0.03 }), shingle: S('shingle', 2, 'ground', { depth: 0.05 }),
  sand: S('sand', 3, 'ground', { depth: 0.02 }),
  road: S('road', 5, 'tar', { depth: 0.012 }), asphalt: S('asphalt', 4, 'tar', { depth: 0.012 }),
  cobble: S('cobble', 2.2, 'stone', { depth: 0.06, clip: 1 }), paving: S('paving', 3, 'stone', { depth: 0.018, clip: 1 }),
  ashlar: S('ashlar', 3, 'stone', { depth: 0.035, clip: 1 }), rubble: S('rubble', 2.6, 'stone', { depth: 0.05, clip: 1 }),
  oldstone: S('oldstone', 2.6, 'stone', { depth: 0.04, clip: 1 }), drystone: S('drystone', 2, 'stone', { depth: 0.07, clip: 1 }),
  mossstone: S('mossstone', 2.4, 'stone', { depth: 0.06, clip: 1 }), brick: S('brick', 2.2, 'stone', { depth: 0.022, clip: 1 }),
  flag: S('flag', 3, 'floor', { depth: 0.025, clip: 1 }), slab: S('slab', 3, 'floor', { depth: 0.005, bump: 0.8 }),
  checker: S('checker', 2.4, 'floor', { depth: 0.004 }), marble: S('marble', 2, 'glaze', { depth: 0.002, sss: 0.35, seams: [1.2, 0.8] }),
  parquet: S('parquet', 2.4, 'polish', { depth: 0.003 }), boards: S('boards', 2.4, 'wood', { depth: 0.012 }),
  panel: S('panel', 2.2, 'polish', { depth: 0.025, clip: 1 }), wood: S('wood', 1.5, 'polish', { depth: 0.001, bump: 0.6, seams: [0.9, 0.6] }),
  oak: S('oak', 1.5, 'wood', { depth: 0.001, bump: 0.6, seams: [0.9, 0.6] }), planks: S('planks', 2, 'wood', { depth: 0.02, clip: 1 }),
  blackwood: S('blackwood', 2, 'wood', { depth: 0.018, clip: 1 }), siding: S('siding', 2, 'paint', { depth: 0.02, clip: 1 }),
  plaster: S('plaster', 3, 'plaster', { depth: 0.006 }), decay: S('decay', 3, 'plaster', { depth: 0.02, clip: 1 }),
  stone: S('dressed', 1.5, 'stone', { depth: 0.004, bump: 0.6, seams: [0.9, 0.45] }),
  slate: S('slate', 3, 'roof', { depth: 0.03, clip: 1 }), tiles: S('tiles', 3, 'roof', { depth: 0.05, clip: 1 }), thatch: S('thatch', 3, 'thatch', { depth: 0.05, clip: 1 }),
  bark: S('bark', 1.6, 'bark', { depth: 0.05, clip: 1 }), bark2: S('bark2', 1.4, 'bark', { depth: 0.04, clip: 1 }), birch: S('birch', 1.5, 'bark', { depth: 0.012, clip: 1 }),
  leather: S('leather', 0.8, 'leather', { depth: 0.003 }), velvet: S('velvet', 0.6, 'cloth', { depth: 0.003, sheen: 1 }),
  tweed: S('tweed', 0.5, 'cloth', { depth: 0.004, sheen: 0.5 }), linen: S('linen', 0.6, 'cloth', { depth: 0.002, sheen: 0.4, sss: 0.3 }),
  cloth: S('linen', 0.5, 'cloth', { depth: 0.002, sheen: 0.4, sss: 0.4 }), carpet: S('carpet', 1.5, 'cloth', { depth: 0.006, sheen: 0.4 }),
  knit: S('knit', 0.4, 'cloth', { depth: 0.005, sheen: 0.6 }), fleece: S('fleece', 0.4, 'cloth', { depth: 0.006, sheen: 0.8 }),
  morris: S('morris', 1.1, 'cloth', { depth: 0.003, sheen: 0.4 }), chintz: S('chintz', 0.9, 'cloth', { depth: 0.002, sheen: 0.3 }),
  rug: S('rug', 0, 'cloth', { depth: 0.008, sheen: 0.4 }), quilt: S('quilt', 1.2, 'cloth', { depth: 0.015, sheen: 0.4 }), tapestry: S('tapestry', 0, 'cloth', { depth: 0.006, sheen: 0.4 }),
  rust: S('rust', 1.5, 'metal', { depth: 0.006, metalMap: 1 }), iron: S('iron', 2, 'metal', { depth: 0.03, metalMap: 1, clip: 1 }),
  books: S('books', 1.4, 'leather', { depth: 0.03, metalMap: 1 }), scan: S('scan', 0, 'scan', { depth: 0.004, metalMap: 1 }),
  paintings: S('paintings', 0, 'paper', { depth: 0.001, bump: 0.6, atlas: 1 }), posters: S('posters', 0, 'paper', { depth: 0.001, bump: 0.6, atlas: 1 }),
  labels: S('labels', 0, 'label', { depth: 0.001, bump: 0.8, atlas: 1, metalMap: 1 }),
  // Edinburgh and London around 1990 (tests/trainspotting/art/build_period.py)
  sandstone: S('sandstone', 3.2, 'stone', { depth: 0.025, clip: 1 }), sootstone: S('sootstone', 3.2, 'stone', { depth: 0.025, clip: 1 }),
  tenement: S('tenement', 3, 'stone', { depth: 0.05, clip: 1 }), stockbrick: S('stockbrick', 2, 'stone', { depth: 0.022, clip: 1 }),
  breezeblock: S('breezeblock', 1.8, 'stone', { depth: 0.015, clip: 1 }), harling: S('harling', 1.6, 'plaster', { depth: 0.012, clip: 1 }),
  render: S('render', 2.5, 'plaster', { depth: 0.006 }), concrete: S('concrete', 3, 'stone', { depth: 0.012, clip: 1 }),
  concretefloor: S('concretefloor', 3, 'floor', { depth: 0.008, wet: 1 }), peeling: S('peeling', 2.4, 'plaster', { depth: 0.012, clip: 1, sharp: 1 }),
  wallpaper: S('wallpaper', 1.06, 'paper', { depth: 0.002, sharp: 1 }), wallpaper2: S('wallpaper2', 1.06, 'paper', { depth: 0.002, sharp: 1 }),
  wallpaper3: S('wallpaper3', 1.06, 'paper', { depth: 0.002, sharp: 1 }), wallpaper4: S('wallpaper4', 1.06, 'paper', { depth: 0.002 }),
  trainpaper: S('trainpaper', 1.4, 'paper', { depth: 0.002, sharp: 1 }), flock: S('flock', 0.9, 'paper', { depth: 0.003, sheen: 0.5, sharp: 1 }),
  woodchip: S('woodchip', 0.8, 'paper', { depth: 0.004 }), redcarpet: S('redcarpet', 2, 'cloth', { depth: 0.006, sheen: 0.5, sharp: 1 }),
  pubcarpet: S('pubcarpet', 1.8, 'cloth', { depth: 0.006, sheen: 0.4, sharp: 1 }), lino: S('lino', 1.8, 'floor', { depth: 0.002 }),
  lino2: S('lino2', 2, 'floor', { depth: 0.002, sharp: 1 }), walltile: S('walltile', 1.5, 'tile', { depth: 0.006, sharp: 1 }),
  formica: S('formica', 0.6, 'laminate', { depth: 0.001, bump: 0.5 }), ceilingtile: S('ceilingtile', 1.2, 'paper', { depth: 0.006 }),
  astroturf: S('astroturf', 2, 'turf', { depth: 0.012 }), heather: S('heather', 4, 'ground', { depth: 0.06 }),
  wettarmac: S('wettarmac', 4, 'tar', { depth: 0.01, wet: 2 }), setts: S('setts', 2, 'stone', { depth: 0.05, clip: 1, wet: 1 }),
  baize: S('baize', 0.8, 'cloth', { depth: 0.001, sheen: 0.6 }), vinyl: S('vinyl', 0.5, 'leather', { depth: 0.002 }),
  moquette: S('moquette', 0.5, 'cloth', { depth: 0.003, sheen: 0.5 }), shutter: S('shutter', 2, 'metal', { depth: 0.02, metalMap: 1, clip: 1 }),
  plywood: S('plywood', 2.4, 'wood', { depth: 0.004 }), goods: S('goods', 1.6, 'laminate', { depth: 0.04, sharp: 1 }),
  videos: S('videos', 1.1, 'laminate', { depth: 0.02, sharp: 1 }),
  // plain finishes: the vertex colour carries the hue and a shared map the grain
  paint: F('scuff', 1.2, 'paint', 0.5, { vary: 0.35, tone: 0.5, bump: 0.35, seams: [1.2, 0.9] }),
  gloss: F('scuff', 1.0, 'glaze', 0.24, { vary: 0.2, tone: 0.25, bump: 0.15, coat: 0.6 }),
  matte: F('tooth', 0.8, 'chalk', 0.88, { vary: 0.2, tone: 0.7, bump: 0.5, depth: 0.002 }),
  wax: F('scuff', 0.3, 'soft', 0.4, { vary: 0.15, tone: 0.2, bump: 0.2, sss: 1 }),
  metal: F('scuff', 0.8, 'metal', 0.4, { metal: 1, vary: 0.4, tone: 0.6, bump: 0.3, seams: [1.0, 1.0] }),
  gold: F('scuff', 0.5, 'gilt', 0.3, { metal: 1, vary: 0.25, tone: 0.4, bump: 0.2 }),
  chrome: F('scuff', 0.6, 'gilt', 0.1, { metal: 1, vary: 0.14, tone: 0.12, bump: 0.06 }),
  plastic: F('scuff', 0.5, 'laminate', 0.38, { vary: 0.2, tone: 0.2, bump: 0.12 }),
  ceramic: F('scuff', 0.5, 'tile', 0.12, { vary: 0.12, tone: 0.15, bump: 0.06, coat: 0.5 }),
  // bottles, drinks, balls and other small shiny things
  shine: F('scuff', 0.3, 'tile', 0.1, { vary: 0.06, tone: 0.05, bump: 0.03, coat: 1 }),
  carpaint: F('scuff', 2.4, 'car', 0.36, { metal: 0.2, vary: 0.1, tone: 0.1, bump: 0.03, coat: 0.7 }),
  // close-up coachwork: deeper lacquer and tinted glazing
  lacquer: F('scuff', 2.4, 'coach', 0.3, { metal: 0.25, vary: 0.06, tone: 0.04, bump: 0.015, coat: 1, lacquer: 1 }),
  carglass: { clear: 2 },
  rubber: F('tooth', 0.5, 'chalk', 0.8, { vary: 0.25, tone: 0.5, bump: 0.6, depth: 0.002 }),
  window: F('scuff', 3, 'glass', 0.07, { vary: 0.04, tone: 0, bump: 0.03, f0: 0.06 }),
  // light sources and glazing
  glass: { tex: 'glass', tile: 0, emit: 1.4, pane: 1 },
  glow: { emit: 3, unlit: 1 }, lamp: { emit: 1, lamp: 1 }, headlamp: { emit: 0.12, unlit: 1 }, pane: { emit: 1, pane: 1 },
  lit: { tex: 'labels', tile: 0, emit: 1.5, lit: 1 }, beacon: { emit: 5, beacon: 1 },
  clear: { clear: 1 }, decal: S('decals', 0, 'decal', { metalMap: 1 }), decal2: S('decals2', 0, 'decal', { metalMap: 1 }),
};

// Per kind: [imperfections, weathering, edge wear, what wear uncovers]
// wear: 0 pales, 1 bares wood, 2 bares bright metal, 3 polishes, 4 frays
export const KINDS = {
  ground: [0.2, 0.4, 0, 0], tar: [0.5, 0.6, 0.3, 0], stone: [0.3, 0.8, 0.6, 0], floor: [0.6, 0.4, 0.5, 0], plaster: [0.4, 0.6, 0.5, 0],
  roof: [0.3, 0.8, 0.4, 0], thatch: [0.1, 0.6, 0, 0], bark: [0.1, 0.5, 0, 0], wood: [0.5, 0.6, 0.6, 1], polish: [0.6, 0.3, 0.5, 1],
  paint: [0.6, 0.6, 0.6, 1], metal: [0.7, 0.7, 0.7, 2], gilt: [0.6, 0.3, 0.6, 3], glaze: [0.5, 0.3, 0.4, 0], car: [0.15, 0.2, 0.2, 2],
  chalk: [0.4, 0.6, 0.4, 0], leather: [0.6, 0.3, 0.6, 0], cloth: [0.3, 0.3, 0.4, 4], soft: [0.3, 0.1, 0, 0], glass: [0.15, 0.2, 0, 0],
  scan: [0.4, 0.4, 0, 0], label: [0.3, 0.25, 0, 0], decal: [0, 0, 0, 0],
  trim: [0.1, 0.05, 0, 0], coach: [0.12, 0.04, 0, 0],
  paper: [0.3, 0.5, 0.3, 0], tile: [0.6, 0.5, 0.4, 0], laminate: [0.6, 0.3, 0.5, 1], turf: [0.2, 0.3, 0, 0],
};

// Surfaces each owner added (tests/trainspotting/art/more.py).
Object.assign(SURF, north, south, lead);
export const isDecal = m => SURF[m]?.kind === 'decal';
