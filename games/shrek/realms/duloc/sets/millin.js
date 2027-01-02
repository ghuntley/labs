import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/millin.js';

// Inside the windmill: millstones, gears and a loft.
export default set('duloc-millin', {
  light: 'windmill_night', amb: 'windmill', bounds: [-7, -1, -7, 7, 12, 7], floor: 0, surface: 'wood', gen,
  nature: { theme: 'windmill', density: 0.4 },
  marks: {
    start: mark(0, 4.6, NORTH), door: mark(0, 5, SOUTH), center: mark(0.5, 1.5, NORTH), shadow: at(-1, -3.6, 0, 3), fiona: at(-0.6, -1.2, 0.8, 1.2), donkey: at(1.0, 1.0, -0.6, -1.2),
    s1: at(3.2, 1.5, 4.5, 2), s2: at(-3.2, 1.5, -4.5, 2), s3: at(2.4, -2.6, 3.4, -3.6), loft: at3(0, 4.2, -4.2, 0), ladder: at(3.6, -1.5, 4.4, -2.4), secret: [-4, -2.5],
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 3, 0], size: [8, 5, 8] }],
  env: { interior: true, reverb: 'barn' },
  look: { glb: ['assets/duloc/millin.glb'], shafts: [{ from: [4, 8, -3], to: [-0.5, 0, -1.5], r: 1.2, intensity: 1, color: '#9ab8ff' }] },
});
