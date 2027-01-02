// Sets owned by the core: a test meadow and an empty stage.
import { scatter, pillar, block } from './kit.js';
export const MEADOW_TREES = scatter(40, [-45, -45, 45, 45], { seed: 3, gap: 5, avoid: [[0, 0, 24]] });
export default {
  blank: { id: 'blank', look: 'night', ambience: 'none', bounds: [-50, -50, -50, 50, 50, 50], floor: 0, colliders: [], marks: { start: [0, 0, 0, 0], center: [0, 0, 0, 0] }, env: { empty: true, sky: '#000000' } },
  meadow: {
    id: 'meadow', look: 'day', ambience: 'garden', bounds: [-40, -5, -40, 40, 40, 40], floor: 0, floorMat: 'grass',
    colliders: [...MEADOW_TREES.map(([x, z]) => pillar(x, z, 0.5, 6, { mat: 'wood', cam: false })), block(9, 6, 3, 1, 1.5, { mat: 'wood' }), pillar(-9, 8, 1.3, 2)],
    marks: { start: [0, 0, -6, 0], center: [0, 0, 0, 0], a: [5, 0, 6, Math.PI], b: [-5, 0, 6, Math.PI], c: [0, 0, 10, Math.PI], d: [10, 0, -4, -Math.PI / 2], friend: [2.5, 0, -4, -1.2] },
    props: { crate1: { kind: 'crate', pos: [-4, 0, 0], size: [1, 1, 1], solid: true, breakable: true, coins: 4 }, crate2: { kind: 'barrel', pos: [-5.5, 0, 1], size: [0.7, 1, 0.7], solid: true, breakable: true, coins: 4 } },
    view: () => import('../app/meadow.view.js'),
  },
};
