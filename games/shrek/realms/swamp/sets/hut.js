import { NORTH, SOUTH, at, at3, local, mark, screen, set } from '../kit/build.js';

// Curtains of the bed nook, shelves and the armchair back block the camera.
const nook = [-1, 1].map(s => { const [x, z] = local(-4.6, 2.2, 1.95, s * 1.3, 1.75); return screen(x, 0, z, 1.0, 3.2, 0.4, 1.95); });
const [bx, bz] = local(-3.0, -2.6, 0.75, 0, -0.55);
import gen from '../gen/hut.js';

// Inside Shrek's stump house. Door on the south wall, hearth north, bed west, table east.
export default set('swamp-hut', {
  light: 'hearth', amb: 'cottage', bounds: [-8, -1, -8, 8, 7, 8], floor: 0, surface: 'stone', gen,
  nature: { theme: 'cottage', density: 0.5 },
  colliders: [...nook, screen(bx, 0, bz, 1.5, 2, 0.3, 0.75), screen(4.6, 0, -3.6, 2.2, 2.6, 0.6, -0.9), screen(-1.6, 0, -5.4, 1.2, 1.8, 0.5, 0.3), screen(0, 3.6, 0, 2.4, 0.8, 2.4)],
  shots: {
    hearth: { from: [3.0, 1.9, -2.2], at: [0.6, 1.4, -4.2], fov: 42 },
    tableBy: { from: [3.6, 1.9, 2.6], at: [2.3, 1.35, 0.7], fov: 42 },
    bedBy: { from: [-1.2, 1.9, 3.4], at: [-3.4, 1.2, 1.7], fov: 42 },
  },
  marks: {
    start: mark(0, 4.6, NORTH), door: mark(0, 5.2, NORTH), doorOut: mark(0, 5.0, SOUTH), center: mark(0, 1, NORTH),
    chair: at3(-3.0, 0, -2.6, 0.75), chairBy: at(-1.8, -1.2, -3, -2.6), chairTop: at3(-3.0, 0.6, -2.6, 0.75),
    hearth: at(0.6, -3.6, 0.6, -6), lamp: at(-4.6, -0.6, -5.2, -1.4),
    table: at3(3.4, 1.0, 0.4, 0), seat: at3(3.4, 0, -1.15, SOUTH), seat2: at3(3.4, 0, 1.95, NORTH), tableBy: at(1.4, 0.6, 3.4, 0.4), tableEnd: at(1.3, -0.6, 3.4, 0.4),
    bed: at3(-4.6, 0, 2.2, 1.95), bedBy: at(-2.6, 1.2, -4.6, 2.2),
    window: at(3.4, 3.4, 4.6, 4.4), shelf: at(3.4, -3.4, 4.4, -4.4),
    hide1: at(-1.4, -4.3, -1.6, -5.4), hide2: at(-2.8, 3.9, -3.6, 5), hide3: at(4.6, 3.0, 5.6, 2.9),
    secret: [-5.2, -0.2],
    pan: at3(0.9, 0.95, -4.75), waxSpot: at3(2.3, 1.0, 0.5), waxBy: at(1.3, 0.5, 2.3, 0.5),
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 2, 0], size: [8, 3, 8] }],
  env: { interior: true, reverb: 'cottage', sun: { elevation: 35, azimuth: 60 }, sat: 0.88, contrast: 1.2 },
  look: { glb: ['assets/swamp/hut.glb'], decals: [{ kind: 'mud_splat', pos: [0.3, 0.01, 4.4], size: 1.6 }, { kind: 'soot', pos: [0.6, 0.01, -4.4], size: 2 }] },
  variants: {
    guests: {},
    alone: { env: { interior: true, reverb: 'cottage', sun: { elevation: 30, azimuth: 60, color: '#a8b8d0' }, ambient: { sky: '#8090a8', ground: '#302820', intensity: 0.8 }, sat: 0.6, lamps: 0.6, rig: { tint: '#c8d0e0' } },
      look: { shafts: [{ from: [4.6, 3.0, 4.4], to: [1.5, 0, 1.5], r: 0.8, intensity: 0.8, color: '#b8c8e0' }, { from: [-4.0, 3.0, -4.8], to: [-1.8, 0, -1.5], r: 0.7, intensity: 0.6, color: '#b8c8e0' }] } },
  },
});
