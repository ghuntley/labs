// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

// Front of the palace. The doors are north at (0,3,-30) atop wide steps (z -26..-18, x -8..8). Red carpet (x -2..2) runs south to the carriage stop at z=20.
// Crowds stand either side of the carpet (|x|>5). The square is open and flat over x -30..30, z -18..60.
// A round fountain (radius 5) stands south of the carriage stop at (0,50).
// Formal gardens lie east and west (x 34..58, z -24..40) with low hedges and a gazebo each.
// The landing (y=3) spans x -14..14, z -32..-26. The great doors stand open at z=-32.
// Nothing fixed stands in |x|<30, z -26..44, so scenes can add ropes and grandstands; a drive enters the west garden along z=25.

export const FOUNTAIN = [0, 50, 5];
// [x, z, sx, sz] hedges in the gardens, mirrored.
export const HEDGES = [];
for (const s of [-1, 1]) HEDGES.push([s * 34, -14, 1.2, 16], [s * 34, 17, 1.2, 8], [s * 34, 33, 1.2, 6], [s * 46, -22, 16, 1.2], [s * 46, 38, 16, 1.2], [s * 46, -8, 8, 1.2], [s * 46, 22, 8, 1.2]);
export const GAZEBO = [[46, 7], [-46, 7]];

export default { id: 'palace-front',
  assets: ['assets/arrival/palace-front.glb'], view: () => import('./palace-front.view.js'),
  lighting: 'city', ambience: 'crowd', floor: 0, surface: 'stone', bounds: [-60, -5, -40, 60, 80, 80],
  surfaceAt: (x, z) => (Math.abs(x) < 2 && z > -18 && z < 22 ? 'carpet' : Math.abs(x) > 35 && z > -24 && z < 40 ? 'grass' : 'stone'),
  solids: [{ min: [-60, 0, -40], max: [60, 30, -32] }, { min: [-14, 0, -32], max: [14, 3, -26] }, { ramp: [0, 0, -22, 16, 3, 8], yaw: N },
    box(8, 0, -26, 9, 3.6, -18.5, { tag: 'cheek', cam: false }), box(-9, 0, -26, -8, 3.6, -18.5, { tag: 'cheek', cam: false }),
    post(FOUNTAIN[0], FOUNTAIN[1], FOUNTAIN[2], 0.8, { tag: 'fountain', cam: false }), post(FOUNTAIN[0], FOUNTAIN[1], 1.2, 6, { tag: 'fountain' }),
    ...HEDGES.map(([x, z, sx, sz]) => block(x, z, sx, 1.1, sz, { surface: 'grass', tag: 'hedge', cam: false })),
    ...GAZEBO.map(([x, z]) => post(x, z, 2.5, 0.3, { tag: 'gazebo' }))],
  marks: { start: [0, 0, 24, N], carriage: [0, 0, 28, E], carpet: [0, 0, 18, N], meet: [0, 0, 0, N], meet_n: [0, 0, -2, S], steps: [0, 0, -16, N], landing: [0, 3, -28, S], doors: [0, 3, -31, S],
    king: [-0.8, 3, -28, S], queen: [0.8, 3, -28, S], guard1: [-5, 0, -17, S], guard2: [5, 0, -17, S], herald: [4, 3, -28, S], crowd_e: [8, 0, 5, W], crowd_w: [-8, 0, 5, E], side: [20, 0, 10, W], a: [-2, 0, 8, N], b: [2, 0, 8, N],
    side_w: [-20, 0, 10, E], fountain: [0, 0, 43, S], garden_e: [40, 0, 7, E], garden_w: [-40, 0, 7, W], garden_ne: [46, 0, -15, S], garden_se: [46, 0, 30, N], garden_nw: [-46, 0, -15, S], garden_sw: [-46, 0, 30, N],
    gazebo_e: [46, 0.3, 7, W], gazebo_w: [-46, 0.3, 7, E], entry: [14, 0, 70, -2.8], landing_w: [-10, 3, -29, S], landing_e: [10, 3, -29, S] },
  env: { sun: { dir: [-0.5, 0.55, 0.6] }, wind: [0.8, 0, 0.2], reverb: 'outdoor', shadowRange: 70, age: 0.5 },
  variants: { day: {}, quiet: { ambience: 'city' }, gala: { lighting: 'dusk', ambience: 'redcarpet', emitters: [{ fx: 'fireworks', pos: [0, 60, -60], size: [80, 30, 20] }] }, night: { lighting: 'city_night', ambience: 'city_night' }, storm: { lighting: 'storm', ambience: 'storm', emitters: [{ fx: 'rain' }] } } };
