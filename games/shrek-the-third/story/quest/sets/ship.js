// SHARED SET (owner: quest; also used by crown). Keep these mark, prop and variant names
// and this rough layout: deck at y = 0, bow toward +Z, about 8 m wide and 26 m long, sea at y = -3.
import { fence, block, pillar, N, S, E, W } from '../../../core/kit.js';
import { rng } from '../../../core/math.js';

// Sea stacks for the steering run in `shipwreck`: [x, z, radius, height] in the moving outside world.
// The channel |x| < 16 stays clear; hazards inside it are placed by the chapter.
export const REEF = [];
{ const r = rng(48); for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1, z = 20 + i * 11 + r() * 8; REEF.push([side * r.range(30, 110), z, r.range(4, 11), r.range(14, 42)]); } }
export default {
  id: 'ship', look: 'sea', ambience: 'ship', floor: 0, floorMat: 'wood', water: -3, bounds: [-6, -10, -16, 6, 40, 16],
  colliders: [...fence(-3.8, -12, 3.8, 12), pillar(0, 2, 0.4, 20, { mat: 'wood' }), block(0, -10.5, 5, 3, 3, { mat: 'wood' })],
  marks: { start: [0, 0, -4, S], center: [1.5, 0, 0, S], bow: [0, 0, 10.5, S], stern: [2.8, 0, -8, N], helm: [0, 0, -7.5, S], wheel: [0, 0, -6.6, S], captain: [1.2, 0, -7.8, S],
    railL: [3.2, 0, 0, E], railR: [-3.2, 0, 0, W], railL2: [3.2, 0, 2, E], railR2: [-3.2, 0, 2, W], bunk1: [-2, 0, 5, E], bunk2: [-2, 0, 7, E], bunk3: [2, 0, 6, W], cabin: [0, 0, -8.6, S], mast: [1, 0, 2, W] },
  // wheel.state is the turn of the wheel in radians. data: {off, dx, dy, tilt, gone} lift it off its post.
  props: { wheel: { kind: 'wheel', pos: [0, 0, -6.8], size: [1.4, 1.6, 0.3] } },
  assets: ['assets/quest/ship.glb'], env: { shadowRange: 22 },
  shots: [[26, 9, 30, 0, 5, 0], [-2.5, 2.2, -5.5, 1, 1.5, 8], [2.5, 2.4, 6, 0, 1.5, -9], [-22, 3, -26, 0, 6, 0], [1.8, 1.8, -4.6, 0, 1.1, -6.8], [0, 30, 14, 0, 0, 0]],
  view: () => import('./ship.view.js'),
  variants: { night: { look: 'night' }, dawn: { look: 'sea-dawn' }, dusk: { look: 'sea-dusk' }, storm: { look: 'storm', ambience: 'storm' }, harbour: { look: 'dusk', ambience: 'harbour' }, docked: { look: 'day', ambience: 'harbour' } },
};
