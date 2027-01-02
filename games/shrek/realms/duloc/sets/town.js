import { set, at, at3, mark, along, grove, patch, pen, fence, corridor, ghostPath, roundWalls, walls, block, post, slab, ramp, sprinkle, sow, inst, near, thing, things, random, PI, NORTH, SOUTH, EAST, WEST } from '../../swamp/kit/build.js';
import gen from '../gen/town.js';

// DuLoc. Car park to the south (z 60..110), gate at z 50, main street running north to the castle and cathedral.
const L = { gate: 50, maze: [0, 62], booth: [-9, 18, 1.57], fountain: [0, -10], shop: [13, 0, -1.57], tunnel: [13, -34, -1.57], church: [0, -62], castle: [0, -150] };
export default set('duloc-town', {
  light: 'duloc_day', amb: 'village', bounds: [-60, -5, -100, 60, 120, 130], gen, layout: L,
  terrain: { size: [500, 500], surface: 'grass', hills: { amp: 4, scale: 60, seed: 4 }, rim: { height: 30, width: 80 }, shapes: [{ flatBox: [0, 10, 110, 240, 0], edge: 20 }, { path: [[0, 200], [0, 100]], width: 6, y: 0, surface: 'dirt' }] },
  nature: { theme: 'duloc', density: 0.5, avoid: [[0, 0, 60], [0, 80, 40]], plants: [grove('oak', 60, [-200, -200, 200, 220], { ok: (x, z) => Math.abs(x) > 60 || z > 135, gap: 12, scale: [1.5, 2.5] })] },
  colliders: ghostPath([[-3, 50], [-16, 50], [-16, -62], [16, -62], [16, 50], [3, 50], [40, 50], [40, 125], [-40, 125], [-40, 50], [-3, 50]]),
  marks: {
    start: mark(0, 112, NORTH), lot: mark(0, 90, NORTH), maze: mark(0, 72, NORTH), maze1: [6, 68], maze2: [-6, 64], maze3: [6, 60], maze4: [-6, 56], turnstile: mark(0, 54, NORTH), inside: mark(0, 45, NORTH),
    street: mark(0, 30, NORTH), booth: at(-4.5, 18, -9, 18), lever: at(-6.5, 20.6, -8, 20.6), fountain: at(0, -3, 0, -10), shop: at(9.5, 0, 13, 0), flowers: at(-10, -8, -13, -8),
    tunnel: at(10, -34, 16, -34), square: mark(0, -40, NORTH), church: mark(0, -52, NORTH), churchWin: at(9, -56, 9, -62), land: at3(0, 0, -30, PI),
    secret1: [30, 95], secret2: [-12, 36],
  },
  emitters: [{ fx: 'fountain', pos: [0, 3.2, -10], scale: 1.5 }],
  env: { sun: { elevation: 50, azimuth: 30 }, wind: [0.5, 0.2] },
  look: { glb: ['assets/duloc/town.glb'] },
  variants: { dusk: { light: 'duloc_dusk', amb: 'crowd_hush', env: { sun: { elevation: 8, azimuth: 60 } }, emitters: [{ fx: 'fountain', pos: [0, 3.2, -10], scale: 1.5 }] } },
});
