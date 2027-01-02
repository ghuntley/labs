// SHARED SET. Other acts rely on these anchor, prop and variant names and on this layout.
// Every placeholder anchor, prop and variant keeps its name and position. See ../README.md.
import { room, block, pillar, N, S, E, W } from '../../../core/kit.js';
import { deck, stock } from './ship.js';
import { DRESS } from './dress.js';

// Main deck. Chairs ring the central core (radius 1.6); chair0 Neo, chair1 Morpheus, chair2 Trinity, chair3 Cypher,
// chair4 Apoc, chair5 Switch, chair6 Mouse. An actor lying in chairN is placed at anchor chairN with pose 'lie_chair' and mode 'fixed'.
// besideN: standing spot beside chairN. headN: standing spot beside the head end of chairN. Both face the chair.
// Operator console against the -Z wall. Ceiling 6 m. Hull corners are chamfered beyond |x|+|z| = 14.4.
const CH = [[1.8, 3.12, 0.524], [3.6, 0.0, 1.571], [1.8, -3.12, 2.618], [-1.8, -3.12, 3.665], [-3.6, -0.0, 4.712], [-1.8, 3.12, 5.76], [0, 4.1, 0]];
const r2 = v => Math.round(v * 100) / 100;
// offset in chair frame: l = toward the occupant's left, f = toward the feet
const at = ([x, z, yaw], l, f) => { const px = x + Math.cos(yaw) * l + Math.sin(yaw) * f, pz = z - Math.sin(yaw) * l + Math.cos(yaw) * f; return [r2(px), 0, r2(pz), r2(Math.atan2(x + Math.sin(yaw) * f * 0.6 - px, z + Math.cos(yaw) * f * 0.6 - pz))]; };
const side = [1, -1, 1, -1, 1, -1, 1];
const anchors = { start: [6.5, 0, 5, -2.4], ladder: [6.5, 0, 6.5, N], operator: [0, 0, -5.6, N], console: [0, 0, -6.6, S],
  a: [-5.5, 0, 4, 2.2], b: [5.5, 0, -4, -0.9], c: [-5.5, 0, -4, 0.9], d: [-1.5, 0, -5, 0.3], e: [1.5, 0, -5, -0.3], emp: [2.2, 0, -6.2, N] };
const props = {};
CH.forEach((c, i) => {
  anchors['chair' + i] = [c[0], 0, c[1], c[2]];
  anchors['beside' + i] = at(c, side[i] * 1.15, 0.5);
  anchors['head' + i] = i === 6 ? [-0.85, 0, 3.75, 1.75] : i === 0 ? [2.45, 0, 2.3, -1.0] : i === 5 ? [-2.45, 0, 2.3, 1.0] : at(c, side[i] * 1.0, -0.55);
  props['chair' + i] = { kind: 'jackchair', pos: [c[0], 0, c[1]], yaw: c[2], size: [0.8, 0.8, 1.9] };
});
Object.assign(anchors, {
  beside0: [3.2, 0, 3.4, -2.2], beside1: [4.6, 0, -1.3, W],
  breach: [-4, 6, 2, 0], breach_floor: [-4.6, 0, 2.4, 1.1],
  body: [-2.9, 0, -6.3, 1.2], stash: [-6.9, 0, 5.3, -2.4], stash2: [6.9, 0, -5.3, 0.75],
  plaque: [-6.8, 0, 0, W], core_front: [0, 0, -2.3, S], ladder_up: [-6.9, 0, -2.6, W], gather: [5, 0, 2.2, -1.9],
});
props.screens = { kind: 'screens', pos: [0, 1.1, -7], size: [3, 1.6, 0.3] };
const chamfer = (sx, sz) => ({ box: [sx * 7.4, 3, sz * 7.4, 4, 6, 0.5], yaw: Math.atan2(sx, sz), mat: 'metal' });
export default {
  id: 'neb-core', look: 'real-world', ambience: 'ship', floor: 0, floorMat: 'metal', bounds: [-10, -2, -10, 10, 10, 10],
  colliders: [...room(-8, -8, 8, 8, 6, { mat: 'metal' }), pillar(0, 0, 1.6, 6, { mat: 'metal' }), block(0, -6.6, 3, 1.1, 1, { mat: 'metal' }),
    chamfer(1, 1), chamfer(1, -1), chamfer(-1, 1), chamfer(-1, -1)],
  anchors, props,
  // Other acts light their scenes here with the room's own lamps and character fill.
  env: deck({ dress: DRESS['neb-core'], fxShare: 0.6, fill: { key: 0.75, rim: 1.1, color: '#eceeee' } }),
  assets: ['assets/training/neb-core.glb'], view: () => import('../view/neb-core.js'),
  emitters: [{ fx: 'dust_motes', pos: [0, 2.5, 0], size: [12, 5, 12] }],
  variants: { night: { look: 'real-world', env: { dim: 0.4, key: 0.05, ev: [-2, 2], grade: { bands: [[0.45, 0.9], [0.45, 0.95], [0.5, 1.05], [0.55, 1.05], [0.68, 1.15]], strength: 0.8, balance: [0.95, 1.0, 1.04], contrast: 1.2, sat: 0.95, skin: 0.5, warm: -0.2, teal: 0.6 } } }, alarm: { look: 'alarm', ambience: 'ship_alarm', env: stock() }, wrecked: { look: 'alarm', ambience: 'ship_alarm', env: stock({ wrecked: true }), emitters: [{ fx: 'sparks', pos: [-4, 5.3, 2], dir: [0, -1, 0] }, { fx: 'smoke', pos: [-6.4, 0.6, -0.5], scale: 0.8, opacity: 0.5 }, { fx: 'fire', pos: [-6.6, 0, -0.5], radius: 0.4, smoke: 0.5 }] }, dark: { env: stock({ dim: 0.15 }), ambience: 'hum' } },
};
