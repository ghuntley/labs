import { along, at, corridor, dress, glade, lane, near, set, trailway, worn } from '../kit/build.js';
import gen from '../gen/fields.js';

// Farmland on the road to the keep: sunflowers, an onion patch, corn stooks, then a ridge and standing stones.
const trail = [[0, 90], [4, 70], [-2, 50], [-6, 30], [0, 10], [6, -10], [4, -30], [-4, -50], [-6, -70], [0, -90], [2, -108]];
const hgt = i => (i < 6 ? 0 : (i - 5) * 2.2);
const L = { trail: trail.map(([x, z], i) => [x, hgt(i), z]), onions: [-6, 30], stones: [2, 11, -112], tree: [-14, -84] };
const terrain = {
  size: [260, 340], center: [0, -10], surface: 'grass', hills: { amp: 3, scale: 50, seed: 5 }, rim: { height: 20, width: 50 },
  shapes: [{ hill: [0, -115, 70, 12] }, ...trailway(L.trail, 5, 14, 3), { flatBox: [0, 60, 60, 70, 0], edge: 10 }, { flatBox: [2, -10, 50, 50, 0], edge: 10 },
    { flat: [2, -112, 9, 11], edge: 10 }],
};
const off = (x, z, w = 3.2) => near(x, z, trail) > w;
const stooks = []; for (let i = -5; i <= 5; i++) for (let j = 0; j < 9; j++) { const x = i * 4.5 + (j % 2) * 2, z = 12 - j * 5; if (off(x, z, 4.5) && Math.abs(x) < 22) stooks.push([x, z]); }
export default set('swamp-fields', {
  light: 'meadow_day', amb: 'meadow', bounds: [-80, -10, -160, 80, 80, 130], terrain, gen, layout: L,
  nature: { biome: 'meadow', center: [0, 20], clear: 40, trees: 0.8, cover: 0.7, far: ['elm', 'oak'], backdrop: { kind: 'hills', open: Math.PI },
    clearings: [glade(2, -112, 14), glade(-12, 30, 6), glade(-6, 30, 6), lane(trail.slice(7), 16)],
    crops: [
      { kind: 'sunflowers', area: [-25, 40, 25, 92], density: 1, yaw: 0.4, scale: [1, 1.3], pathGap: 0.8, markGap: 1.5 },
      { kind: 'corn', area: [-48, -30, -30, 14], density: 0.6 }, { kind: 'wheat', area: [30, -30, 48, 14], density: 0.6 },
      { kind: 'cabbage', area: [-22, 20, -17, 36], density: 0.8 },
    ],
    paint: [{ layer: 'path', area: [-23, -31, 24, 14], edge: 3, rough: 1.5, k: 0.5 }, { layer: 'path', area: [-16, 25, -10, 34], edge: 1.5 }, worn(2, -112, 4, { k: 0.7 })],
    plants: [
      { kind: 'stook', points: stooks, scale: [1, 1.3] },
      { kind: 'pumpkin', area: [4, 22, 16, 30], count: 18 },
      { kind: 'elm', points: [[-30, -60], [28, -80], [-34, -100], [36, 60], [-36, 70]], scale: [1.1, 1.5] },
    ],
    items: dress([['straw_pile', -9, 4, 1, 1.3], ['straw_pile', 12, -20, 2, 1.3], ['sacks', -9.5, 35.5, 0.4], ['basket', -9.6, 26, 0, 1.3], ['tools', -16.5, 30, 1.5], ['wheel', 14, 8, 0.3]]),
  },
  colliders: corridor([[0, 100], ...trail, [2, -124]], 16),
  marks: { start: at(0, 90, 4, 70), ...along('t', trail), onions: at(-6, 30, -10, 28), camp: at(2, -108, 2, -112), lieA: [0, 11, -110.5, 2.6], lieB: [4.2, 11, -110.5, -2.6], fire: [2, 11, -113, 0], secret1: [14, 60], secret2: [-7, -16] },
  emitters: [{ fx: 'butterflies', pos: [0, 2, 60], size: [20, 3, 30] }, { fx: 'pollen', pos: [0, 3, 40], size: [30, 5, 40] }],
  env: { wind: [0.8, 0.3], sun: { elevation: 50, azimuth: 40 } },
  look: { glb: ['assets/swamp/fields.glb'] },
  variants: {
    sunset: { light: 'sunset', amb: 'meadow', env: { sun: { elevation: 6, azimuth: 200 }, wind: [0.6, 0.2] }, emitters: [] },
    night: { light: 'moonlit', amb: 'campfire', env: { sun: { elevation: 30, azimuth: 190 }, sky: { moonSize: 3 } }, emitters: [{ fx: 'fireflies', pos: [2, 13, -110], size: [20, 3, 20] }] },
    dawn: { light: 'sunrise', amb: 'meadow', env: { sun: { elevation: 10, azimuth: 150 } } },
  },
});
