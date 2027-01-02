// Biome table: ground layers, placement rules, vegetation and grass.
// Layer slots: base, alt (patchy variation), rock (steep), path, shore, snow, scree (talus and sediment), floor (under canopy).
// A layer is 'id' or { id, tint, color (target mean albedo), sizeM, rough }.

export const SLOTS = ['base', 'alt', 'rock', 'path', 'shore', 'snow', 'scree', 'floor'];

// Stand-in colours when a texture is missing.
export const GROUND_FALLBACK = {
  grass: [[0.075, 0.105, 0.03], 'grass'], turf: [[0.11, 0.115, 0.05], 'grass'], grass_dry: [[0.2, 0.16, 0.08], 'grass'], forest_floor: [[0.1, 0.075, 0.04], 'leaves'],
  dirt_path: [[0.2, 0.155, 0.11], 'dirt'], soil: [[0.14, 0.1, 0.07], 'dirt'], soil_dry: [[0.3, 0.17, 0.1], 'dirt'], mud: [[0.08, 0.06, 0.045], 'mud'],
  rock_grey: [[0.2, 0.185, 0.165], 'rock'], rock_mossy: [[0.12, 0.125, 0.09], 'rock'], rock_layered: [[0.3, 0.15, 0.085], 'rock'], rock_sandstone: [[0.28, 0.15, 0.09], 'rock'],
  rock_coastal: [[0.17, 0.16, 0.15], 'rock'], rock_dark: [[0.14, 0.135, 0.125], 'rock'], gravel: [[0.17, 0.155, 0.13], 'gravel'], scree: [[0.22, 0.18, 0.14], 'gravel'],
  shingle: [[0.26, 0.23, 0.19], 'gravel'], sand: [[0.42, 0.36, 0.27], 'sand'], sand_dune: [[0.36, 0.19, 0.1], 'sand'], snow: [[0.78, 0.8, 0.84], 'snow'], ice: [[0.4, 0.55, 0.65], 'ice'], moss: [[0.07, 0.1, 0.03], 'grass'],
};

const grey = (id, color, o = {}) => ({ id, color, ...o });

export const BIOMES = {
  temperate: {
    shape: 'hills', far: 'mountains', sky: 'earth',
    layers: { base: 'grass', alt: 'turf', rock: grey('rock_grey', [0.24, 0.235, 0.225]), path: grey('dirt_path', [0.17, 0.135, 0.1]), shore: 'gravel', snow: 'snow', scree: grey('gravel', [0.2, 0.19, 0.17], { sizeM: 5 }), floor: 'forest_floor' },
    rules: { rockSlopeDeg: [34, 46], screeSlopeDeg: [27, 36], altAmount: 0.45, macro: 1, snowLineM: 900, treeLineM: 750, dryTint: [1.2, 1.06, 0.85], ledgeCover: 0.6, scrub: 0.1, scrubM: 80 },
    cover: 0.55, canopyColor: [0.04, 0.058, 0.024], aerial: ['cliff_granite', 'ground_aerial'],
    trees: [
      { ids: { oak: 3, beech: 3, birch: 1 }, perHa: 110, scale: [0.7, 1.25], where: 'forest', slopeDeg: [0, 42] },
      { ids: { spruce: 3, pine: 2 }, perHa: 130, scale: [0.75, 1.35], where: 'forest', cluster: 0.7, slopeDeg: [0, 46] },
      { ids: { beech: 2, birch: 2, oak: 1, spruce: 1 }, perHa: 70, scale: [0.35, 0.6], where: 'edge', rangeM: 300, cluster: 0.5, clusterM: 30 },   // young growth along the margin
      { ids: { oak: 2, birch: 1 }, perHa: 2, scale: [0.9, 1.3], where: 'open' },
      { ids: { outcrop: 1 }, perHa: 0.4, scale: [0.4, 1.0], where: 'any', slopeDeg: [4, 35], sink: 0.35, rangeM: 600, optional: true },
    ],
    small: [
      { ids: { bush: 3, hazel: 1.5 }, perHa: 420, scale: [0.6, 1.4], where: 'edge', cluster: 0.4, rangeM: 160 },
      { ids: { bush: 2, hazel: 1 }, perHa: 120, scale: [0.6, 1.2], where: 'under', cluster: 0.6 },
      { ids: { bush: 1 }, perHa: 12, scale: [0.5, 1.1], where: 'open', cluster: 0.7 },
      { ids: { fern: 1 }, perHa: 1200, scale: [0.7, 1.4], where: 'under', cluster: 0.7 },
      { ids: { flowers_mixed: 1 }, perHa: 500, scale: [0.6, 1.0], where: 'open', cluster: 0.9, clusterM: 14 },
      { ids: { grass_tuft: 1 }, perHa: 2500, scale: [0.6, 1.1], where: 'open', cluster: 0.5, clusterM: 12, optional: true },
      { ids: { herb: 1 }, perHa: 500, scale: [0.6, 1.2], where: 'open', cluster: 0.85, clusterM: 10, optional: true },
      { ids: { boulder: 3, rock_slab: 1 }, perHa: 10, scale: [0.4, 1.6], skew: 1.6, where: 'any', align: 0.5, sink: 0.25, cluster: 0.6 },
      { ids: { pebbles: 1 }, perHa: 150, scale: [0.6, 1.8], where: 'any', align: 0.7, sink: 0.2, cluster: 0.8, optional: true },
      { ids: { log: 1, stump: 1 }, perHa: 12, scale: [0.7, 1.3], where: 'under', align: 0.8, optional: true },
    ],
    grass: { density: 1, heightM: 0.38, color: [0.075, 0.11, 0.032], dryColor: [0.19, 0.165, 0.075], dry: 0.25, flowers: 0.3 },
  },
  desert: {
    shape: 'canyon', far: 'mesa', sky: 'desert',
    layers: { base: grey('sand_dune', [0.33, 0.2, 0.125]), alt: grey('soil_dry', [0.26, 0.17, 0.115]), rock: grey('rock_layered', [0.33, 0.165, 0.1]), path: grey('soil_dry', [0.36, 0.24, 0.16]), shore: 'soil_dry', snow: 'snow', scree: grey('scree', [0.25, 0.15, 0.1], { sizeM: 4 }), floor: grey('soil_dry', [0.2, 0.14, 0.09]) },
    rules: { rockSlopeDeg: [31, 42], screeSlopeDeg: [24, 34], flowScree: 0.3, altAmount: 0.5, macro: 1, strata: 1, strataM: 11, dryTint: [1.08, 1.0, 0.95], cragM: 2.0, cragScaleM: 18, ledgeCover: 0.35, scrub: 0.4, scrubM: 90, scrubColor: [0.06, 0.068, 0.035] },
    cover: 0.3, canopyK: 0.5, canopyColor: [0.05, 0.06, 0.035], aerial: ['cliff_sandstone', 'sand_aerial'],
    trees: [
      { ids: { juniper: 3, pinyon: 2 }, perHa: 60, scale: [0.6, 1.5], where: 'forest', slopeDeg: [0, 38], cluster: 0.3 },
      { ids: { juniper: 3, pinyon: 1 }, perHa: 6, scale: [0.5, 1.3], where: 'open', slopeDeg: [0, 34], cluster: 0.4 },
      { ids: { outcrop: 1 }, perHa: 0.8, scale: [0.4, 1.3], skew: 1.5, where: 'any', slopeDeg: [0, 25], sink: 0.3, rangeM: 600, cluster: 0.5, optional: true },
    ],
    small: [
      { ids: { sage: 3, scrub: 2 }, perHa: 450, scale: [0.5, 1.6], skew: 1.4, where: 'any', slopeDeg: [0, 36], cluster: 0.5, clusterM: 25, rangeM: 160 },
      { ids: { grass_tuft: 1 }, perHa: 1200, scale: [0.5, 1.1], skew: 1.4, where: 'any', slopeDeg: [0, 30], cluster: 0.7, clusterM: 14 },
      { ids: { boulder: 3, rock_slab: 1 }, perHa: 60, scale: [0.3, 2.4], skew: 2, where: 'any', align: 0.6, sink: 0.25, cluster: 0.7, slopeDeg: [0, 40] },
      { ids: { pebbles: 1 }, perHa: 700, scale: [0.4, 1.6], skew: 2, where: 'any', align: 0.7, sink: 0.3, cluster: 0.9, rangeM: 50, optional: true },
    ],
    rockTint: [0.3, 0.16, 0.1],
    grass: { density: 0.12, heightM: 0.28, color: [0.13, 0.13, 0.06], dryColor: [0.26, 0.21, 0.11], dry: 0.7, flowers: 0, clump: 1, override: true, underlay: 0 },
  },
  coast: {
    shape: 'coast', far: 'coast', sky: 'earth',
    layers: { base: grey('grass', [0.085, 0.105, 0.038]), alt: 'turf', rock: 'rock_coastal', path: 'dirt_path', shore: 'sand', snow: 'snow', scree: grey('gravel', [0.17, 0.16, 0.14], { sizeM: 5 }), floor: 'forest_floor' },
    rules: { rockSlopeDeg: [36, 48], screeSlopeDeg: [31, 40], flowScree: 0, altAmount: 0.4, macro: 1, shoreM: 3.6, strata: 0.25, strataM: 5, dryTint: [1.2, 1.08, 0.85], cragM: 2.0, cragScaleM: 12, ledgeCover: 0.5, scrub: 0.3, scrubM: 80 },
    cover: 0.15, canopyColor: [0.03, 0.05, 0.025], aerial: ['cliff_coast', 'ground_aerial'],
    moss: 0,
    trees: [
      { ids: { cypress: 3, pine: 1 }, perHa: 110, scale: [0.7, 1.3], where: 'forest', slopeDeg: [0, 44] },
      { ids: { outcrop: 1 }, perHa: 3, scale: [0.6, 1.8], where: 'shore', aboveWaterM: -3, sink: 0.25, rangeM: 700, cluster: 0.6, optional: true },
      { ids: { outcrop: 1 }, perHa: 0.5, scale: [0.5, 1.2], where: 'any', slopeDeg: [15, 40], sink: 0.4, rangeM: 600, optional: true },
    ],
    small: [
      { ids: { gorse: 1 }, perHa: 300, scale: [0.6, 1.5], where: 'open', cluster: 0.7, rangeM: 160, slopeDeg: [0, 45] },
      { ids: { grass_tuft: 1 }, perHa: 900, scale: [0.6, 1.1], where: 'shore', aboveWaterM: 2.2, cluster: 0.8, optional: true },
      { ids: { boulder: 2, rock_slab: 1 }, perHa: 80, scale: [0.4, 2.6], skew: 1.8, where: 'shore', align: 0.5, sink: 0.3, cluster: 0.8 },
      { ids: { boulder: 1 }, perHa: 8, scale: [0.5, 1.8], where: 'any', align: 0.5, sink: 0.3 },
    ],
    rockTint: [0.16, 0.155, 0.145],
    grass: { density: 0.9, heightM: 0.32, color: [0.09, 0.115, 0.035], dryColor: [0.24, 0.2, 0.1], dry: 0.4, flowers: 0.15 },
  },
};

// The remaining biomes derive from the three above until their own sets land.
const derive = (from, o) => ({ ...BIOMES[from], ...o, layers: { ...BIOMES[from].layers, ...(o.layers || {}) }, rules: { ...BIOMES[from].rules, ...(o.rules || {}) }, grass: o.grass === false ? false : { ...BIOMES[from].grass, ...(o.grass || {}) } });
Object.assign(BIOMES, {
  meadow: derive('temperate', { cover: 0.12, shape: 'plains', grass: { heightM: 0.5, flowers: 0.8 } }),
  boreal: derive('temperate', { cover: 0.75, trees: [{ ids: { spruce: 4, pine: 2, birch: 1 }, perHa: 200, scale: [0.8, 1.3], where: 'forest' }], canopyColor: [0.025, 0.045, 0.025], grass: { density: 0.6, color: [0.07, 0.09, 0.03] } }),
  autumn: derive('temperate', { season: 'autumn', layers: { base: grey('grass', [0.12, 0.11, 0.04]) }, canopyColor: [0.16, 0.07, 0.02], grass: { color: [0.12, 0.11, 0.04], dry: 0.6, flowers: 0 } }),
  jungle: derive('temperate', { cover: 0.95, layers: { base: grey('grass', [0.05, 0.1, 0.025]), rock: 'rock_mossy' }, canopyColor: [0.03, 0.06, 0.015], grass: { color: [0.05, 0.11, 0.025], dry: 0.05 } }),
  savanna: derive('temperate', { cover: 0.06, layers: { base: grey('turf', [0.22, 0.17, 0.08]), alt: 'soil_dry' }, trees: [{ ids: { oak: 1 }, perHa: 4, scale: [0.6, 1], where: 'any' }], grass: { heightM: 0.6, color: [0.2, 0.16, 0.07], dryColor: [0.32, 0.25, 0.12], dry: 0.8, flowers: 0 } }),
  swamp: derive('temperate', { shape: 'plains', cover: 0.5, layers: { alt: grey('forest_floor', [0.07, 0.06, 0.04]), shore: grey('dirt_path', [0.08, 0.065, 0.05]) }, rules: { moisture: 0.9 } }),
  tundra: derive('temperate', { cover: 0.03, layers: { base: grey('turf', [0.13, 0.11, 0.06]) }, grass: { density: 0.5, heightM: 0.18, color: [0.13, 0.11, 0.05], dry: 0.6, flowers: 0 } }),
  alpine: derive('temperate', { shape: 'alpine', far: 'alpine', cover: 0.35, rules: { snowLineM: 500, treeLineM: 350, rockSlopeDeg: [30, 42] }, trees: [{ ids: { spruce: 3, pine: 1 }, perHa: 150, scale: [0.8, 1.3], where: 'forest' }] }),
  glacier: derive('temperate', { shape: 'glacier', far: 'alpine', sky: 'arctic', cover: 0, trees: [], small: [], layers: { base: 'snow', alt: 'snow', floor: 'snow', path: 'snow', shore: 'gravel' }, rules: { rockSlopeDeg: [40, 52], snowLineM: -1000, ledgeCover: 0, scrub: 0 }, grass: false }),
  mars: derive('desert', { sky: 'mars', trees: [], cover: 0, rules: { ledgeCover: 0, scrub: 0 }, small: [{ ids: { boulder: 3, rock_slab: 1 }, perHa: 60, scale: [0.3, 2], where: 'any', align: 0.6, sink: 0.3, cluster: 0.6 }], layers: { base: grey('sand_dune', [0.3, 0.14, 0.07]), rock: grey('rock_layered', [0.24, 0.12, 0.07]) }, rockTint: [0.2, 0.11, 0.07], grass: false }),
  volcanic: derive('desert', { shape: 'mountains', trees: [], cover: 0, aerial: ['cliff_coast', 'ground_aerial'], small: [{ ids: { boulder: 1 }, perHa: 40, scale: [0.4, 2], where: 'any', sink: 0.3 }], layers: { base: grey('gravel', [0.06, 0.055, 0.05]), alt: grey('soil_dry', [0.08, 0.07, 0.065]), rock: grey('rock_dark', [0.06, 0.055, 0.055]), scree: grey('scree', [0.07, 0.065, 0.06]) }, rules: { strata: 0, ledgeCover: 0, scrub: 0 }, rockTint: [0.06, 0.06, 0.06], grass: false }),
  wasteland: derive('desert', { shape: 'badlands', trees: [], cover: 0, aerial: ['cliff_granite', 'ground_aerial'], layers: { base: grey('soil_dry', [0.2, 0.16, 0.12]), alt: grey('gravel', [0.16, 0.14, 0.12]), rock: 'rock_grey', scree: 'gravel' }, rules: { strata: 0.3, scrub: 0.1 }, rockTint: [0.18, 0.17, 0.15] }),
  alien: derive('temperate', { sky: 'alien_teal', layers: { base: grey('grass', [0.06, 0.1, 0.1]), alt: grey('turf', [0.12, 0.07, 0.12]) }, canopyColor: [0.05, 0.08, 0.12], grass: { color: [0.05, 0.12, 0.12], dryColor: [0.18, 0.08, 0.16] } }),
});

export const biomeOf = id => BIOMES[id] || BIOMES.temperate;
