// Industrial back streets on the way to Franklin and Erie.
// Main street along X (z -7..7). A west alley (x = -33) opens onto it. The escape runs east along the street,
// north up the alley at x = 20, east at z = -34, north again at x = 59 and west at z = -63 to the TV repair shop.
import { plan, N, S, E, W } from './plan.js';

const P = plan();
P.slab('asphalt', -60, -0.3, -7, 60, 0, 7, { solid: false, road: 1 });
P.slab('sidewalk', -60, 0, -7, -36, 0.15, -4.5, { solid: false, ext: -1 });
P.slab('sidewalk', -30, 0, -7, 17, 0.15, -4.5, { solid: false });
P.slab('sidewalk', 23, 0, -7, 60, 0.15, -4.5, { solid: false, ext: 1 });
P.slab('sidewalk', -60, 0, 4.5, 60, 0.15, 7, { solid: false, ext: 2 });
const lane = (x0, z0, x1, z1) => P.slab('asphalt', x0, -0.3, z0, x1, 0, z1, { solid: false });
lane(-36, -34, -30, -7); lane(17, -37, 23, -7); lane(23, -37, 62, -31); lane(56, -66, 62, -37); lane(28, -66, 56, -60);
// Blocks. `span` limits the dressed part of a face.
const block = (x0, z0, x1, z1, h, faces, o = {}) => P.slab('warehouse', x0, 0, z0, x1, h, z1, { mat: o.brick ? 'brick' : 'concrete', faces, ...o });
block(-70, -37, -36, -7, 15, 'se', { brick: 2, alley: 'e' });
block(-36, -37, -30, -34, 15, 's', { brick: 2, alley: 's' });
block(-30, -37, 17, -7, 16, 'sew', { bay: -7, alley: 'ew' });
block(23, -31, 70, -7, 12, 'swn', { brick: 1, alley: 'wn', span: { n: [23, 62] } });
block(-70, 7, 70, 30, 20, 'n', { shops: 1 });
block(-70, -90, 28, -37, 14, 'se', { brick: 1, alley: 'se', span: { s: [17, 28], e: [-66, -60] } });
block(28, -60, 56, -37, 14, 'sne', { brick: 1, alley: 'sne' });
block(28, -90, 62, -66, 14, 's', { brick: 3, alley: 's', shop: 36 });
block(62, -90, 80, -31, 13, 'w', { brick: 3, alley: 'w', span: { w: [-66, -31] } });
P.clip(-48, 0, -7, -47.8, 6, 7); P.clip(40, 0, -7, 40.2, 6, 7);
P.slab('farblock', -130, 0, -40, -120, 40, 40, { solid: false });
P.slab('farblock', 130, 0, -40, 140, 45, 40, { solid: false });

// The crash.
P.item('van', -7, -4.6, [2.2, 2.4, 5.2], 1.35, { mat: 'metal', wreck: 1 });
P.item('wreckcar', -12.5, -3.6, [1.9, 1.3, 4.4], 2.0, { mat: 'metal' });
for (const x of [-40, -18, 4, 26]) P.item('pole', x, -5, [0.35, 9, 0.35], 0);
for (const x of [-29, -7, 15, 37]) P.item('pole', x, 5, [0.35, 9, 0.35], 0);
P.item('payphone', 6.5, -6.7, [0.8, 2.1, 0.5], S, { mat: 'metal' });
P.item('parked', -22, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 1 });
P.item('parked', 12, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 2 });
P.item('parked', 32, -3.6, [1.9, 1.45, 4.6], E, { mat: 'metal', c: 3 });
P.item('parked', -42, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 0 });
P.item('parked', -25, -3.5, [1.9, 1.45, 4.6], E, { mat: 'metal', c: 2 });
P.item('boxtruck', -2, 3.3, [2.4, 3.3, 7], W, { mat: 'metal' });
P.item('parked', 44, 3.4, [1.9, 1.45, 4.6], W, { mat: 'metal', c: 1 });
P.item('hydrant', 14, -5, [0.4, 0.8, 0.4], 0, { mat: 'metal' });
P.item('hydrant', -14, 5, [0.4, 0.8, 0.4], 0, { mat: 'metal' });
P.item('newsbox', 9.5, -5, [1.2, 1.1, 0.5], S, { mat: 'metal' });
P.item('newsbox', -20, 5, [1.2, 1.1, 0.5], N, { mat: 'metal' });
P.item('mailbox', 26.5, -5.1, [0.6, 1.3, 0.6], S, { mat: 'metal' });
P.item('pallets', -13, -6.2, [1.3, 1.2, 1.1], 0.1);
P.item('pallets', 11.5, -6.2, [1.3, 0.9, 1.1], -0.1);
P.item('pallets', -1.5, -6.3, [1.3, 1.5, 1.1], 0);
P.item('drums', -27.5, -6.4, [1.4, 0.9, 0.8], 0, { mat: 'metal' });
P.item('bin', 8.2, -6.5, [0.6, 0.9, 0.6], 0, { lid: 1, mat: 'metal' });
P.item('bags', -19, -6.4, [1.4, 0.6, 0.8], 0, { solid: false });
P.item('bags', 28.5, -6.4, [1.4, 0.6, 0.8], 0.2, { solid: false });
P.item('bags', 5, 6.4, [1.6, 0.6, 0.8], 0, { solid: false });
P.item('litter', 0, 0, [80, 0.02, 9], 0, { n: 70 });
P.item('puddles', 0, 0, [70, 0.01, 7], 0, { n: 9, avoid: [2, 1.5] });
P.item('scaffold', -22, 6.3, [8, 4.2, 1.2], N, { shed: 1, cam: false, tag: 'novault', mat: 'metal' });

// West alley, where Trinity calls.
P.item('gate', -33, -29, [6, 2.6, 0.1], S, { solid: false, gap: 0.01 }); P.col({ min: [-36, 0, -29.1], max: [-30, 2.6, -28.9], mat: 'metal' });
P.item('dumpster', -35, -25, [2.2, 1.4, 1.4], E, { mat: 'metal' });
P.item('pallets', -35.3, -13, [1.3, 1.0, 1.1], E);
P.item('bags', -30.6, -26, [1.2, 0.6, 0.8], W, { solid: false });
P.item('bin', -30.5, -11, [0.6, 0.9, 0.6], 0, { lid: 1, mat: 'metal' });

// Alley obstacles to vault or weave around.
const dump = (x, z, r) => P.item('dumpster', x, z, [2.2, 1.4, 1.4], r, { mat: 'metal', tag: 'cover' });
const bar = (x, z, r, w = 3.4) => P.item('barrier', x, z, [w, 0.95, 0.5], r, { tag: 'vault', mat: 'concrete' });
const crates = (x, z, r) => P.item('crates', x, z, [2.2, 1.0, 1.2], r, { tag: 'vault' });
dump(18.2, -14, E); bar(21.2, -20, 0); crates(18.3, -26, E);
P.item('gate', 20, -29.5, [6, 2.6, 0.1], S, { solid: false, gap: 2.4 });
P.col({ min: [17, 0, -29.6], max: [18.8, 2.6, -29.4], mat: 'metal' }); P.col({ min: [21.2, 0, -29.6], max: [23, 2.6, -29.4], mat: 'metal' });
dump(30, -36, S); bar(36, -32.8, E); crates(42, -35.8, 0.2); dump(47, -32, N); bar(52, -35.2, E, 3.2);
P.item('trolley', 57.2, -43, [1.6, 1.0, 0.9], E, { tag: 'vault' });
bar(60.2, -48, 0); dump(57.2, -54, E);
crates(50, -61.2, 0); bar(44, -64.2, E);

// Roadblocks that only stand during the chase (variant `chase`).
const chase = [];
for (const [k, x, z, s, r] of [['sawhorse', -20, 0.6, [3.0, 1.0, 0.5], E], ['barrier', -6, 0.6, [3.4, 0.95, 0.5], E], ['crates', 5, -1.6, [2.2, 1.0, 1.2], E], ['sawhorse', 11, 0.2, [3.0, 1.0, 0.5], E], ['crates', 15.5, -3.2, [1.8, 1.0, 1.0], 0.3], ['sawhorse', 25, -2, [3, 1, 0.5], E], ['sawhorse', 25, 1.5, [3, 1, 0.5], E]]) {
  P.item(k, x, z, s, r, { solid: false, chase: 1 }); chase.push({ box: [x, s[1] / 2, z, ...s], yaw: r, mat: k === 'barrier' ? 'concrete' : 'wood', cam: false, tag: 'vault' });
}
for (const [x, z] of [[-21, -1.6], [-21, 2.6], [-7, -1.5], [10, 2.1], [24, -4], [24, 3.6], [24, -0.2]]) P.item('cone', x, z, [0.4, 0.7, 0.4], 0, { solid: false, chase: 1 });

for (const [x, z, r] of [[22.3, -11, 0.3], [33, -36.3, 0], [17.6, -22, E], [61.3, -40, W], [61.3, -57, W], [54, -65.4, 0], [29, -61, E], [39, -31.6, 0]]) P.item('bags', x, z, [1.2, 0.6, 1], r, { solid: false });
for (const [x, z] of [[22.5, -24], [27, -31.5], [56.5, -58.5], [47, -65.5], [41, -60.5]]) P.item('bin', x, z, [0.6, 0.9, 0.6], 0, { lid: 1, mat: 'metal' });
P.item('drums', 55, -31.6, [1.4, 0.9, 0.8], 0, { mat: 'metal' });
P.item('pallets', 61.3, -63.5, [1.3, 1.4, 1.1], W);
for (const [x, z, w, d] of [[-33, -20, 5.5, 24], [20, -22, 5.5, 28], [42, -34, 38, 5.5], [59, -51, 5.5, 28], [42, -63, 26, 5.5]]) {
  P.item('litter', x, z, [w, 0.02, d], 0, { n: 40 }); P.item('puddles', x, z, [w - 1, 0.01, d - 1], 0, { n: 5 });
}
P.light([-7, 2.2, -2.8], '#ff8a3a', 18, 12, { flicker: 'fire', volumetric: 0 });
P.light([36, 2.6, -64.8], '#ff6040', 8, 8, { volumetric: 0 });
// Skylight bouncing down into the alleys.
for (const [x, z] of [[-33, -20], [20, -16], [20, -30], [34, -34], [48, -34], [59, -44], [59, -58], [46, -63]]) P.light([x, 9, z], '#dfe8e4', 60, 22, { radius: 3, volumetric: 0, specular: 0.3 });

export default P.done({
  id: 'btr-streets', look: 'matrix-day', ambience: 'city_day', floorMat: 'concrete',
  bounds: [-60, -2, -70, 70, 40, 12],
  env: { finish: { weather: 1.3, wear: 1.2 }, sky: 'overcast', sun: { dir: [0.45, 1, 0.35], color: '#fff6e6', intensity: 3.2, soft: 2 }, ambient: { intensity: 1.1, fill: 0.3 }, fog: { color: '#98a29c', density: 0.004, max: 0.75 }, vol: { density: 0.003, sun: 0.6, lights: 0.2, ambient: 0.05 }, key: 0.16, ev: [-1.5, 2], wet: 0.25, reverb: 'outdoor', bloom: 0.04, halation: 0.06, grade: { sat: 1.05, strength: 0.5, teal: 0.5, contrast: 1.2 }, giBox: [-50, -0.5, -68, 64, 10, 8], shadowRange: 60 },
  anchors: {
    start: [2, 0, 1.5, -2.2],
    manhole: [2, 0, 1.5, -2.2], cy_call: [5.4, 0, -5.8, -1.6],
    crew0: [-31.3, 0, -19.5, 0.35], crew1: [-30.8, 0, -20.7, 0.5], crew2: [-32.5, 0, -21.4, 0.4], crew3: [-31.2, 0, -22.2, 0.1],
    cpW: [-33, 0, -4, E], cpM: [-16, 0, 0.5, E], cp0: [0, 0, 0, E], cpA: [19.5, 0, -5, N],
    cp1: [20, 0, -17, N], cp2: [20, 0, -33.5, E], cp3: [39, 0, -34, E], cp4: [59, 0, -34.5, N], cp5: [59, 0, -51, N], cp6: [58.5, 0, -63, W],
    shop: [36, 0, -64.8, N], shop2: [34.8, 0, -63.8, N], shop3: [37.2, 0, -63.6, N], shop4: [36, 0, -62.6, N],
    cop1: [34, 0, -1, W], cop2: [-14, 0, 1, E],
  },
  props: {
    manhole: { kind: 'manhole', pos: [2, 0, 1.5], size: [0.8, 0.05, 0.8], state: 0 },
    cruiser: { kind: 'cruiser', pos: [-28, 0, 1.2], yaw: E, size: [2.0, 1.5, 5.0], mat: 'metal' },
    truck: { kind: 'truck', pos: [-30, 0, 1.5], yaw: E, size: [2.5, 3.4, 8], visible: false, mat: 'metal' },
  },
  emitters: [{ fx: 'fire', pos: [-7.4, 0.9, -4.7], scale: 1.5, size: [3.2, 0.4, 1.5], smoke: false, light: false, intensity: 1.1 }, { fx: 'fire', pos: [-5.0, 0.9, -4.1], scale: 1.2, light: false, smoke: false }, { fx: 'fire', pos: [-7, 0.05, -3.4], scale: 0.9, size: [2.4, 0, 0.5], light: false, smoke: false, embers: false }, { fx: 'smoke', pos: [-7, 3.2, -4.6], scale: 1.5, color: '#1c1c1c', opacity: 0.6, speed: 2.6, life: 7 }, { fx: 'steam', pos: [26, 0.2, -36.5], scale: 0.7, opacity: 0.5 }, { fx: 'steam', pos: [61.5, 0.2, -50], scale: 0.7, opacity: 0.5 }],
  variants: { chase: { colliders: chase } },
});
