// Ready-made exteriors. Pure data.
// trees, plants: [kind, per 100 m², extra scatter options]. crops: [kind, density, extra].
// belt: [kind, per 100 m², extra] thickening the wood away from where play happens, so views end in foliage.
export const BIOMES = {
  swamp: {
    ground: 'swamp', backdrop: 'swamp', theme: 'swamp', light: 'swamp_day',
    grass: { color: '#2a4414', tip: '#7c9a34', dry: '#8a8440', height: .5, density: 1.1, dryness: .15 },
    trees: [['swamp_tree', .5, { habitat: 'wet', scale: [.85, 1.25], spacing: 9 }], ['willow', .14, { habitat: 'land' }], ['dead_tree', .04]],
    plants: [['reeds', 26], ['cattail', 12], ['lilypads', 9], ['fern', 6, { clump: .55 }], ['tall_grass', 10, { clump: .55, variant: 0 }], ['bush', 1, { variant: 0 }], ['roots', .4], ['mushrooms', .7], ['log', .2], ['stump', .15], ['rocks', .3, { moss: .7 }]],
    far: ['swamp_tree'], moss: .6, clear: 7,
    fx: { day: ['gnats', 'dust_motes', 'falling_leaves'], night: ['fireflies'] }, shafts: 6, shaftH: 16,
  },
  forest: {
    ground: 'forest', backdrop: 'forest', theme: 'forest', light: 'forest_day',
    grass: { color: '#2f4a16', tip: '#7a9436', dry: '#8a8444', height: .4, density: 1.1, dryness: .15 },
    trees: [['redwood', .8, { spacing: 8, scale: [.7, 1.3] }], ['pine', .12, { variant: 1 }], ['sapling', .2]],
    plants: [['fern', 10, { clump: .5 }], ['bush', 1.2, { scale: [.6, 1.1] }], ['bush_flower', .4, { scale: [.6, 1] }], ['tall_grass', 5, { clump: .6, variant: 0 }], ['flowers', 2, { clump: .65, variant: 1 }], ['boulder', .35, { moss: .6 }], ['rocks', .6, { moss: .6 }], ['log', .25], ['stump', .15], ['mushrooms', .8], ['fallen_leaves', 3], ['branch', .5]],
    far: ['redwood', 'pine'], moss: .5, clear: 6,
    belt: [['redwood', .5, { spacing: 9, scale: [.7, 1.1] }], ['pine', .8, { spacing: 6, scale: [.8, 1.2] }], ['bush', 2.5, { scale: [1.6, 2.6] }]],
    fx: { day: ['dust_motes', 'falling_leaves'], night: ['fireflies'] }, shafts: 6, shaftH: 22,
  },
  woods: {
    ground: 'woods', backdrop: 'forest', theme: 'forest', light: 'forest_day',
    grass: { color: '#34501a', tip: '#86a03c', dry: '#9a9050', height: .35, density: 1.2, dryness: .15 },
    trees: [['sycamore', .36, { spacing: 11 }], ['oak', .16], ['birch', .1], ['sapling', .2]],
    plants: [['bush_red', 1.4, { clump: .4, scale: [.6, 1.1] }], ['bush', .8, { scale: [.6, 1] }], ['fern', 4, { clump: .6 }], ['bluebells', 3, { clump: .7 }], ['flowers', 1.5, { clump: .7, variant: 0 }], ['tall_grass', 3, { clump: .6, variant: 0 }], ['toadstools', .3], ['mushrooms', .6], ['rocks', .5, { moss: .5 }], ['boulder', .15, { moss: .5 }], ['log', .2], ['fallen_leaves', 2], ['clover', 3]],
    far: ['oak', 'elm'], clear: 5,
    belt: [['oak', .6, { spacing: 8, scale: [1, 1.4] }], ['elm', .5, { spacing: 7, scale: [1, 1.3] }], ['sycamore', .2, { spacing: 10 }], ['bush', 4, { scale: [1.8, 3] }], ['bush_red', 1, { scale: [1.4, 2.2] }]],
    fx: { day: ['dust_motes', 'falling_leaves', 'butterflies'], night: ['fireflies'] }, shafts: 5, shaftH: 14,
  },
  meadow: {
    ground: 'meadow', backdrop: 'hills', theme: 'meadow', light: 'meadow_day', clear: 26,
    grass: { color: '#34521a', tip: '#86a03c', dry: '#a09a50', height: .45, density: 1.2, dryness: .25 },
    trees: [['oak', .22, { clump: .5, clumpSize: 30 }], ['elm', .15, { clump: .5, clumpSize: 30 }], ['birch', .08]],
    plants: [['flowers', 9, { clump: .55 }], ['dandelions', 3, { clump: .5 }], ['tall_grass', 3, { clump: .6, variant: 1 }], ['tall_grass', 4, { clump: .55, variant: 0 }], ['clover', 4], ['bush', .6], ['bush_flower', .2], ['rocks', .3], ['boulder', .08]],
    far: ['oak', 'elm'],
    fx: { day: ['pollen', 'butterflies'], night: ['fireflies'] },
  },
  sunflowers: {
    ground: 'sunflowers', backdrop: 'hills', theme: 'meadow', light: 'meadow_day', clear: 60,
    grass: { color: '#3e5c1a', tip: '#9aac44', height: .4, density: .8 },
    crops: [['sunflowers', 1, { yaw: Math.PI * .85, scale: [.9, 1.15] }]],
    trees: [['elm', .12]], plants: [['tall_grass', 3, { variant: 1 }]],
    far: ['elm', 'oak'], fx: { day: ['pollen', 'butterflies'], night: ['fireflies'] },
  },
  farmland: {
    ground: 'farmland', backdrop: 'hills', theme: 'village', light: 'meadow_day', clear: 55, plots: 26,
    grass: { color: '#46601c', tip: '#a4ac48', dry: '#b8a458', height: .4, density: 1, dryness: .45 },
    crops: [['wheat', 1], ['corn', 1], ['cabbage', .8], ['sunflowers', 1, { yaw: Math.PI * .85 }], ['pumpkin', 1.2], ['wheat', 1]],
    trees: [['elm', .14], ['oak', .08]], plants: [['stook', .25], ['flowers', 3, { clump: .6 }], ['tall_grass', 5, { clump: .6, variant: 1 }], ['bush', .4]],
    far: ['elm'], fx: { day: ['pollen', 'butterflies'], night: ['fireflies'] },
  },
  volcanic: {
    ground: 'volcanic', backdrop: 'volcanic', theme: null, light: 'volcano', grass: null,
    trees: [['spire', .28, { scale: [.6, 1.6], clump: .4, clumpSize: 30 }], ['dead_tree', .06, { barkTint: '#504848' }]],
    plants: [['boulder', .4, { mat: 'basalt', moss: 0 }], ['rocks', 1.2, { mat: 'basalt', moss: 0 }], ['slab', .1, { mat: 'basalt' }], ['pebbles', 1, { mat: 'basalt', moss: 0 }]],
    clear: 12, far: ['spire'], fx: { day: ['ash', 'embers'], night: ['ash', 'embers'] }, decals: [['cracks_glow', .15], ['scorch', .3]],
  },
  // the pale ash slope below the volcano
  waste: {
    ground: 'ash', backdrop: 'dunes', theme: null, light: 'overcast', grass: null, clear: 10,
    trees: [['spire', .16, { scale: [.4, 1.1], mat: 'cliff', rockTint: '#7a767a' }], ['dead_tree', .3, { scale: [.7, 1.3], barkTint: '#8a8480' }]],
    plants: [['boulder', .35, { mat: 'cliff', rockTint: '#8a8688' }], ['rocks', 1.5, { rockTint: '#8a8688', moss: 0 }], ['slab', .08, { rockTint: '#8a8688' }], ['pebbles', 1.5, { moss: 0, rockTint: '#a09c98' }], ['branch', .6, { barkTint: '#8a8480' }]],
    far: ['spire'], fx: { day: ['ash'], night: [] },
  },
};
export const BIOME_ALIAS = { old_forest: 'forest', redwood: 'forest', redwoods: 'forest', grove: 'woods', glade: 'woods', wood: 'woods', woodland: 'woods', sunny_meadow: 'meadow', grassland: 'meadow', field: 'meadow', sunflower: 'sunflowers', sunflower_field: 'sunflowers', farm: 'farmland', fields: 'farmland', volcano: 'volcanic', volcanic_waste: 'volcanic', lava: 'volcanic', ash: 'waste', marsh: 'swamp', bog: 'swamp' };

export const normNature = n => (typeof n === 'string' ? { biome: n } : n || {});

export function biomeOf(def) {
  const n = normNature(def.nature), id = n.biome || n.preset;
  if (!id) return null;
  const k = BIOMES[id] ? id : BIOME_ALIAS[id];
  return k ? { id: k, ...BIOMES[k] } : null;
}
// Guess from the lighting mood when a terrain set says nothing.
export function guessBiome(def) {
  const l = def.light || '', t = def.nature?.theme;
  if (t === 'swamp' || /swamp/.test(l)) return 'swamp';
  if (t === 'forest' || /forest/.test(l)) return 'forest';
  if (/volcano|lava/.test(l)) return 'volcanic';
  return 'meadow';
}

// Crop plots for field biomes: [{ kind, density, area, ...extra }]
export function plotsOf(B, nat, box, r) {
  if (nat.crops === false || (!B?.crops && !nat.crops)) return [];
  const list = nat.crops || B.crops;
  if (list.length && !Array.isArray(list[0])) return list.map(c => ({ density: 1, ...c }));
  const one = ([kind, density, x]) => ({ kind, density, ...x });
  const area = nat.field || box;
  if (!B?.plots && !nat.plot) return list.slice(0, 1).map(c => ({ ...one(c), area }));
  const S = nat.plot || B.plots, out = [], gap = 2.5;
  const nx = Math.max(1, Math.round((area[2] - area[0]) / S)), nz = Math.max(1, Math.round((area[3] - area[1]) / S)), w = (area[2] - area[0]) / nx, d = (area[3] - area[1]) / nz;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    if (r() < .15) continue;
    out.push({ ...one(list[Math.floor(r() * list.length)]), area: [area[0] + i * w + gap, area[1] + j * d + gap, area[0] + (i + 1) * w - gap, area[1] + (j + 1) * d - gap] });
  }
  return out;
}
