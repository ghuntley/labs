// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Cockpit facing +Z. Windshield at z = 2.
export default {
  id: 'neb-cockpit', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-4, -2, -4, 4, 5, 4],
  colliders: room(-1.8, -2.5, 1.8, 2, 2.4, { mat: 'metal' }),
  anchors: { start: [0, 0, -1.8, S], pilot: [0.7, 0, 0.6, S], copilot: [-0.7, 0, 0.6, S], back_l: [0.6, 0, -0.8, S], back_r: [-0.6, 0, -0.8, S], hatch: [0, 0, -2.2, S] },
  props: { seat_l: { kind: 'seat', pos: [0.7, 0, 0.6], size: [0.7, 1, 0.7] }, seat_r: { kind: 'seat', pos: [-0.7, 0, 0.6], size: [0.7, 1, 0.7] }, radar: { kind: 'radar', pos: [0, 1, 1.5], size: [0.6, 0.4, 0.6] } },
  env: { interior: true }, variants: { dark: { env: { dim: 0.15 } }, alarm: { look: 'alarm', ambience: 'ship_alarm' } },
};
