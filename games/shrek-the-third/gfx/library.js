// Per-material surface behaviour for the shared library. Pure data.
// k: kind. d: relief depth in metres. n: normal strength. m: metalness. w: edge wear. sss, sheen, coat.
// glow: self illumination. keep: how much of the pattern survives a tint (0 recolour .. 1 multiply).
// gild: gold threads in the pattern turn metallic and resist tinting. macro: large-scale variation.

export const KINDS = { stone: 0, metal: 1, wood: 2, cloth: 3, ground: 4, glass: 5, polish: 6, foliage: 7, soft: 8, paint: 9 };

const M = (k, d, o = {}) => ({ k, d, n: 1, m: 0, w: k === 'ground' || k === 'cloth' || k === 'foliage' || k === 'glass' || k === 'soft' ? 0 : 1, sss: 0, sheen: 0, coat: 0, glow: 0, keep: 0.15, gild: 0, macro: 1, ...o });

export const LIB = {
  cobble: M('stone', 0.06), flagstone: M('stone', 0.035), castle_stone: M('stone', 0.06), castle_stone_mossy: M('stone', 0.07, { keep: 0.6 }), stone_rough: M('stone', 0.08),
  marble: M('polish', 0.003, { n: 0.5, w: 0.5, sss: 0.15 }), marble_check: M('polish', 0.006, { n: 0.6, w: 0.5, keep: 0.8 }),
  brick: M('stone', 0.035), plaster: M('paint', 0.008, { keep: 0 }), stucco: M('paint', 0.012, { keep: 0 }), plaster_cracked: M('stone', 0.02, { keep: 0.2 }),
  timber: M('wood', 0.02), planks: M('wood', 0.02), planks_worn: M('wood', 0.025), deck: M('wood', 0.015), parquet: M('wood', 0.005, { w: 0.6, n: 0.7 }),
  wood_carved: M('wood', 0.03), wood_painted: M('paint', 0.015, { keep: 0, w: 1.2 }), bark: M('wood', 0.05, { w: 0, bark: 1 }),
  thatch: M('ground', 0.07, { carve: 1, n: 1.2 }), roof_tile: M('stone', 0.07), roof_slate: M('stone', 0.04), shingles: M('wood', 0.05),
  grass: M('ground', 0.04, { keep: 0.3 }), meadow: M('ground', 0.04, { keep: 0.7 }), dirt: M('ground', 0.04), mud: M('ground', 0.04), forest_floor: M('ground', 0.05, { keep: 0.5 }),
  sand: M('ground', 0.025), sand_wet: M('ground', 0.015), gravel: M('ground', 0.04), rock: M('stone', 0.14, { w: 0.3, tri: 1 }), cliff: M('stone', 0.3, { w: 0.2, tri: 1 }),
  moss: M('ground', 0.04, { sheen: 0.4, carve: 1 }), leaves: M('foliage', 0.06, { sss: 0.6, carve: 1, keep: 0.3 }), hay: M('ground', 0.04, { carve: 1 }),
  iron: M('metal', 0.004, { m: 0.85, n: 0.8, keep: 0.3 }), steel: M('metal', 0, { m: 1, n: 0.4, keep: 0.2 }), gold: M('metal', 0, { m: 1, n: 0.4, keep: 0.2 }),
  brass: M('metal', 0, { m: 1, n: 0.5, keep: 0.2 }), copper: M('metal', 0, { m: 1, n: 0.5, keep: 0.2 }), chainmail: M('metal', 0.006, { m: 0.9, w: 0 }),
  linen: M('cloth', 0.003, { sheen: 0.5, keep: 0, sss: 0.15 }), velvet: M('cloth', 0, { sheen: 1.4, keep: 0 }), brocade: M('cloth', 0.004, { sheen: 0.7, gild: 1, keep: 0 }),
  carpet_royal: M('cloth', 0.006, { sheen: 0.5, keep: 0.5 }), tapestry: M('cloth', 0.003, { sheen: 0.4, keep: 1, macro: 0.3 }), canvas: M('cloth', 0.004, { sheen: 0.3, keep: 0.1, sss: 0.2 }),
  sail: M('cloth', 0.01, { sheen: 0.3, keep: 0, sss: 0.5 }), rope: M('cloth', 0.01, { sheen: 0.2 }), leather: M('wood', 0.003, { keep: 0.1, w: 0.8 }), wicker: M('wood', 0.012, { w: 0.3 }),
  parchment: M('soft', 0, { sss: 0.4, keep: 0.2 }), wallpaper: M('paint', 0.002, { w: 0.3, keep: 0.3 }), gingerbread: M('soft', 0.006, { sss: 0.3, keep: 0.3 }),
  icing: M('soft', 0, { sss: 0.6, keep: 0, coat: 0.3 }), wax: M('soft', 0, { sss: 1, keep: 0 }), ceramic: M('polish', 0, { keep: 0, coat: 0.6, w: 0.4 }),
  glass: M('glass', 0, { opacity: 0.28, n: 0.3, keep: 0 }), stained_glass: M('glass', 0.006, { glow: 1.6, keep: 1, macro: 0 }), mirror: M('glass', 0, { m: 1, n: 0.1, keep: 0 }),
  water: M('glass', 0, { opacity: 0.8, water: 1, keep: 0 }), emissive: M('soft', 0, { glow: 3, keep: 0, macro: 0 }),
  // additions
  wood_fine: M('wood', 0.004, { n: 0.7 }), wood_light: M('wood', 0.006, { n: 0.8 }), wood_panel: M('wood', 0.03), bark_birch: M('wood', 0.015, { w: 0, bark: 1, keep: 0.6 }),
  autumn_leaves: M('ground', 0.05, { keep: 0.6 }), stone_trim: M('stone', 0.03), terracotta: M('stone', 0.012), gingham: M('cloth', 0.002, { sheen: 0.4, keep: 0.6 }),
  books: M('wood', 0.05, { keep: 1, w: 0, macro: 0.3 }), window: M('glass', 0.005, { glow: 1.2, keep: 0.2, macro: 0, lamp: 1 }), ash: M('ground', 0.04), snow: M('ground', 0.04, { sss: 0.5 }),
};
export const EXTRA_MATERIALS = ['wood_fine', 'wood_light', 'wood_panel', 'bark_birch', 'autumn_leaves', 'stone_trim', 'terracotta', 'gingham', 'books', 'window', 'ash', 'snow'];

// Friendly fallbacks, including the SURFACES names used by colliders.
export const ALIASES = { stone: 'castle_stone', wood: 'planks', metal: 'iron', carpet: 'carpet_royal', flesh: 'wax', cloth: 'linen', fabric: 'linen', leaf: 'leaves', foliage: 'leaves',
  tile: 'roof_tile', roof: 'roof_tile', slate: 'roof_slate', straw: 'hay', paper: 'parchment', concrete: 'stone_rough', soil: 'dirt', earth: 'dirt', forest: 'forest_floor', floor: 'flagstone',
  wall: 'castle_stone', gold_leaf: 'gold', bronze: 'brass', silver: 'steel', chrome: 'steel', porcelain: 'ceramic', clay: 'terracotta', pottery: 'ceramic', paint: 'wood_painted', glow: 'emissive', light: 'emissive', default: 'plaster' };

export const resolveId = id => (LIB[id] ? id : ALIASES[id] || null);
export const carves = m => m.d >= 0.02 && (m.carve || (m.k !== 'ground' && m.k !== 'cloth'));

// Defaults for R.shade kinds.
export const SHADE = {
  default: { rim: 0.25, sss: 0, sheen: 0, fill: 0, k: 0 },
  stone: { rim: 0.2, sss: 0, sheen: 0, fill: 0, k: 0, wear: 0.4, grime: 0.3 },
  wood: { rim: 0.2, sss: 0, sheen: 0, fill: 0, k: 2, wear: 0.4, grime: 0.3 },
  metal: { rim: 0.3, sss: 0, sheen: 0, fill: 0.1, k: 1, wear: 0.4, grime: 0.2 },
  ground: { rim: 0, sss: 0, sheen: 0, fill: 0, k: 4 },
  cloth: { rim: 0.8, sss: 0.15, sheen: 0.7, fill: 1, k: 3, sssC: [1, 0.9, 0.85] },
  skin: { rim: 0.9, sss: 1, sheen: 0.15, fill: 1, k: 8, sssC: [1, 0.42, 0.28], skin: 1 },
  fur: { rim: 1.2, sss: 0.35, sheen: 1.1, fill: 1, k: 3, sssC: [1, 0.8, 0.65] },
  hair: { rim: 1.1, sss: 0.3, sheen: 0.8, fill: 1, k: 3, sssC: [1, 0.75, 0.6], hair: 1 },
  foliage: { rim: 0.3, sss: 0.8, sheen: 0.1, fill: 0, k: 7, sssC: [1.05, 1.15, 0.55], wind: 1 },
  food: { rim: 0.5, sss: 0.5, sheen: 0.1, fill: 0.4, k: 8, sssC: [1, 0.6, 0.4] },
  wax: { rim: 0.5, sss: 1, sheen: 0, fill: 0.3, k: 8, sssC: [1, 0.65, 0.4] },
  eye: { rim: 0.2, sss: 0.2, sheen: 0, fill: 1, k: 5, sssC: [1, 0.6, 0.5] },
  character: { rim: 0.9, sss: 0.4, sheen: 0.4, fill: 1, k: 3, sssC: [1, 0.6, 0.45] },
};
