// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { room, block, S } from '../../../core/kit.js';
import { ship, stock } from './ship.js';
import { DRESS } from './dress.js';

// Cockpit facing +Z. Windshield at z = 2 (camera passes through it). A tunnel vista extends outside.
// Seated pilots: place at 'pilot'/'copilot' with pose 'sit' (or 'sit_drive') and mode 'fixed'.
export default {
  id: 'neb-cockpit', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-4, -2, -4, 4, 5, 4],
  colliders: [...room(-1.8, -2.5, 1.8, 2, 2.4, { mat: 'metal', skip: ['s'] }), block(0, 1.75, 3.6, 2.4, 0.5, { mat: 'metal', cam: false, shot: false })],
  anchors: { start: [0, 0, -1.8, S], pilot: [0.7, 0, 0.6, S], copilot: [-0.7, 0, 0.6, S], back_l: [0.6, 0, -0.8, S], back_r: [-0.6, 0, -0.8, S], hatch: [0, 0, -2.2, S],
    mid: [0, 0, -0.1, S], outside: [0, 3, 30, Math.PI] },
  props: { seat_l: { kind: 'seat', pos: [0.7, 0, 0.6], size: [0.7, 1, 0.7] }, seat_r: { kind: 'seat', pos: [-0.7, 0, 0.6], size: [0.7, 1, 0.7] }, radar: { kind: 'radar', pos: [0, 1, 1.5], size: [0.6, 0.4, 0.6] } },
  // The ship's shared balance, held a little darker and cooler in this cramped cabin.
  env: ship({ dress: DRESS['neb-cockpit'], finish: { weather: 1.2, wear: 1.5, damp: 0.4 }, ambient: { sky: '#5c98a4', intensity: 0.36 }, vol: { density: 0.01, lights: 0.7 }, key: 0.04, ev: [-2, 1.5],
    grade: { bands: [[0.55, 1.05], [0.68, 1.06], [0.84, 1.05], [0.96, 1.02], [1.0, 1.0]], balance: [0.96, 1.0, 1.05], sat: 0.85, warm: 0, teal: 0.5 },
    fill: { key: 0.7, rim: 0.9, color: '#f4f0ea', rimColor: '#98c8d0' } }),
  variants: {
    dark: { env: { dim: 0.4, exposure: -0.3, ev: [-2, 1.5], fill: { key: 0.5, rim: 1.0, color: '#d8e4e4', rimColor: '#88b8c0' } } },
    // Other acts light their scenes against the stock alarm look.
    alarm: { look: 'alarm', ambience: 'ship_alarm', env: stock() } },
  assets: ['assets/training/neb-cockpit.glb'], view: () => import('../view/neb-cockpit.js'),
};
