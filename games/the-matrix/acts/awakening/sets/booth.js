import { block, pillar, N, S, E, W } from '../../../core/kit.js';

// Wells and Lake. The street runs along Z. Pavement on the east side x 5..9, wall at x = 9.
// Trinity starts at the archway (z = 0) and races to the booth at z = 62. A viaduct crosses at z = 84.
export const BOOTH = [5.8, 0, 62];
export default {
  id: 'awk-booth', look: 'matrix-night', ambience: 'city_night', floor: 0, floorMat: 'concrete', bounds: [-40, -2, -60, 20, 40, 200],
  colliders: [
    { min: [9, 0, -60], max: [11, 30, 140], mat: 'stone' }, { min: [-13, 0, -60], max: [-11, 30, 140], mat: 'brick' },
    { min: [-11, 0, -8], max: [9, 5, -7], clip: true }, { min: [-11, 0, 76], max: [9, 5, 77], clip: true },
    { min: [4.6, 0, -7], max: [4.8, 3, 58], clip: true },
    block(8.2, 16, 1.2, 1.1, 1.8, { mat: 'metal', tag: 'vault', cam: false }), block(7.6, 31, 2.6, 1.0, 0.5, { mat: 'wood', tag: 'vault', cam: false }),
    block(6.0, 44, 1.6, 1.0, 1.2, { mat: 'wood', tag: 'vault', cam: false }),
    pillar(5.3, 10, 0.12, 6, { mat: 'metal', cam: false }), pillar(5.3, 38, 0.12, 6, { mat: 'metal', cam: false }), pillar(5.3, 66, 0.12, 6, { mat: 'metal', cam: false }),
  ],
  anchors: { start: [8.2, 0, 0, -0.6], booth: [5.8, 0, 62, E], booth_out: [6.9, 0, 62, W],
    smith: [3.2, 0, 57.5, N], jones: [1.6, 0, 57.2, N], brown: [4.8, 0, 57.2, N], cab: [3.4, 0, 60.5, W], inspect: [6.2, 0, 60.4, 0.6] },
  props: {
    booth: { kind: 'booth', pos: BOOTH, yaw: W, size: [1, 2.4, 1], mat: 'glass', breakable: true },
    truck: { kind: 'truck', pos: [-6, 0, 90], yaw: N, size: [2.6, 3.4, 9], mat: 'metal' },
    wreck: { kind: 'wreck', pos: [7.4, 0, 62.5], size: [3, 1, 4], visible: false, mat: 'glass' },
    handset: { kind: 'handset', pos: [5.2, 0, 59.4], yaw: 0.7, size: [0.06, 0.06, 0.22], visible: false },
  },
  emitters: [{ fx: 'fog', pos: [0, 1, 50], size: [20, 3, 80] }],
  env: { interior: false, sky: 'night', fog: 0.018, wet: 0.5 },
  layout: { booth: BOOTH, viaduct: 84, lamps: [10, 38, 66], obst: [[8.2, 16, 1.2, 1.1, 1.8, 'bin'], [7.6, 31, 2.6, 1.0, 0.5, 'barrier'], [6.0, 44, 1.6, 1.0, 1.2, 'crates']] },
};
