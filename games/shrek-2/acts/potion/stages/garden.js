// The palace garden terrace on the morning of the ball. North is -Z.
// Palace facade at z=-30 with a raised terrace (y=2.4) and wide steps. Paved court below with round banquet tables,
// ribbon-wrapped trees, a fountain at (0, 8), a hedge nook to the west and a balustrade over the valley to the east.
import { B, post, invisible, N, S, E, W } from './util.js';

export const TERRACE = { y: 2.4, z: -24 };
export const FOUNTAIN = [0, 8, 3.2];
// [x, z] round banquet tables, radius 1.1
export const TABLES = [[-11, -12], [11, -12], [-16, -3], [16, -3], [-12, 6], [12, 6], [-10, 17], [10, 17], [0, 20], [-18, 13], [18, 14], [-11.5, -5], [11, -5.5], [-4.5, 14], [22, 10], [-22, -8]];
// [x, z, r] ribbon-wrapped shade trees
export const TREES = [[-20, -14, 0.6], [20, -14, 0.6], [-22, 4, 0.7], [22, 5, 0.7], [-6, 26, 0.6], [7, 26, 0.6], [-21, 22, 0.7], [20, 23, 0.6]];
// Hedges [x0, z0, x1, z1]; the west nook hides a secret.
export const HEDGES = [[-30, -8, -29, 14], [-29, -8, -25, -7], [-29, 13, -25, 14], [-26, -3, -25, 6], [-26, 9, -25, 13], [-29, 2, -27.6, 3]];
export const BUFFET = [19, -9, 5, 1.2]; // x, z, length along z, depth
export const CAKE = [-17, -18];

export default {
  id: 'pot-garden', lighting: 'morning', ambience: 'meadow', floor: 0, surface: 'stone',
  surfaceAt: (x, z) => (x < -24 || z > 28 ? 'grass' : 'stone'),
  bounds: [-31, -5, -32, 28, 40, 32],
  solids: [
    B(-40, 0, -40, 40, 30, -30, { tag: 'facade' }),
    B(-16, 0, -30, 16, TERRACE.y, TERRACE.z, { tag: 'terrace' }),
    { ramp: [0, 0, -21.5, 8, TERRACE.y, 5], yaw: N, tag: 'steps' },
    B(-16, TERRACE.y, -24.3, -4, TERRACE.y + 1, -24, { cam: false, tag: 'rail' }), B(4, TERRACE.y, -24.3, 16, TERRACE.y + 1, -24, { cam: false, tag: 'rail' }),
    B(-16.3, TERRACE.y, -30, -16, TERRACE.y + 1, -24, { cam: false, tag: 'rail' }), B(16, TERRACE.y, -30, 16.3, TERRACE.y + 1, -24, { cam: false, tag: 'rail' }),
    B(27, 0, -30, 27.5, 1.1, 32, { cam: false, tag: 'rail' }), invisible(27.5, 0, -30, 28, 6, 32),
    invisible(-31, 0, 31, 28, 6, 32), invisible(-31, 0, -30, -30.2, 6, 32),
    post(FOUNTAIN[0], FOUNTAIN[1], FOUNTAIN[2], 0.8, { tag: 'fountain', cam: false }), post(FOUNTAIN[0], FOUNTAIN[1], 0.7, 4, { tag: 'fountain' }),
    ...TABLES.map(([x, z]) => post(x, z, 1.15, 0.85, { surface: 'wood', tag: 'table', cam: false })),
    ...TREES.map(([x, z, r]) => post(x, z, r, 8, { surface: 'wood', tag: 'tree' })),
    ...HEDGES.map(([x0, z0, x1, z1]) => B(x0, 0, z0, x1, 2.2, z1, { surface: 'grass', tag: 'hedge' })),
    B(BUFFET[0] - 0.6, 0, BUFFET[1] - 2.5, BUFFET[0] + 0.6, 1, BUFFET[1] + 2.5, { surface: 'wood', tag: 'buffet', cam: false }),
    post(CAKE[0], CAKE[1], 1.1, 2.4, { surface: 'food', tag: 'cake', cam: false }),
  ],
  marks: {
    start: [0, TERRACE.y, -27, S], steps: [0, 0, -17.5, S],
    queen: [-1.2, 0, -12, E], king: [1.2, 0, -12, W], meet: [0, 0, -14.5, S],
    servant1: [-3.2, 0, -10.5, 2.2], servant2: [3.2, 0, -10.5, -2.2],
    cedric: [-19, 0, -11, E], stop1: [-17.2, 0, -11, W],
    stop2: [-15, 0, 10, E], stop3: [5, 0, 23, W], stop4: [16, 0, 9, W], stop5: [16.8, 0, -8, W],
    final: [6, 0, -4, W], final_f: [3.8, 0, -4, E],
    chef: [-15.2, 0, -17, E], lanterns: [23, 0, 0, W], nook: [-27.6, 0, -5, S],
    center: [0, 0, 0, S],
  },
  props: {},
  emitters: [{ fx: 'pollen', pos: [0, 3, 4], size: 30 }],
  env: { sun: { dir: [0.75, 0.6, 0.35] }, wind: [0.5, 0, 0.2], reverb: 'outdoor' },
  assets: ['assets/potion/garden.glb', 'assets/potion/nature.glb'],
  view: () => import('../view/garden.js'),
};
