// The Dragon's Keep. A ledge at y=14 (z 30..50) faces the broken bridge across a lava chasm (lava y=-12).
// The far bridgehead is at (0,8,0). The courtyard (y=8) spans x -14..14, z -34..-4.
// A stair climbs the east side from (11,8,-8) north to a landing at y=16, then west along z=-37 to the tower door at (-6,22,-37).
import { post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

export const LAVA = -12;
export const ROPE = [[0, 17.5, 31], [0, 12, -1]];
export const STATUES = [[-6, -12], [6, -12], [-6, -22], [6, -22]];

export default { id: 'arr-keep', lighting: 'lava', ambience: 'lava', floor: null, fallY: -8, surface: 'stone', bounds: [-30, -20, -50, 30, 80, 60],
  solids: [
    box(-12, -20, 30, 12, 14, 55, { tag: 'ledge' }),
    box(-13, 14, 29, 13, 20, 30, { hidden: true }), box(-13, 14, 30, -12, 20, 55, { hidden: true }), box(12, 14, 30, 13, 20, 55, { hidden: true }),
    box(-3, -20, -4, 3, 8, 2, { tag: 'bridge' }), box(-3.5, 8, 2, 3.5, 14, 2.5, { hidden: true }), box(-3.5, 8, -4, -3, 14, 2.5, { hidden: true }), box(3, 8, -4, 3.5, 14, 2.5, { hidden: true }),
    box(-14, -20, -34, 14, 8, -4, { tag: 'court' }),
    box(-15, 8, -4, -3, 16, -3), box(3, 8, -4, 15, 16, -3), box(-15, 8, -42, -14, 30, -3), box(14, 8, -42, 15, 30, -3),
    box(-14, 8, -35, 9, 15.5, -34),
    // stairs
    { ramp: [11.5, 8, -20, 5, 8, 24], yaw: N }, box(8.6, 8, -32, 9, 17, -10, { cam: false, tag: 'parapet' }),
    box(9, 0, -40, 14, 16, -32),
    { ramp: [3.5, 16, -37.5, 5, 6, 11], yaw: W }, box(-2, 8, -40, 9, 16, -35),
    box(-10, 0, -40, -2, 22, -35), box(-14, 16, -41, 14, 30, -40), box(-11, 22, -40, -10, 30, -35),
    box(-10, 22, -35, -2, 23.2, -34.6, { cam: false, tag: 'parapet' }), box(-2, 16, -35, 9, 23, -34.6, { hidden: true }),
    ...STATUES.map(([x, z]) => post(x, z, 1.1, 6, { y: 8, tag: 'statue' })),
    post(1.6, -1.5, 0.25, 4.5, { y: 8, surface: 'wood', tag: 'post', cam: false }),
  ],
  marks: { start: [0, 14, 46, N], edge: [0, 14, 32, N], land: [0, 8, -2, N], court: [0, 8, -10, N], arch: [0, 8, -17, S], mid: [0, 8, -27, N],
    puddle: [-9, 8, -16, W], egg: [-11.5, 8, -30, W], stair: [11.5, 8, -6, N], landing: [11.5, 16, -37, W], tower: [-6, 22, -37.5, W], air: [-12, 60, -45, 0] },
  props: { towerdoor: { kind: 'door', pos: [-10, 22, -37.5], yaw: E, size: [2, 3, 0.2] } },
  emitters: [{ fx: 'embers', pos: [0, 0, 15], size: [40, 20, 30] }, { fx: 'lava_bubbles', pos: [0, LAVA, 15], size: [40, 1, 25] }, { fx: 'ash', pos: [0, 14, -18], size: [26, 10, 28] }],
  env: { sun: { dir: [0.4, 0.5, 0.6] }, wind: [1, 0, 0.4], reverb: 'outdoor' } };
