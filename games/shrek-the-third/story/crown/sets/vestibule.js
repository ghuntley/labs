// The palace entrance hall where Rapunzel springs her trap. Doors south, gallery arch north.
// A prison cell for the closing shot sits off to the east at x = 60.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';
export const CELL = [60, 0, 0];
export default {
  id: 'c-vestibule', look: 'palace', ambience: 'palace', floor: 0, floorMat: 'stone', bounds: [-14, -5, -20, 70, 20, 20],
  colliders: [...room(-10, -14, 10, 12, 12), ...[-1, 1].flatMap(s => [block(s * 4, -7, 1.6, 8, 1.6), pillar(s * 3.6, 9.5, 0.6, 3, { cam: false }), pillar(s * 8.5, -2, 0.6, 8), pillar(s * 8.5, 4, 0.6, 8)]),
    ...room(56, -4, 64, 6, 6)],
  marks: { start: [0, 0, 6, N], center: [0, 0, 2, N], trap: [0, 0, -6, S], door: [0, 0, 10.5, N], cell: [60, 0, -1, S] },
  props: { doors: { kind: 'c-none', pos: [0, 0, 12], yaw: N, size: [4, 6, 0.3] } },
  env: { interior: true, reverb: 0.6, sun: { dir: [-0.7, 0.55, 0.3], color: '#ffc890', intensity: 2.2 }, ambient: { intensity: 0.8, color: '#a8a8c8', ground: '#6a5040' }, exposure: 1.0, contrast: 1.12, dress: [{ theme: 'palace', density: 0.4, bounds: [-10, -14, 10, 12], skip: ['gifts', 'cushions', 'roses'], decals: ['scuff'], keepOut: [[0, 1, 6]] }, { theme: 'dungeon', density: 0.6, bounds: [56, -4, 64, 6], maxHeight: 0.8 }] },
  emitters: [{ fx: 'dust_motes', pos: [0, 4, 0], size: [14, 6, 16] }],
  cams: [[0, 3, 9, 0, 3, -8], [3, 3, -9, 0, 2, 10], [61, 2, 4, 60, 1.8, -1]],
};
