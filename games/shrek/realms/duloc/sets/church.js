import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, random, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/church.js';

// The cathedral nave. Doors at z = 30, altar steps at z = -18.
const pews = []; for (let i = 0; i < 9; i++) for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) pews.push([sx * (3.6 + k * 1.3), 0, 20 - i * 3.4, PI]);
export default set('duloc-church', {
  light: 'cathedral', amb: 'cathedral', bounds: [-14, -1, -32, 14, 26, 34], floor: 0, surface: 'stone', gen,
  nature: { theme: 'cathedral', density: 0.3 },
  marks: {
    start: mark(0, 27, NORTH), doors: mark(0, 28, NORTH), aisle: mark(0, 10, NORTH), front: mark(0, -11, NORTH),
    altar: at3(0, 0.6, -19, 0), bride: at3(-1.1, 0.6, -17.5, PI / 2), groom: at3(1.1, 0.6, -17.5, -PI / 2), bishop: at3(0, 0.6, -20, 0),
    shrek: at3(-0.8, 0, -14.2, PI), fiona: at3(0.8, 0, -15, PI * 0.8), crier: at3(7, 0, -13, -0.5), brute: at3(8.5, 0, -12, -0.6),
    fight: mark(0, -8, 0), dragon: at3(0, 0, -24, 0), window: at3(0, 12, -30, 0), kiss: mark(0, -10, 0),
    g0: at(-9, 24, 0, 0), g1: at(9, 24, 0, 0), g2: at(-10, -12, 0, -10), g3: at(10, -14, 0, -10), secret: [-11, 26],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 6, 0], size: [16, 10, 40] }],
  env: { interior: true, reverb: 'cathedral', sun: { elevation: 25, azimuth: -70 } },
  look: { glb: ['assets/duloc/church.glb'], crowds: [{ id: 'guests', kind: 'wedding', mood: 'sit', spots: pews }],
    shafts: [16, 6, -4, -14].map(z => ({ from: [-12, 14, z], to: [2, 0, z + 3], r: 1.8, intensity: 0.8 })) },
  variants: { dusk: { light: 'cathedral_dusk' }, after: { light: 'cathedral_dusk', look: { crowds: [] } } },
});
