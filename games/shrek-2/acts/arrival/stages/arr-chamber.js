// The highest room of the tallest tower. x -7..7, z -8..8. Door south. Canopied bed on a dais to the north.
import { walls, block, NORTH as N, SOUTH as S } from '../../../core/collide.js';
import { box } from '../lib/geo.js';

export default { id: 'arr-chamber',
  assets: ['assets/arrival/arr-chamber.glb'], view: () => import('./arr-chamber.view.js'),
  lighting: 'keep', ambience: 'keep', floor: 0, surface: 'stone', bounds: [-8, -2, -9, 8, 10, 9],
  solids: [...walls(-7, -8, 7, 8, 8),
    box(-3.6, 0, -8, 3.6, 0.25, -1.6), box(-3, 0, -8, 3, 0.5, -2.2),
    block(0, -5.2, 2.8, 0.7, 3.2, { y: 0.5, surface: 'fabric', cam: false })],
  marks: { start: [0, 0, 7, N], mid: [0, 0, 2, N], veil: [0, 0.5, -2.9, N], bed: [0, 1.2, -5.4, S] },
  props: { veil: { kind: 'veil', pos: [0, 0.5, -3.4], size: [3.6, 3.6, 0.1] } },
  emitters: [{ fx: 'torch', pos: [-5, 3, -7.6] }, { fx: 'torch', pos: [5, 3, -7.6] }, { fx: 'dust_motes', pos: [0, 3, 0], size: [10, 5, 12] }],
  env: { interior: true, reverb: 'cathedral', sun: { dir: [-0.6, 0.7, -0.4], intensity: 1.6 }, fog: { density: 0.008, max: 0.4 } } };
