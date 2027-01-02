import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/palace.js';

// Farquaad's private chambers: a canopied bed, tall windows, a long dining table.
export default set('duloc-palace', {
  light: 'bedchamber', amb: 'castle_hall', bounds: [-9, -1, -14, 9, 9, 14], floor: 0, surface: 'stone', gen,
  nature: { theme: 'castle', density: 0.4 },
  marks: {
    start: mark(0, 8, NORTH), bed: at3(0, 0, -9.5, 0), bedBy: at(2.6, -8, 0, -9.5), mirror: at3(0, 0.4, -5.2, PI), mirrorSide: at3(4.5, 0.4, -6, -1.2),
    window: at(-5.5, -2, -9, -2), fit: at(-3.5, 2, -8, 2), fitBy: at(-2, 3.5, -3.5, 2), glass: at3(-6.6, 0.3, 2, PI / 2),
    dine: at3(3.5, 0, 9.6, PI), dineFar: at3(3.5, 0, -1.6, 0), cake: at3(3.5, 0.95, 4), cakeBy: at(1.6, 4, 3.5, 4), guard: at(-6, 10, 0, 8),
  },
  env: { interior: true, reverb: 'hall' },
  look: { glb: ['assets/duloc/palace.glb'] },
  variants: {
    day: { light: 'cathedral', env: { interior: true, reverb: 'hall', sun: { elevation: 35, azimuth: -80, intensity: 2.5 }, ambient: 1.1 },
      look: { shafts: [-8, -2, 4].map(z => ({ from: [-8, 6, z], to: [-1, 0, z + 1], r: 1.3, intensity: 0.7 })) } },
  },
});
