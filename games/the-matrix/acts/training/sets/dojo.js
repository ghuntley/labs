// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

export default {
  id: 'dojo', look: 'dojo', ambience: 'dojo', floor: 0, floorMat: 'wood', bounds: [-9, -2, -9, 9, 8, 9],
  colliders: [...room(-8, -8, 8, 8, 5, { mat: 'wood' }), ...[[-5, -5], [5, -5], [-5, 5], [5, 5]].map(([x, z], i) => pillar(x, z, 0.2, 5, { mat: 'wood', id: 'post' + i }))],
  anchors: { start: [0, 0, -3, S], center: [0, 0, 0, S], neo: [0, 0, -2.5, S], morpheus: [0, 0, 2.5, N], a: [4, 0, 4, N], b: [-4, 0, 4, N], c: [4, 0, -4, S], d: [-4, 0, -4, S] },
  props: {}, env: { interior: true },
};
