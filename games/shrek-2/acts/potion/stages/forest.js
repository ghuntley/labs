// SHARED STAGE. Other acts rely on these mark, prop and variant names and on this rough layout.
// Keep names and keep marks within about a metre (a few metres outdoors). North is -Z.
import { walls, block, post, NORTH as N, SOUTH as S, EAST as E, WEST as W } from '../../../core/collide.js';
// Deep forest. A path winds north from z=50 to z=-50 around x=0. A clearing of radius 12 at the origin with a great oak to the north-east.
export default { id: 'forest', lighting: 'forest', ambience: 'forest', floor: 0, surface: 'dirt', bounds: [-50, -5, -60, 50, 50, 60],
  solids: [post(9, -9, 1.8, 14, { surface: 'wood' }), block(-6, 4, 2, 0.8, 1.4)],
  marks: { start: [0, 0, 45, N], path1: [3, 0, 28, N], path2: [-2, 0, 14, N], center: [0, 0, 0, N], oak: [7, 0, -6.5, N], perch: [7.5, 6, -7.5, -0.8], rock: [-6, 0, 5.4, S], bush: [-10, 0, -4, E], log: [5, 0, 6, W],
    exit: [0, 0, -45, N], path3: [2, 0, -25, N], a: [-3, 0, -3, S], b: [3, 0, -3, S], c: [0, 0, 5, N], hide: [-14, 0, 10, E] },
  variants: { day: {}, dark: { lighting: 'forest_dark', ambience: 'forest_dark' }, golden: { lighting: 'golden' }, storm: { lighting: 'storm', ambience: 'storm' }, night: { lighting: 'night', ambience: 'forest_dark' } } };
