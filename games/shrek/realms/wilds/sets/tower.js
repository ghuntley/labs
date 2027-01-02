import { PI, at, at3, mark, set } from '../../swamp/kit/build.js';
import gen from '../gen/tower.js';

// Fiona's tower room. The canopied bed stands in a lit alcove to the north; the door is to the south.
export default set('wilds-tower', {
  light: 'tower_room', amb: 'castle_hall', bounds: [-9, -1, -9, 9, 12, 9], floor: 0, surface: 'stone', gen,
  nature: { theme: 'castle', clutter: 0.4, avoid: [[0, 0, 5]] },
  marks: {
    start: at(0, 2, 0, -5), crash: at(1.5, 2.5, 0, -5), bed: at3(0, 0, -5.6, PI / 2), bedBy: mark(0, -3.9, PI), bedSide: at(1.2, -3.8, 0, -5.6),
    wake: at(-0.6, -3.7, 0, -5.6), window: at(6, 0, 8, 0), flowers: at(-5, -2.9, -7, -4), mirror: at(-5.2, 3, -7, 4), door: mark(0, 6, 0), doorIn: mark(0, 5, PI),
    secret: [3, 5.6],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, -3], size: [8, 5, 8] }],
  env: { interior: true, reverb: 'room', sun: { elevation: 35, azimuth: 180 } },
  look: { glb: ['assets/wilds/tower.glb'], shafts: [{ from: [0, 5.5, -7.8], to: [0, 0.5, -3], r: 1.3, intensity: 1, color: '#b8d0ff' }, { from: [3, 11, 3], to: [1.5, 0, 2.5], r: 1.2, intensity: 0.8, color: '#a0b8ff' }] },
});
