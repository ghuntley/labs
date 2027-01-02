// The surface library. Maps live in assets/gfx/tex; mean colours and roughness in meta.js.
//
// m      metres covered by one repeat of the maps
// kind   how the surface ages and wears (see KINDS)
// depth  metres of parallax relief
// clip   relief may break the silhouette at exposed edges
// bump   normal strength
// base   default colour of a recolourable surface
// plain  the maps only carry grain; `rough`, `vary` and `tone` set the finish
// metal  metalness where there is no metal map; metalMap reads it from the maps
// sss    light scattered under the surface; trans: light passing through thin stuff
// seam   [w, h] metres between panel joints on broad faces
// pool   how readily rain stands in puddles on it

const S = (m, kind, o = {}) => ({ m, kind, depth: 0, bump: 1, ...o });
const P = (tex, m, kind, base, rough, o = {}) => ({ tex, m, kind, base, rough, plain: 1, vary: 0.3, tone: 0.6, depth: 0, bump: 0.5, ...o });

export const SURFACES = {
  // masonry
  brick: S(1.25, 'stone', { depth: 0.028, clip: 1, bump: 1.1 }),
  brickDark: S(1.9, 'stone', { depth: 0.03, clip: 1, bump: 1.1, gain: 1.25 }),
  brickPainted: S(1.8, 'stone', { depth: 0.018, clip: 1, base: 0x77735e, worn: 0x6e3d2c }),
  stone: S(2.0, 'stone', { depth: 0.04, clip: 1, bump: 1.1 }),
  limestone: S(2.4, 'stone', { depth: 0.014, clip: 1, gain: 0.85 }),
  concrete: S(2.4, 'stone', { depth: 0.005, seam: [3.6, 2.4], seamW: 0.004 }),
  plaster: S(3.0, 'plaster', { depth: 0.0015, bump: 0.6, base: 0x8f8c7c }),
  plasterWorn: S(3.2, 'plaster', { depth: 0.006, clip: 1, gain: 0.9, tone: 0.5, bump: 0.7 }),
  // papers
  wallpaper: S(0.9, 'paper', { depth: 0.001, bump: 0.6, gain: 0.9 }),
  wallpaper2: S(1.2, 'paper', { depth: 0.001, bump: 0.8, metalMap: 1 }),
  damask: S(0.9, 'cloth', { depth: 0.002, sheen: 0.35, gain: 1.2 }),
  // wood
  wood: S(1.2, 'wood', { depth: 0.002, bump: 0.8, gain: 0.9 }),
  woodDark: S(1.2, 'polish', { depth: 0.001, bump: 0.7, gain: 1.3 }),
  woodPainted: S(1.6, 'paint', { depth: 0.007, clip: 1, base: 0x4c5446 }),
  floorboards: S(2.0, 'floor', { depth: 0.006, clip: 1, pool: 0.3 }),
  parquet: S(2.6, 'polish', { depth: 0.002, pool: 0.3 }),
  paneling: S(1.4, 'polish', { depth: 0.018, clip: 1, gain: 1.15 }),
  // tile and stone floors
  marble: S(1.6, 'glaze', { bump: 0.5, sss: 0.25, seam: [0.8, 0.8], seamW: 0.002, gain: 0.85 }),
  tile: S(1.27, 'glaze', { depth: 0.005, clip: 1, gain: 0.85, pool: 0.4 }),
  tileGreen: S(0.8, 'glaze', { depth: 0.006, clip: 1, pool: 0.4 }),
  tileWhite: S(0.8, 'glaze', { depth: 0.004, clip: 1, gain: 0.85, pool: 0.5 }),
  checker: S(1.2, 'glaze', { depth: 0.002, pool: 0.4 }),
  terrazzo: S(1.2, 'glaze', { depth: 0.001, metalMap: 1, gain: 0.85, pool: 0.4 }),
  linoleum: S(1.2, 'floor', { depth: 0.001, pool: 0.4 }),
  carpet: S(1.6, 'cloth', { depth: 0.004, sheen: 0.25 }),
  carpetWorn: S(0.9, 'cloth', { depth: 0.005, sheen: 0.2 }),
  // ground
  asphalt: S(3.0, 'tar', { depth: 0.012, bump: 0.9, pool: 1, gain: 1.3 }),
  cobble: S(1.8, 'tar', { depth: 0.035, clip: 1, bump: 0.9, pool: 0.8, gain: 1.1 }),
  paving: S(2.4, 'tar', { depth: 0.012, clip: 1, pool: 0.7 }),
  roof: S(3.0, 'roof', { depth: 0.02, clip: 1, pool: 0.2, gain: 1.2 }),
  gravel: S(2.5, 'ground', { depth: 0.03, bump: 1.2, pool: 0.3 }),
  // metal
  iron: S(1.0, 'metal', { depth: 0.002, metalMap: 1, gain: 1.6, rust: 1 }),
  steel: S(1.0, 'metal', { metalMap: 1, bump: 0.6, seam: [1.2, 1.2], seamW: 0.003 }),
  brass: S(0.6, 'gilt', { metalMap: 1, bump: 0.6, hue: [1.0, 1.05, 1.5] }),
  copper: S(0.8, 'gilt', { metalMap: 1, bump: 0.6, hue: [0.85, 1.25, 1.5] }),
  chrome: S(0.6, 'gilt', { metalMap: 1, bump: 0.3 }),
  rust: S(1.6, 'metal', { depth: 0.006, metalMap: 1, bump: 1.2, gain: 0.85 }),
  corrugated: S(1.8, 'metal', { depth: 0.025, clip: 1, metalMap: 1, rust: 0.6 }),
  painted: P('scuff', 1.2, 'enamel', 0x2e3a33, 0.42, { vary: 0.35, tone: 0.7, bump: 0.4, seam: [1.2, 0.9], seamW: 0.003 }),
  enamel: P('scuff', 0.8, 'glaze', 0xc9c4b0, 0.16, { vary: 0.12, tone: 0.25, bump: 0.12, worn: 0x1a1a1c, coat: 0.5 }),
  // soft things
  leather: S(0.5, 'leather', { depth: 0.0015, sss: 0.1, gain: 1.2 }),
  fabric: S(0.4, 'cloth', { depth: 0.001, base: 0x5c564a, sheen: 0.5, trans: 0.15 }),
  velvet: S(0.5, 'cloth', { base: 0x5e161a, sheen: 1, bump: 0.8 }),
  curtain: S(1.2, 'cloth', { depth: 0.04, base: 0x5a2a22, sheen: 0.6, trans: 0.45 }),
  paper: S(0.5, 'paper', { bump: 0.6, trans: 0.6, sss: 0.3 }),
  porcelain: S(0.5, 'glaze', { bump: 0.4, sss: 0.35, gain: 0.9 }),
  rubber: S(0.5, 'chalk', { bump: 0.8, gain: 1.8 }),
  // glass
  glass: { tex: 'scuff', m: 1.5, kind: 'glass', glass: 1, depth: 0, bump: 0.05, rough: 0.05 },
  glassFrosted: S(0.5, 'glaze', { tex: 'frosted', bump: 0.8, sss: 0.6, trans: 0.8, gain: 0.6 }),
  mirror: { tex: 'chrome', m: 1, kind: 'glass', mirror: 1, depth: 0, bump: 0.02, metal: 1, rough: 0.05 },
  // outdoors
  sand: S(2.0, 'ground', { depth: 0.012, bump: 0.7, gain: 0.8, hue: [0.95, 1.0, 1.15] }),
  rock: S(3.0, 'stone', { depth: 0.09, clip: 1, bump: 1.1 }),
  dirt: S(2.0, 'ground', { depth: 0.025, bump: 1.1, pool: 0.8 }),
  bark: S(1.2, 'bark', { depth: 0.04, clip: 1, bump: 1.2 }),
  foliage: S(1.0, 'leaf', { depth: 0.03, sss: 0.5, trans: 0.5, gain: 0.8 }),
  // the Strangers
  alienMetal: S(2.0, 'alien', { depth: 0.014, clip: 1, metalMap: 1, gain: 1.5 }),
  alienStone: S(3.0, 'stone', { depth: 0.06, clip: 1, bump: 1.2, gain: 1.4 }),
  // additions
  carpaint: P('scuff', 2.4, 'car', 0x1c2024, 0.32, { vary: 0.1, tone: 0.15, bump: 0.04, coat: 0.8, metal: 0.15 }),
  skin: P('scuff', 0.25, 'soft', 0xb89a84, 0.5, { vary: 0.15, tone: 0.3, bump: 0.2, sss: 1 }),
  wax: P('scuff', 0.3, 'soft', 0xd8ccb0, 0.4, { vary: 0.15, tone: 0.2, bump: 0.2, sss: 1, trans: 0.5 }),
  matte: P('scuff', 1.0, 'chalk', 0x777777, 0.85, { vary: 0.2, tone: 0.7, bump: 0.5 }),
  metal: P('scuff', 0.8, 'metal', 0x8a8a8a, 0.4, { vary: 0.4, tone: 0.6, bump: 0.3, metal: 1, seam: [1, 1], seamW: 0.003 }),
  window: P('scuff', 3, 'glass', 0x0a0c0c, 0.07, { vary: 0.05, tone: 0, bump: 0.03 }),
};

export const ALIASES = {
  cement: 'concrete', pavement: 'paving', sidewalk: 'paving', road: 'asphalt', tarmac: 'asphalt', tiles: 'tile',
  floor: 'floorboards', woodFloor: 'floorboards', paint: 'painted', leaves: 'foliage', grass: 'foliage', gold: 'brass',
  bronze: 'brass', cloth: 'fabric', ceramic: 'porcelain', frosted: 'glassFrosted', soil: 'dirt', mud: 'dirt',
  plasterOld: 'plasterWorn', concreteDark: 'concrete', clear: 'glass', grate: 'iron',
};

// Per kind: id in the shader, imperfections, weathering, edge wear, what wear uncovers, how much water darkens it, micro-bevel (m).
// uncovers: 0 paler, 1 bare wood, 2 bright metal, 3 polish, 4 frayed, 5 the `worn` colour
export const KINDS = {
  stone: [1, 0.3, 0.9, 0.7, 0, 0.45, 0.012],
  plaster: [2, 0.4, 0.7, 0.6, 0, 0.4, 0.008],
  paper: [3, 0.4, 0.6, 0.4, 0, 0.4, 0.004],
  wood: [4, 0.5, 0.6, 0.7, 1, 0.45, 0.006],
  polish: [5, 0.7, 0.35, 0.6, 1, 0.25, 0.006],
  paint: [6, 0.6, 0.7, 0.9, 1, 0.25, 0.006],
  floor: [7, 0.7, 0.5, 0.6, 0, 0.3, 0.006],
  glaze: [8, 0.6, 0.4, 0.5, 0, 0.12, 0.005],
  cloth: [9, 0.3, 0.4, 0.5, 4, 0.5, 0.01],
  tar: [10, 0.5, 0.7, 0.5, 0, 0.5, 0.012],
  roof: [11, 0.3, 0.9, 0.5, 0, 0.4, 0.01],
  ground: [12, 0.2, 0.5, 0, 0, 0.5, 0.02],
  metal: [13, 0.8, 0.7, 0.9, 2, 0.15, 0.005],
  gilt: [14, 0.7, 0.35, 0.8, 3, 0.05, 0.004],
  enamel: [15, 0.7, 0.6, 1.0, 2, 0.15, 0.005],
  leather: [16, 0.6, 0.35, 0.9, 0, 0.3, 0.01],
  chalk: [17, 0.4, 0.6, 0.4, 0, 0.35, 0.008],
  glass: [18, 0.5, 0.3, 0, 0, 0, 0.003],
  bark: [19, 0.1, 0.5, 0, 0, 0.45, 0.02],
  leaf: [20, 0.1, 0.2, 0, 0, 0.25, 0.02],
  alien: [21, 0.6, 0.5, 0.9, 2, 0.1, 0.008],
  car: [22, 0.3, 0.3, 0.25, 2, 0.05, 0.01],
  soft: [23, 0.2, 0.05, 0, 0, 0.1, 0.01],
};
// Names other parts may use in userData.finish.kind.
export const KIND_ALIAS = {
  brick: 'stone', concrete: 'stone', masonry: 'stone', fabric: 'cloth', velvet: 'cloth', carpet: 'cloth', skin: 'soft', flesh: 'soft',
  hair: 'cloth', foliage: 'leaf', plant: 'leaf', tile: 'glaze', ceramic: 'glaze', porcelain: 'glaze', marble: 'glaze',
  brass: 'gilt', gold: 'gilt', copper: 'gilt', chrome: 'gilt', iron: 'metal', steel: 'metal', painted: 'enamel', rubber: 'chalk',
  character: 'soft', actor: 'cloth', coat: 'cloth', wax: 'soft', none: 'none',
};
