// SHARED SET. Other acts rely on these anchor, prop and variant names and on this rough layout.
// Keep every anchor listed here within about a metre of its place, or update core consumers via the lead.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Main deck. Chairs ring the central core; chair0 Neo, chair1 Morpheus, chair2 Trinity, chair3 Cypher, chair4 Apoc, chair5 Switch/Mouse.
// An actor lying in chairN is placed at anchor chairN with pose 'lie_chair' and mode 'fixed'.
export default {
  id: 'neb-core', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-10, -2, -10, 10, 10, 10],
  colliders: [...room(-8, -8, 8, 8, 6, { mat: 'metal' }), pillar(0, 0, 1.6, 6, { mat: 'metal' }), block(0, -6.6, 3, 1.1, 1, { mat: 'metal' })],
  anchors: { start: [6.5, 0, 5, -2.4], ladder: [6.5, 0, 6.5, N], operator: [0, 0, -5.6, N], console: [0, 0, -6.6, S], beside0: [3.2, 0, 3.4, -2.2], beside1: [4.6, 0, -1.3, W],
    a: [-5.5, 0, 4, 2.2], b: [5.5, 0, -4, -0.9], c: [-5.5, 0, -4, 0.9], d: [-1.5, 0, -5, 0.3], e: [1.5, 0, -5, -0.3], emp: [2.2, 0, -6.2, N],
    chair0: [1.8, 0, 3.12, 0.524],
    chair1: [3.6, 0, 0.0, 1.571],
    chair2: [1.8, 0, -3.12, 2.618],
    chair3: [-1.8, 0, -3.12, 3.665],
    chair4: [-3.6, 0, -0.0, 4.712],
    chair5: [-1.8, 0, 3.12, 5.76] },
  props: { chair0: { kind: 'jackchair', pos: [1.8, 0, 3.12], yaw: 0.524, size: [0.8, 0.8, 1.9] },
    chair1: { kind: 'jackchair', pos: [3.6, 0, 0.0], yaw: 1.571, size: [0.8, 0.8, 1.9] },
    chair2: { kind: 'jackchair', pos: [1.8, 0, -3.12], yaw: 2.618, size: [0.8, 0.8, 1.9] },
    chair3: { kind: 'jackchair', pos: [-1.8, 0, -3.12], yaw: 3.665, size: [0.8, 0.8, 1.9] },
    chair4: { kind: 'jackchair', pos: [-3.6, 0, -0.0], yaw: 4.712, size: [0.8, 0.8, 1.9] },
    chair5: { kind: 'jackchair', pos: [-1.8, 0, 3.12], yaw: 5.76, size: [0.8, 0.8, 1.9] },
    screens: { kind: 'screens', pos: [0, 1.1, -7], size: [3, 1.6, 0.3] } },
  env: { interior: true },
  variants: { night: { look: 'real-world', env: { dim: 0.4 } }, alarm: { look: 'alarm', ambience: 'ship_alarm' }, wrecked: { look: 'alarm', ambience: 'ship_alarm', env: { wrecked: true } }, dark: { env: { dim: 0.15 }, ambience: 'hum' } },
};
