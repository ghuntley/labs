// Raul's royal dressing salon.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';
export default {
  id: 'c-salon', look: 'palace-night', ambience: 'room', floor: 0, floorMat: 'wood', bounds: [-8, -2, -7, 8, 8, 7],
  colliders: [...room(-7, -6, 7, 6, 5.5),
    block(-2, -2.5, 1.3, 1.2, 1.3, { cam: false }), block(2, -2.5, 1.3, 1.2, 1.3, { cam: false }),
    block(0, -5.4, 3, 0.9, 1, { mat: 'wood', cam: false }), block(-6.4, 0, 1, 2.2, 4, { cam: false }), block(6.4, 1, 1, 0.9, 3, { mat: 'wood', cam: false }),
    pillar(4.8, -4.6, 0.4, 1.8, { cam: false }), pillar(-4.8, -4.6, 0.4, 1.8, { cam: false })],
  marks: { start: [0, 0, 3.5, N], center: [0, 0, 1, N], chairS: [-2, 0, -2.4, S], chairF: [2, 0, -2.4, S], raul: [0, 0, -0.6, N], bench: [0, 0, -4.2, N], donkey: [-1.5, 0, 1.5, 2.8], puss: [1.4, 0, 1.6, -2.8],
    rack: [-5, 0, 0, W], mirror: [5, 0, 1, E], revealS: [-1.3, 0, 0.5, S], revealF: [1.3, 0, 0.5, S], secret: [6, 0, 5, 0] },
  env: { interior: true, reverb: 0.25, sun: { intensity: 1.0 }, dress: { theme: 'palace', density: 0.3, skip: ['gifts'], keepOut: [[0, 0, 4]] } },
  cams: [[0, 2.6, 5.5, 0, 1.3, -3], [5, 2.5, 4, -4, 1.2, -2], [-5, 2.5, 3, 5, 1.5, 0]],
};
