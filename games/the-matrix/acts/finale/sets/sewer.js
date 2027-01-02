// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Exterior of the Nebuchadnezzar in the tunnels. The tunnel runs along Z; the ship hovers at the origin facing +Z.
// The owner also registers shared models 'neb' and 'sentinel' in acts/finale/index.js (export const models).
export default {
  id: 'sewer', look: 'real-world', ambience: 'sewer', floor: -20, floorMat: 'water', bounds: [-80, -40, -400, 80, 80, 400], killY: -60,
  colliders: [],
  anchors: { start: [0, 0, -40, S], ship: [0, 0, 0, S], ahead: [0, 5, 120, N], behind: [0, 5, -120, S], above: [0, 25, 10, S], side: [30, 0, 0, W], below: [0, -18, 0, S] },
  props: { ship: { kind: 'neb', model: 'neb', pos: [0, 0, 0], size: [14, 12, 40] } },
  env: { sky: 'black', fog: 0.02 }, variants: { landed: { anchors: { ship: [0, -12, 0, S] }, props: { ship: { kind: 'neb', model: 'neb', pos: [0, -12, 0], size: [14, 12, 40] } } }, attack: { look: 'alarm' } },
};
