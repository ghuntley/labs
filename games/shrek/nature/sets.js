// Sets and shared models from the nature owner. Pure data at import time.
// Models in PROPS (engine/vocab.js) are served by nature.prop(); list extra factories here.
const marks = { start: { at: [0, -1], yaw: Math.PI }, a: { at: [1.8, 0], yaw: Math.PI + .4 }, b: { at: [-1.8, 0], yaw: Math.PI - .4 } };
const path = [[0, -70], [3, -30], [0, 0], [-5, 30], [0, 70]], brook = [[-80, 22], [-20, 18], [20, 24], [80, 20]];
const look = (biome, light, o = {}) => ({
  id: 'look-' + biome, light, bounds: [-60, -10, -60, 60, 50, 60], marks,
  terrain: { size: [180, 180], hills: { amp: 2, scale: 40, seed: 5 }, shapes: [{ flat: [0, 0, 8, 0], edge: 10 }, { path, width: 3 }], ...o.terrain },
  water: o.water, nature: { biome, ...o.nature }, view: () => import('./lookdev.js'),
});

export const sets = {
  'look-stage': { id: 'look-stage', light: 'meadow_day', bounds: [-20, -2, -20, 20, 12, 20], floor: 0, surface: 'stone', marks, nature: false,
    variants: { room: { light: 'cathedral', bounds: [-7, 0, -7, 7, 6, 7], env: { interior: true, sun: { dir: [1, .45, .05] } } } },
    view: () => import('../gfx/lookdev.js') },
  'look-swamp': look('swamp', 'swamp_day', { terrain: { hills: { amp: 1.2, scale: 25, seed: 2 }, shapes: [{ flat: [0, 0, 7, 0], edge: 6 }, { hill: [18, 14, 16, -2.4] }, { hill: [-20, 22, 18, -2.4] }, { hill: [6, 40, 20, -2.5] }, { hill: [-18, -14, 12, -2] }, { path, width: 3, y: 0 }] }, water: [{ kind: 'swamp', y: -.6 }] }),
  'look-forest': look('forest', 'forest_day'),
  'look-woods': look('woods', 'forest_day', { terrain: { shapes: [{ flat: [0, 0, 8, 0], edge: 10 }, { path, width: 3 }, { path: brook, width: 4, edge: 5, y: -1.3, paint: false }, { path: brook, width: 1, edge: 2.5, y: -1.9, paint: false }] }, water: [{ kind: 'stream', y: -.9, path: brook, width: 8 }] }),
  'look-meadow': look('meadow', 'meadow_day', { terrain: { hills: { amp: 3, scale: 45, seed: 8 } } }),
  'look-sunflowers': look('sunflowers', 'meadow_day', { terrain: { hills: { amp: 1.5, scale: 50, seed: 3 } } }),
  'look-farmland': look('farmland', 'meadow_day', { terrain: { hills: { amp: 1.5, scale: 50, seed: 3 } } }),
  'look-volcanic': look('volcanic', 'volcano', { terrain: { hills: { amp: 5, scale: 30, seed: 4 }, surface: 'stone' } }),
  'look-crater': { ...look('volcanic', 'lava', { terrain: { size: [260, 260], hills: { amp: 4, scale: 25, seed: 6 }, surface: 'stone', shapes: [{ flat: [0, 0, 8, 0], edge: 8 }, { flat: [0, 60, 34, -26], edge: 16 }, { path: [[0, -70], [0, 8]], width: 3 }] }, water: [{ kind: 'lava', y: -18, disc: [0, 60, 50] }] }), id: 'look-crater' },
  'look-waste': look('waste', 'overcast', { terrain: { hills: { amp: 4, scale: 35, seed: 9 }, surface: 'sand' } }),
};
export const models = {};
