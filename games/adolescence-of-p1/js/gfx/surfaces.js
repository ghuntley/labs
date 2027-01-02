// The table of surfaces. Kept free of three.js so that tests can read it.
// tex, metres per tile; n neutral (tintable); r roughness scale; m metal; k normal strength;
// d depth of the relief in metres; w how it ages; seam [width, height] of panel joints in metres; sss light passing through.
const D = (tex, size, o = {}) => ({ tex, size, n: 0, r: 1, m: 0, k: 1, mode: '', d: 0, w: 'stone', seam: null, sss: 0, ...o });

// How each family ages: [imperfection, grime, edge wear, wear colour or null to lighten, wear metal]
export const AGE = {
  stone: { imp: 0.5, grime: 1, wear: 0.6, col: [1.18, 1.15, 1.12], metal: 0, rough: 0.9 },
  paint: { imp: 0.7, grime: 0.7, wear: 0.8, col: [0.36, 0.34, 0.31], metal: 0, rough: 0.85 },
  wood: { imp: 0.8, grime: 0.5, wear: 0.9, col: [1.5, 1.3, 1.1], metal: 0, rough: 0.6 },
  metal: { imp: 1, grime: 0.8, wear: 1, col: [0.75, 0.75, 0.78], metal: 1, rough: 0.3 },
  cloth: { imp: 0.3, grime: 0.5, wear: 0.4, col: [1.2, 1.2, 1.2], metal: 0, rough: 1 },
  tile: { imp: 1, grime: 0.5, wear: 0.6, col: [1.15, 1.12, 1.08], metal: 0, rough: 0.7 },
  earth: { imp: 0.2, grime: 0.3, wear: 0, col: [1, 1, 1], metal: 0, rough: 1 },
};

export const MATS = {
  asphalt: D('asphalt', 4, { n: 1, mode: 'wet', d: 0.007, k: 0.8 }), paving: D('paving', 3, { mode: 'wet', d: 0.022 }),
  cfloor: D('cfloor', 4, { n: 1, mode: 'floor', d: 0.006, seam: [3, 3] }), polish: D('polish', 4, { n: 1, r: 0.5, mode: 'floor', d: 0.004, seam: [4, 4], w: 'tile' }),
  raised: D('raised', 1.22, { r: 0.8, mode: 'floor', d: 0.008, w: 'tile' }), terrazzo: D('terrazzo', 2, { n: 1, r: 0.5, k: 0.5, mode: 'floor', d: 0.004, w: 'tile' }), lino: D('lino', 2.5, { r: 0.7, mode: 'floor', d: 0.003, w: 'tile' }),
  planks: D('planks', 2.5, { r: 0.8, mode: 'floor', d: 0.01, w: 'wood' }), deck: D('deck', 2.5, { d: 0.015, w: 'wood' }), tiles: D('tiles', 1.6, { n: 1, r: 0.6, d: 0.008, w: 'tile' }), dtiles: D('dtiles', 2.4, { mode: 'floor', d: 0.01, w: 'tile' }),
  carpet: D('carpet', 2.5, { n: 1, d: 0.008, w: 'cloth' }), ceiling: D('ceiling', 3, { n: 1, d: 0.012, w: 'paint' }), acoustic: D('acoustic', 1.22, { d: 0.012, w: 'paint' }),
  concrete: D('concrete', 3, { n: 1, d: 0.012, seam: [2.4, 1.2] }), block: D('block', 1.6, { n: 1, d: 0.014, w: 'paint' }), brick: D('brick', 2.2, { d: 0.022 }), ybrick: D('ybrick', 2.5, { d: 0.022 }),
  plaster: D('plaster', 3, { n: 1, k: 0.7, d: 0.004, w: 'paint' }), stucco: D('stucco', 3, { n: 1, d: 0.012, w: 'paint' }),
  wood: D('wood', 1.5, { d: 0.006, w: 'wood' }), walnut: D('walnut', 1.5, { r: 0.7, d: 0.002, w: 'wood' }), oak: D('oak', 1.5, { d: 0.003, w: 'wood' }), panels: D('panels', 3, { d: 0.02, w: 'wood' }), plywood: D('plywood', 1.5, { d: 0.004, w: 'wood' }),
  metal: D('metal', 2, { n: 1, m: 0.8, r: 0.9, k: 0.6, d: 0.005, w: 'metal', seam: [1.2, 2.4] }), corr: D('corr', 2.5, { n: 1, m: 0.6, d: 0.03, w: 'metal' }), grate: D('grate', 2, { n: 1, m: 0.7, d: 0.02, w: 'metal' }),
  leather: D('leather', 1, { n: 1, r: 0.8, d: 0.004, w: 'cloth' }), fabric: D('fabric', 1, { n: 1, d: 0.004, w: 'cloth', sss: 0.6 }), cord: D('cord', 0.8, { n: 1, d: 0.005, w: 'cloth' }), wool: D('wool', 0.8, { n: 1, d: 0.005, w: 'cloth' }),
  grass: D('grass', 4, { n: 1, d: 0.04, w: 'earth', sss: 0.25 }), dry: D('dry', 4, { n: 1, d: 0.04, w: 'earth', sss: 0.2 }), leaves: D('leaves', 3, { d: 0.05, w: 'earth' }), gravel: D('gravel', 2.5, { n: 1, d: 0.04, w: 'earth' }),
  snow: D('snow', 6, { d: 0.04, w: 'earth', sss: 0.5 }), rubble: D('rubble', 3, { d: 0.06 }), bark: D('bark', 1.5, { d: 0.03, w: 'earth' }), facade: D('facade', 5, { n: 1, d: 0.04 }), ribbed: D('ribbed', 4, { n: 1, d: 0.035 }),
  // untextured: gloss and metal come per vertex
  plain: D(null, 1, { mode: 'plain' }),
  glow: D(null, 1, { mode: 'glow' }),
  glass: D(null, 1, { mode: 'glass' }),
  win: D(null, 1, { mode: 'win' }),
  water: D(null, 1, { mode: 'water' }),
  mirror: D(null, 1, { mode: 'mirror' }),
  lamps: D(null, 1, { mode: 'lamps' }),
};

// Relief this deep or deeper shapes its own outline; shallower boxes get real chamfered edges.
export const CARVED = 0.008;
export const carved = key => (MATS[key]?.d || 0) >= CARVED;
export const shaped = key => !!MATS[key] && (!!MATS[key].tex || key === 'plain');

// Decals in mat/decals.webp, four to a row.
export const DECALS = ['grime', 'stain', 'drips', 'crack', 'scuff', 'oil', 'ring', 'rust', 'peel', 'moss', 'hazard', 'arrow', 'warn', 'note', 'soot', 'leaves'];
export function decalUv(name) {
  const i = DECALS.indexOf(name); if (i < 0) throw new Error('no decal ' + name);
  const x = (i % 4) / 4, y = (i >> 2) / 4, e = 0.002; return [x + e, y + e, x + 0.25 - e, y + 0.25 - e];
}
