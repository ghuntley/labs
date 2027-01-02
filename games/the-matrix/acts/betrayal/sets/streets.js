// Industrial back streets on the way to Franklin and Erie.
// Main street along X (z -7..7). An alley leaves north at x = 20, turns east at z = -34
// and ends at the TV repair shop around (58, -34).
import { plan, N, S, E, W } from './plan.js';

const P = plan();
P.slab('asphalt', -40, -0.3, -7, 50, 0, 7, { solid: false, road: 1 });
P.slab('sidewalk', -40, 0, -7, 50, 0.15, -4.5, { solid: false });
P.slab('sidewalk', -40, 0, 4.5, 50, 0.15, 7, { solid: false });
P.slab('asphalt', 17, -0.3, -37, 23, 0, -7, { solid: false });
P.slab('asphalt', 23, -0.3, -37, 62, 0, -31, { solid: false });
// Blocks.
P.slab('warehouse', -40, 0, -45, 17, 16, -7, { mat: 'concrete', bay: -7, faces: 'se' });
P.slab('warehouse', 23, 0, -31, 50, 12, -7, { mat: 'brick', faces: 'swn', brick: 1 });
P.slab('warehouse', -40, 0, 7, 50, 20, 30, { mat: 'concrete', faces: 'n' });
P.slab('warehouse', -40, 0, -70, 50, 14, -37, { mat: 'brick', faces: 's', brick: 1 });
P.slab('warehouse', 50, 0, -70, 80, 14, -37, { mat: 'brick', faces: 's', brick: 1, shop: 56 });
P.slab('warehouse', 50, 0, -31, 80, 12, -7, { mat: 'brick', faces: 'n', brick: 1 });
P.slab('warehouse', 62, 0, -37, 80, 12, -31, { mat: 'brick', faces: 'w', brick: 1 });
P.clip(-30, 0, -7, -29.8, 6, 7); P.clip(40, 0, -7, 40.2, 6, 7);
P.slab('farblock', -70, 0, -40, -60, 40, 40, { solid: false });
P.slab('farblock', 90, 0, -40, 100, 45, 40, { solid: false });

P.item('van', -7, -4.6, [2.2, 2.4, 5.2], 1.35, { mat: 'metal', wreck: 1 });
P.item('wreckcar', -12.5, -3.6, [1.9, 1.3, 4.4], 2.0, { mat: 'metal' });
P.item('pole', 4, -5, [0.35, 9, 0.35], 0);
P.item('pole', -18, -5, [0.35, 9, 0.35], 0);
P.item('pole', 30, 5, [0.35, 9, 0.35], 0);
P.item('payphone', 6.5, -6.7, [0.8, 2.1, 0.5], S, { mat: 'metal' });
P.item('parked', -20, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 1 });
P.item('parked', 12, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 2 });
P.item('parked', 32, -3.6, [1.9, 1.45, 4.6], E, { mat: 'metal', c: 3 });
P.item('hydrant', 14, -5, [0.4, 0.8, 0.4], 0, { mat: 'metal' });
// Alley obstacles to vault or weave around.
P.item('dumpster', 18.2, -14, [2.2, 1.4, 1.4], E, { mat: 'metal', tag: 'cover' });
P.item('barrier', 21.2, -20, [3.4, 0.95, 0.5], 0, { tag: 'vault' });
P.item('crates', 18.3, -26, [2.2, 1.0, 1.2], E, { tag: 'vault' });
P.item('gate', 20, -29.5, [6, 2.6, 0.1], S, { solid: false, gap: 2.4 });
P.col({ min: [17, 0, -29.6], max: [18.8, 2.6, -29.4], mat: 'metal' }); P.col({ min: [21.2, 0, -29.6], max: [23, 2.6, -29.4], mat: 'metal' });
P.item('dumpster', 30, -36, [2.2, 1.4, 1.4], S, { mat: 'metal', tag: 'cover' });
P.item('barrier', 36, -32.8, [3.4, 0.95, 0.5], E, { tag: 'vault' });
P.item('crates', 42, -35.8, [2.0, 1.0, 1.4], 0.2, { tag: 'vault' });
P.item('dumpster', 47, -32, [2.2, 1.4, 1.4], N, { mat: 'metal', tag: 'cover' });
P.item('bags', 22.3, -11, [1.2, 0.6, 1], 0.3, { solid: false });
P.item('bags', 33, -36.3, [1.2, 0.6, 1], 1.3, { solid: false });
P.item('litter', 20, -22, [5.5, 0.02, 28], 0, { n: 40 });
P.item('litter', 42, -34, [38, 0.02, 5.5], 0, { n: 40 });
P.item('puddles', 20, -22, [5, 0.01, 26], 0, { n: 6 });
P.item('puddles', 42, -34, [36, 0.01, 5], 0, { n: 6 });
P.light([-7, 2.5, -3.5], '#ff8a3a', 20, 14);

export default P.done({
  id: 'btr-streets', look: 'matrix-day', ambience: 'city_day', floorMat: 'concrete',
  bounds: [-40, -2, -45, 70, 40, 12],
  env: { sky: 'overcast', sun: { dir: [0.3, -1, -0.4], color: '#eef2ea', intensity: 2.0 }, fog: { color: '#a4aea8', density: 0.012 }, wet: 0.3, reverb: 'street' },
  anchors: {
    start: [2, 0, 1.5, -2.2],
    manhole: [2, 0, 1.5, -2.2], cy_call: [5.6, 0, -5.6, -1.9],
    crew0: [20, 0, -9, N], crew1: [21.2, 0, -9.8, -2.4], crew2: [18.8, 0, -8.2, 2.8], crew3: [21.5, 0, -8, -2.6],
    cp1: [20, 0, -17, N], cp2: [20, 0, -33.5, E], cp3: [39, 0, -34, E],
    shop: [56, 0, -35.8, N], shop2: [54.8, 0, -34.8, N], shop3: [57.2, 0, -34.6, N], shop4: [56, 0, -33.6, N],
    cop1: [34, 0, -1, W], cop2: [-14, 0, 1, E],
  },
  props: {
    manhole: { kind: 'manhole', pos: [2, 0, 1.5], size: [0.8, 0.05, 0.8], state: 0 },
    cruiser: { kind: 'cruiser', pos: [-28, 0, 1.2], yaw: E, size: [2.0, 1.5, 5.0], mat: 'metal' },
    truck: { kind: 'truck', pos: [-30, 0, 1.5], yaw: E, size: [2.5, 3.4, 8], visible: false, mat: 'metal' },
  },
  emitters: [{ fx: 'fire', pos: [-7, 1.6, -4.6], scale: 1.8 }, { fx: 'smoke', pos: [-7, 3.2, -4.6], scale: 2.2, color: '#222222' }, { fx: 'steam', pos: [26, 0.2, -36.5], scale: 0.8 }],
});
