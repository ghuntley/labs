// Inside the Poisoned Apple. Bar along the north wall, entrance south.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';
export const TABLES = [[-7, 5], [6.5, 5.5], [-2.5, 7.5], [9, -3.5]];
export default {
  id: 'c-tavern', look: 'tavern', ambience: 'tavern', floor: 0, floorMat: 'wood', bounds: [-14, -2, -11, 14, 9, 11],
  colliders: [...room(-13, -10, 13, 10, 6.5, { mat: 'wood' }),
    block(0, -6.8, 10, 1.15, 1, { mat: 'wood', cam: false }), { min: [-5, 0, -10], max: [5, 4, -7.3], clip: true },
    block(-8, -3, 3, 0.95, 1.7, { mat: 'wood', cam: false }),
    { min: [7, 0, -10], max: [13, 0.4, -6], mat: 'wood' }, block(11, -9.2, 1.8, 1.5, 0.8, { y: 0.4, mat: 'wood', cam: false }),
    pillar(8.5, 1, 0.5, 1, { cam: false }),
    block(-12.4, 3, 1.2, 3, 3.6),
    ...TABLES.map(([x, z]) => pillar(x, z, 0.9, 0.85, { mat: 'wood', cam: false })),
    ...[[-4.5, 1.5], [4.5, 1.5]].map(([x, z]) => pillar(x, z, 0.3, 6, { mat: 'wood', cam: false }))],
  marks: { start: [0, 0, 8.5, N], center: [0, 0, 0, N], bar: [0, 0, -5.4, N], mabel: [0, 0, -8.2, S], onBar: [0, 1.15, -6.8, S],
    tree: [3.2, 0, 8.3, -1.2], singer: [9, 0.4, -7.2, -0.5], hook: [11, 0.4, -8.2, N], queen: [-8, 0, -1.4, N], witch: [-8, 0, -4.6, S], horseman: [-5.6, 0, -3.2, W],
    stromboli: [-7, 0, 6.4, N], rumple: [6.5, 0, 6.9, N], redhood: [-3.9, 0, 7.5, E], cyclops: [8.5, 0, 1, W], wrestle: [9, 0, -2.1, N], wrestleC: [9, 0, -4.9, S],
    pirate1: [-5.6, 0, 5, W], pirate2: [7.9, 0, 5.5, W], dwarf1: [6.5, 0, -0.5, 2.2], dwarf2: [10.5, 0, 2.5, -2.2], secret: [-7.5, 0, -8.8, 0] },
  props: { bull: { kind: 'c-bull', pos: [8.5, 0.6, 1], yaw: W, size: [1, 1.2, 2] } },
  env: { interior: true, reverb: 0.25, fog: { density: 0.014 }, exposure: 1.5, ambient: { intensity: 0.8, color: '#9a8078' }, sun: { intensity: 0.4 }, dress: { theme: 'tavern', density: 0.4, maxHeight: 1.4, keepOut: [[0, 0, 5], [0, -5, 3]] } },
  assets: ['assets/crown/piano.glb', 'assets/crown/pooltable.glb', 'assets/crown/bull.glb', 'assets/crown/skull.glb'],
  cams: [[0, 3, 9, 0, 2, -8], [-4, 2.5, 3, 9, 1.5, -6], [4, 2.5, -4, -9, 1.5, 2]],
};
