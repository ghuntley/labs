import { set, at, at3, mark, PI, NORTH, SOUTH, EAST, WEST } from '../kit/build.js';
import gen from '../gen/hut.js';

// Inside Shrek's stump house. Door on the south wall, hearth north, bed west, table east.
export default set('swamp-hut', {
  light: 'hearth', amb: 'cottage', bounds: [-8, -1, -8, 8, 7, 8], floor: 0, surface: 'stone', gen,
  nature: { theme: 'cottage', density: 0.5 },
  marks: {
    start: mark(0, 4.6, NORTH), door: mark(0, 5.2, NORTH), doorOut: mark(0, 5.0, SOUTH), center: mark(0, 1, NORTH),
    chair: at3(-3.0, 0, -2.6, 0.75), chairBy: at(-1.8, -1.2, -3, -2.6), chairTop: at3(-3.0, 0.6, -2.6, 0.75),
    hearth: at(0.6, -3.6, 0.6, -6), lamp: at(-4.6, -0.6, -5.2, -1.4),
    table: at3(3.4, 1.0, 0.4, 0), seat: at3(3.4, 0, -1.15, SOUTH), seat2: at3(3.4, 0, 1.95, NORTH), tableBy: at(1.4, 0.6, 3.4, 0.4), tableEnd: at(1.3, -0.6, 3.4, 0.4),
    bed: at3(-4.6, 0, 2.2, 1.95), bedBy: at(-2.6, 1.2, -4.6, 2.2),
    window: at(3.4, 3.4, 4.6, 4.4), shelf: at(3.4, -3.4, 4.4, -4.4),
    hide1: at(-1.4, -4.3, -1.6, -5.4), hide2: at(-2.8, 3.9, -3.6, 5), hide3: at(4.6, 3.0, 5.6, 2.9),
    secret: [-5.2, -0.2],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 2, 0], size: [8, 3, 8] }],
  env: { interior: true, reverb: 'cottage', sun: { elevation: 35, azimuth: 60, intensity: 0.6 }, ambient: 0.9 },
  look: { glb: ['assets/swamp/hut.glb'], decals: [{ kind: 'mud_splat', pos: [0.3, 0.01, 4.4], size: 1.6 }, { kind: 'soot', pos: [0.6, 0.01, -4.4], size: 2 }] },
  variants: {
    guests: {},
    alone: { env: { interior: true, reverb: 'cottage', sun: { elevation: 30, azimuth: 60, color: '#a8b8d0', intensity: 1.2 }, ambient: { sky: '#8090a8', ground: '#302820', intensity: 0.8 }, sat: 0.6 },
      look: { shafts: [{ from: [4.6, 3.2, 4.4], to: [1.5, 0, 1.5], r: 0.9, intensity: 0.8, color: '#b8c8e0' }] } },
  },
});
