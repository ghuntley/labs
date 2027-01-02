import { at, dress, footpath, glade, pen, set, worn } from '../kit/build.js';
import gen from '../gen/village.js';

// A crooked village street at dusk where the mob gathers.
const L = { houses: [[-11, 24, 1.57], [11, 20, -1.57], [-12, 12, 1.5], [12, 8, -1.6], [-11, 0, 1.65], [11, -4, -1.5], [-12, -12, 1.4], [12, -16, -1.7], [-10, -25, 1.2], [10, -28, -1.3], [0, -38, 0]] };
export default set('swamp-village', {
  light: 'swamp_dusk', amb: 'village', bounds: [-40, -5, -60, 40, 40, 50], gen, layout: L,
  terrain: { size: [160, 160], surface: 'grass', hills: { amp: 2, scale: 30, seed: 2 }, rim: { height: 14, width: 30 }, shapes: [{ flatBox: [0, 0, 40, 90, 0], edge: 10 }, { path: [[0, 50], [1, 20], [-1, -10], [0, -34]], width: 5, edge: 3, y: 0, surface: 'dirt' }] },
  nature: { biome: 'meadow', theme: 'village', center: [0, 0], clear: 30, clutter: 1, fx: false,
    clearings: [{ area: [-20, -46, 20, 40], mow: 0.4 }, glade(0, 0, 5)],
    paint: [worn(0, 0, 4.5), ...L.houses.map(([x, z]) => footpath([[0, z], [x * 0.7, z]], 1.4))],
    items: dress([['haybale', -7, 20, 0.3], ['trough', 7, -2, 1.57], ['crates', -7.5, -12, 0.5], ['firewood', 7.5, 24, 1.5], ['sacks', -6.5, 11, 1], ['wheel', 7.6, 4, 1.4]]) },
  colliders: pen(-9, -33, 9, 34),
  marks: { start: at(0, 22, 0, 0), map: at(0, 0, 0, -5), board: at(-5, 6, -7, 6), well: at(3, -10, 5, -12), torch: at(5, 14, 7, 14), fork: at(-5, -6, -7, -6), cart: at(4, 26, 6, 27), secret: [-7, -24] },
  env: { sun: { elevation: 16, azimuth: 60 }, fog: { density: 0.004 }, vol: 0.5, wind: [0.4, 0.2] },
  look: { glb: ['assets/swamp/village.glb'], decals: [{ kind: 'wanted', pos: [-7.9, 1.8, 0.5], n: [1, 0, 0], size: 1 }] },
});
