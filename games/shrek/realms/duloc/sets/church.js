import { NORTH, PI, at, at3, mark, set } from '../../swamp/kit/build.js';
import gen from '../gen/church.js';

// The cathedral nave. Doors at z = 30, altar steps at z = -18.
const pews = []; for (let i = 0; i < 8; i++) for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) pews.push([sx * (3.6 + k * 1.3), 0, 20 - i * 3.4, PI]);
const DUSK = { sun: { elevation: 14, azimuth: -110 }, ambient: { sky: '#9a9cc8', ground: '#5a4858', intensity: 0.95 }, fog: { color: '#504c68', density: 0.005 }, vol: 0.8, bloom: 1.1 };
export default set('duloc-church', {
  light: 'cathedral', amb: 'cathedral', bounds: [-14, -1, -32, 14, 26, 34], floor: 0, surface: 'stone', gen,
  nature: { theme: 'cathedral', density: 0.3 },
  marks: {
    start: mark(0, 27, NORTH), doors: mark(0, 28, NORTH), aisle: mark(0, 10, NORTH), front: mark(0, -11, NORTH),
    altar: at3(0, 0.6, -19, 0), bride: at3(-1.1, 0.6, -17.5, PI / 2), groom: at3(1.1, 0.6, -17.5, -PI / 2), bishop: at3(0, 0.6, -20, 0),
    shrek: at3(-0.8, 0, -14.2, PI), fiona: at3(0.8, 0, -15, PI * 0.8), crier: at3(7, 0, -13, -0.5), brute: at3(8.5, 0, -12, -0.6),
    fight: mark(0, -8, 0), dragon: at3(0, 0, -24, 0), window: at3(0, 10, -30, 0), kiss: mark(0, -10, 0),
    g0: at(-9, 24, 0, 0), g1: at(9, 24, 0, 0), g2: at(-10, -12, 0, -10), g3: at(10, -14, 0, -10), secret: [-11, 26],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 6, 0], size: [16, 10, 40] }],
  env: { interior: true, reverb: 'cathedral', sun: { elevation: 30, azimuth: -110 }, ambient: { sky: '#b8c4e0', ground: '#5a5868', intensity: 0.9 }, fog: { color: '#5a6078', density: 0.005 }, vol: 0.8, bloom: 1.0 },
  look: { glb: ['assets/duloc/church.glb'], crowds: [{ id: 'guests', kind: 'wedding', mood: 'sit', spots: pews, not: ['after'] }],
    shafts: [...[16, 8, 0, -8].map(z => ({ from: [-12, 14, z], to: [2, 0, z + 3], r: 1.8, intensity: 0.6 })),
      { from: [-12.5, 10, -24], to: [-2, 0.6, -20], r: 2, intensity: 0.7, color: '#ffd0a0' }] },
  variants: {
    dusk: { light: 'cathedral_dusk', env: DUSK, look: { shafts: [{ from: [0, 13, -29], to: [0, 0.6, -17], r: 3.2, color: '#ff9a60', intensity: 0.7 }] } },
    after: { light: 'cathedral_dusk', env: DUSK, look: { shafts: [{ from: [0, 13, -29], to: [0, 0.6, -17], r: 3.5, color: '#ffb080', intensity: 0.7 }] } },
  },
});
