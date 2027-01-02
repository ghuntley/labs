// SHARED SET (owner: quest; also used by crown). Keep these mark, prop and variant names
// and this rough layout: deck at y = 0, bow toward +Z, about 8 m wide and 26 m long, sea at y = -3.
import { fence, block, pillar, N, S, E, W } from '../../../core/kit.js';
export default {
  id: 'ship', look: 'sea', ambience: 'ship', floor: 0, floorMat: 'wood', water: -3, bounds: [-6, -10, -16, 6, 40, 16],
  colliders: [...fence(-3.8, -12, 3.8, 12), pillar(0, 2, 0.4, 20, { mat: 'wood' }), block(0, -10.5, 5, 3, 3, { mat: 'wood' })],
  marks: { start: [0, 0, -4, S], center: [1.5, 0, 0, S], bow: [0, 0, 10.5, S], stern: [2.8, 0, -8, N], helm: [0, 0, -7.5, S], wheel: [0, 0, -6.6, S], captain: [1.2, 0, -7.8, S],
    railL: [3.2, 0, 0, E], railR: [-3.2, 0, 0, W], railL2: [3.2, 0, 2, E], railR2: [-3.2, 0, 2, W], bunk1: [-2, 0, 5, E], bunk2: [-2, 0, 7, E], bunk3: [2, 0, 6, W], cabin: [0, 0, -8.6, S], mast: [1, 0, 2, W] },
  props: { wheel: { kind: 'wheel', pos: [0, 0, -6.8], size: [1.4, 1.6, 0.3] } },
  variants: { night: { look: 'night' }, dawn: { look: 'sea-dawn' }, dusk: { look: 'sea-dusk' }, storm: { look: 'storm', ambience: 'storm' }, harbour: { look: 'dusk', ambience: 'harbour' }, docked: { look: 'day', ambience: 'harbour' } },
};
