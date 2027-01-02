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
    layers: { base: 'grass', alt: 'turf', rock: 'rock_grey', path: 'dirt_path', shore: 'gravel', snow: 'snow', scree: grey('gravel', [0.2, 0.19, 0.17], { sizeM: 5 }), floor: 'forest_floor' },
    rules: { rockSlopeDeg: [34, 46], screeSlopeDeg: [27, 36], altAmount: 0.45, macro: 1, snowLineM: 900, treeLineM: 750, dryTint: [1.25, 1.08, 0.8] },
    cover: 0.55, canopyColor: [0.035, 0.055, 0.02],
    trees: [
      { ids: { oak: 3, beech: 3, birch: 1 }, perHa: 110, scale: [0.75, 1.25], where: 'forest' },
      { ids: { spruce: 3, pine: 1 }, perHa: 90, scale: [0.8, 1.3], where: 'forest', cluster: 0.8 },
      { ids: { oak: 2, birch: 1 }, perHa: 2.5, scale: [0.9, 1.3], where: 'open' },
    ],
    small: [
      { ids: { bush: 3, hazel: 2 }, perHa: 160, scale: [0.7, 1.4], where: 'edge' },
      { ids: { fern: 1 }, perHa: 900, scale: [0.7, 1.4], where: 'forest', cluster: 0.7 },
      { ids: { flowers_mixed: 1 }, perHa: 500, scale: [0.8, 1.3], where: 'open', cluster: 0.9 },
      { ids: { boulder: 1 }, perHa: 6, scale: [0.5, 1.6], where: 'any', align: 0.5, sink: 0.25, cluster: 0.6 },
    ],
    grass: { density: 1, heightM: 0.38, color: [0.075, 0.115, 0.028], dryColor: [0.2, 0.17, 0.07], dry: 0.25, flowers: 0.3 },
  },
  desert: {
    shape: 'canyon', far: 'mesa', sky: 'desert',
    layers: { base: 'sand_dune', alt: 'soil_dry', rock: 'rock_layered', path: grey('soil_dry', [0.36, 0.24, 0.16]), shore: 'soil_dry', snow: 'snow', scree: 'scree', floor: 'soil_dry' },
    rules: { rockSlopeDeg: [36, 48], screeSlopeDeg: [22, 32], altAmount: 0.5, macro: 1, strata: 1, strataM: 9, dryTint: [1.08, 1.0, 0.95] },
    cover: 0.05, canopyColor: [0.08, 0.08, 0.05],
    trees: [{ ids: { juniper: 2, saguaro: 1 }, perHa: 3, scale: [0.7, 1.3], where: 'any', slopeDeg: [0, 22] }],
    small: [
      { ids: { sage: 3, grass_tuft: 2 }, perHa: 120, scale: [0.6, 1.4], where: 'any', slopeDeg: [0, 28], cluster: 0.6 },
      { ids: { boulder: 3, rock_slab: 1 }, perHa: 40, scale: [0.4, 2.2], where: 'any', align: 0.6, sink: 0.3, cluster: 0.7, slopeDeg: [0, 40] },
    ],
    rockTint: [0.3, 0.16, 0.1],
    grass: { density: 0.12, heightM: 0.3, color: [0.16, 0.14, 0.07], dryColor: [0.3, 0.24, 0.13], dry: 0.8, flowers: 0, clump: 1 },
  },
  coast: {
    shape: 'coast', far: 'coast', sky: 'earth',
    layers: { base: grey('grass', [0.085, 0.105, 0.035]), alt: 'turf', rock: 'rock_coastal', path: 'dirt_path', shore: 'sand', snow: 'snow', scree: 'shingle', floor: 'forest_floor' },
    rules: { rockSlopeDeg: [33, 45], screeSlopeDeg: [28, 38], altAmount: 0.5, macro: 1, shoreM: 5, strata: 0.35, strataM: 5, dryTint: [1.25, 1.1, 0.8] },
    cover: 0.15, canopyColor: [0.03, 0.05, 0.025],
    trees: [{ ids: { spruce: 2, pine: 2 }, perHa: 80, scale: [0.7, 1.2], where: 'forest' }],
    small: [
      { ids: { bush: 2, gorse: 1 }, perHa: 60, scale: [0.6, 1.3], where: 'open', cluster: 0.8 },
      { ids: { boulder: 2, rock_slab: 1 }, perHa: 30, scale: [0.5, 2.5], where: 'shore', align: 0.5, sink: 0.3, cluster: 0.8 },
      { ids: { boulder: 1 }, perHa: 5, scale: [0.5, 1.5], where: 'any', align: 0.5, sink: 0.3 },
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
  glacier: derive('temperate', { shape: 'glacier', far: 'alpine', sky: 'arctic', cover: 0, trees: [], small: [], layers: { base: 'snow', alt: 'snow', floor: 'snow', path: 'snow', shore: 'gravel' }, rules: { rockSlopeDeg: [40, 52], snowLineM: -1000 }, grass: false }),
  mars: derive('desert', { sky: 'mars', trees: [], small: [{ ids: { boulder: 3, rock_slab: 1 }, perHa: 60, scale: [0.3, 2], where: 'any', align: 0.6, sink: 0.3, cluster: 0.6 }], layers: { base: grey('sand_dune', [0.3, 0.14, 0.07]), rock: grey('rock_layered', [0.24, 0.12, 0.07]) }, rockTint: [0.2, 0.11, 0.07], grass: false }),
  volcanic: derive('desert', { shape: 'mountains', trees: [], small: [{ ids: { boulder: 1 }, perHa: 40, scale: [0.4, 2], where: 'any', sink: 0.3 }], layers: { base: grey('gravel', [0.06, 0.055, 0.05]), alt: grey('soil_dry', [0.08, 0.07, 0.065]), rock: grey('rock_dark', [0.06, 0.055, 0.055]), scree: grey('scree', [0.07, 0.065, 0.06]) }, rules: { strata: 0 }, rockTint: [0.06, 0.06, 0.06], grass: false }),
  wasteland: derive('desert', { shape: 'badlands', trees: [], layers: { base: grey('soil_dry', [0.2, 0.16, 0.12]), alt: grey('gravel', [0.16, 0.14, 0.12]), rock: 'rock_grey', scree: 'gravel' }, rules: { strata: 0.3 }, rockTint: [0.18, 0.17, 0.15] }),
  alien: derive('temperate', { sky: 'alien_teal', layers: { base: grey('grass', [0.06, 0.1, 0.1]), alt: grey('turf', [0.12, 0.07, 0.12]) }, canopyColor: [0.05, 0.08, 0.12], grass: { color: [0.05, 0.12, 0.12], dryColor: [0.18, 0.08, 0.16] } }),
});

export const biomeOf = id => BIOMES[id] || BIOMES.temperate;
