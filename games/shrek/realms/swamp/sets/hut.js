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
  emitters: [{ fx: 'dust_motes', pos: [0, 2, 0], size: [8, 3, 8], rate: 0.5 }, { fx: 'embers', pos: [0.6, 0.6, -5.7], scale: 0.5 }],
  // Firelight and lamplight in deep shade.
  env: { interior: true, reverb: 'cottage', balance: false, sun: { elevation: 35, azimuth: 60, intensity: 0.3 },
    ambient: { sky: '#8a8070', ground: '#3a3024', intensity: 0.13 }, hdriMix: 0.3, exposure: 1.0, key: 0.026, ev: [-0.6, 0.15], sat: 0.92, contrast: 1.25, vignette: 0.5, bloom: 1.2,
    grade: { gain: [0.94, 1.04, 0.92] }, fog: { color: '#120e0a', density: 0.012 }, lamps: { intensity: 1, reach: 1, sat: 0.6 }, emit: 0.8, halo: 0.8,
    rig: false, charLight: 1.1, fill: 0.4, rim: { color: '#ffb070', intensity: 0.5 } },
  look: { glb: ['assets/swamp/hut.glb'], decals: [{ kind: 'mud_splat', pos: [0.3, 0.01, 4.4], size: 1.6 }, { kind: 'soot', pos: [0.6, 0.01, -4.4], size: 2 }],
    lights: [
      { id: 'fire', type: 'spot', pos: [0.6, 0.8, -5.0], target: [0.2, 0.6, 0], angle: 1.25, penumbra: 0.8, color: '#ffa050', intensity: 26, range: 11, flicker: 0.8, shadow: true, priority: 3 },
      { pos: [0.6, 0.9, -5.4], color: '#ff8030', intensity: 7, range: 4, flicker: 1 },
      { id: 'lamp', pos: [-2.4, 2.0, -4.1], color: '#ffa850', intensity: 9, range: 6.5, flicker: 0.2, priority: 2 },
      { id: 'candle', pos: [4.4, 1.75, 0.3], color: '#ffa850', intensity: 5, range: 5.5, flicker: 0.5, priority: 2 },
      { pos: [3.2, 3.3, 0.4], type: 'spot', target: [3.3, 1, 0.4], angle: 0.75, penumbra: 0.9, color: '#ffb060', intensity: 7, range: 6 },
      { pos: [-5.0, 1.8, 1.6], color: '#ffa050', intensity: 4, range: 5.5, flicker: 0.4 },
      { pos: [0, 3.6, 0.3], color: '#ffb070', intensity: 3, range: 8 },
      { pos: [4.2, 2.4, 4.0], color: '#6080c0', intensity: 3, range: 5, not: ['alone'] },
      { pos: [-3.8, 2.5, -4.6], color: '#6080c0', intensity: 2, range: 4, not: ['alone'] },
    ],
    shotLight: { level: 1.5, color: '#ffc488', rimColor: '#ffb070', rim: 1.3, flicker: 0.25, play: 0.6 },
  },
  variants: {
    guests: {},
    alone: { env: { ambient: { sky: '#7888a0', ground: '#2a2620', intensity: 0.2 }, exposure: 1.15, key: 0.03, ev: [-0.6, 0.2], charLight: 1.3, sat: 0.8, grade: { gain: [0.97, 1, 1.04] }, lamps: { intensity: 0.6, reach: 0.8 }, fog: { color: '#0c0e12', density: 0.012 },
      rim: { color: '#a0b4d0', intensity: 0.6 }, beams: { intensity: 2.2, spill: 0.2, hard: 0.6 } },
      look: { shotLight: { level: 2.6, color: '#c0cce0', rimColor: '#a8bce0', rim: 1.1, play: 0.6 },
        shafts: [{ from: [4.6, 3.0, 4.4], to: [2.6, 0, 1.2], r: 0.9, intensity: 0.8, color: '#b8c8e0' }, { from: [-4.0, 3.0, -4.8], to: [-1.8, 0, -1.5], r: 0.7, intensity: 0.6, color: '#b8c8e0' }] } },
  },
});
