import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/dungeon.js';

// Farquaad's dungeon. The interrogation table stands in the middle; its top is at y = 0.62.
const T = 0.62;
export default set('duloc-dungeon', {
  light: 'dungeon', amb: 'dungeon', bounds: [-10, -1, -12, 10, 9, 12], floor: 0, surface: 'stone', gen,
  nature: { theme: 'dungeon', density: 0.5 },
  marks: {
    start: at3(0, T, 0.2, 0), gingy: at3(0, T, 0.25, 0), glass: at3(-0.7, T, 0.1), legs: at3(0.6, T, 0.4), tray: at3(0.2, T, -0.4),
    lord: at3(0, 0, 1.5, PI), lordSide: at3(1.3, 0, 1.3, -2.4), brute: at3(-1.9, 0, -0.6, 1.3),
    mirror: at3(0, 0.6, -8.6, 0), view: at3(0, 0, -4.5, PI), gate: at3(7.5, 0, -5, -PI / 2), captain: at3(4.5, 0, -4.5, -PI / 2),
    g0: at3(3, 0, -6.5, -1.2), g1: at3(3.6, 0, -3, -1.8), g2: at3(-3, 0, -6, 1.2), g3: at3(-3.6, 0, -3.2, 1.8), brute2: at3(-2, 0, -4.6, 2.6),
    secret: at3(1.1, T, -0.5),
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, -2], size: [10, 5, 12] }],
  env: { interior: true, reverb: 'dungeon' },
  look: { glb: ['assets/duloc/dungeon.glb'], shafts: [{ from: [-3, 8, 3], to: [0, 0.6, 0], r: 1.4, intensity: 1 }, { from: [2, 8, -5], to: [0, 1, -8], r: 1.5, intensity: 0.8 }],
    decals: [{ kind: 'grime', pos: [3, 0.01, 3], size: 3 }, { kind: 'stain', pos: [-4, 0.01, 2], size: 2.5 }, { kind: 'crack', pos: [2, 0.01, -3], size: 2 }] },
});
