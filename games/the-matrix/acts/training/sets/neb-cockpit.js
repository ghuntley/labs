// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { room, block, S } from '../../../core/kit.js';

// Cockpit facing +Z. Windshield at z = 2 (camera passes through it). A tunnel vista extends outside.
// Seated pilots: place at 'pilot'/'copilot' with pose 'sit' (or 'sit_drive') and mode 'fixed'.
export default {
  id: 'neb-cockpit', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-4, -2, -4, 4, 5, 4],
  colliders: [...room(-1.8, -2.5, 1.8, 2, 2.4, { mat: 'metal', skip: ['s'] }), block(0, 1.75, 3.6, 2.4, 0.5, { mat: 'metal', cam: false, shot: false })],
  anchors: { start: [0, 0, -1.8, S], pilot: [0.7, 0, 0.6, S], copilot: [-0.7, 0, 0.6, S], back_l: [0.6, 0, -0.8, S], back_r: [-0.6, 0, -0.8, S], hatch: [0, 0, -2.2, S],
    mid: [0, 0, -0.1, S], outside: [0, 3, 30, Math.PI] },
  props: { seat_l: { kind: 'seat', pos: [0.7, 0, 0.6], size: [0.7, 1, 0.7] }, seat_r: { kind: 'seat', pos: [-0.7, 0, 0.6], size: [0.7, 1, 0.7] }, radar: { kind: 'radar', pos: [0, 1, 1.5], size: [0.6, 0.4, 0.6] } },
  env: { interior: true }, variants: { dark: { env: { dim: 0.3, exposure: -0.8, fill: { key: 0.45, rim: 1.2, color: '#a8c8f0', rimColor: '#70b0ff' } } }, alarm: { look: 'alarm', ambience: 'ship_alarm' } },
  assets: ['assets/training/neb-cockpit.glb'], view: () => import('../view/neb-cockpit.js'),
};
