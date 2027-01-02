import { room, block, N, S, E, W } from '../../../core/kit.js';

// Interrogation room x -2.6..2.6, z -2.6..2.6, ceiling 3. Door on the east wall. Neo sits south facing north.
// The CCTV wall stands apart at x = 30, facing +Z.
export default {
  id: 'awk-interrogation', look: 'interrogation', ambience: 'hum', floor: 0, floorMat: 'tile', bounds: [-5, -2, -5, 36, 6, 8],
  colliders: [
    ...room(-2.6, -2.6, 2.6, 2.6, 3, { gaps: [{ side: 'e', at: 1.2, w: 1.1, h: 2.2 }] }),
    ...room(2.8, 0.2, 5, 2.2, 3, { skip: 'w' }),
    block(0, 0, 1.9, 0.76, 0.96, { mat: 'metal', cam: false }),
  ],
  anchors: { start: [0, 0, 0.95, N], neo: [0, 0, 0.95, N], smith: [0, 0, -0.95, S], outside: [4.2, 0, 1.2, W], outside2: [4.6, 0, 0.8, W], outside3: [4.6, 0, 1.6, W],
    door_in: [2, 0, 1.2, W], brown: [-1.7, 0, -1.6, 0.8], jones: [1.7, 0, -1.5, -0.8], table: [0, 0.76, 0, E], hold1: [-0.55, 0, 0.9, N], hold2: [-0.45, 0, -0.9, S], hold3: [1.35, 0, 0, W] },
  props: {
    chair_n: { kind: 'chair', pos: [0, 0, 0.95], yaw: N, size: [0.5, 0.9, 0.5], mat: 'metal' },
    chair_s: { kind: 'chair', pos: [0, 0, -0.95], yaw: S, size: [0.5, 0.9, 0.5], mat: 'metal' },
    door: { kind: 'door', pos: [2.7, 0, 1.2], yaw: W, size: [1.1, 2.2, 0.06], mat: 'metal' },
    dossier: { kind: 'dossier', pos: [0.1, 0.76, -0.15], yaw: N, size: [0.26, 0.09, 0.32], visible: false },
    case: { kind: 'case', pos: [0.75, 0.76, -0.3], yaw: 0.4, size: [0.1, 0.04, 0.2], visible: false },
    bug: { kind: 'bug', pos: [0, 1.3, 0], size: [0.05, 0.05, 0.2], visible: false, mat: 'metal' },
  },
  env: { interior: true, reverb: 'small', giBox: [-3, -0.5, -3, 5.2, 3.3, 3], probes: [{ pos: [0, 1.6, 0], box: [-2.6, 0, -2.6, 2.6, 3, 2.6] }] },
  layout: { cctv: [30, 1.6, 0], cam: [-2.4, 2.85, 2.4] },
};
