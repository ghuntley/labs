// Abandoned TV repair shop at Franklin and Erie. Long axis along Z.
// Barred front windows and door on the north wall (z = -7); the counter and TV pyramid at the south end.
import { plan, N, S, E, W, face } from './plan.js';

const P = plan();
P.room('shop', -3.6, -7, 3.6, 7, 3.8, { wall: 'shopgreen', floor: 'wood_worn', ceil: 'tin', style: 'shop',
  gaps: [{ side: 'n', at: 0, w: 1.2, h: 2.6, kind: 'open' },
    { side: 'n', at: -2.2, w: 1.5, h: 3.2, sill: 0.5, kind: 'window', bars: 1 }, { side: 'n', at: 2.2, w: 1.5, h: 3.2, sill: 0.5, kind: 'window', bars: 1 },
    { side: 'w', at: 1.5, w: 1.4, h: 3.2, sill: 1.0, kind: 'window', bars: 1 }] });
P.room('shopfront', -1.2, -10, 1.2, -7.2, 3, { wall: 'shopgreen', floor: 'concrete', ceil: 'tin', skip: 's', gaps: [{ side: 'n', at: 0, w: 1.6, h: 2.6, kind: 'window', glassdoor: 1 }] });
P.clip(-1, 0, -8.6, 1, 3, -8.5);

// Shelving packed with sets.
P.item('tvshelf', -3.25, -3.5, [5.5, 2.8, 0.65], E, { seed: 1 });
P.item('tvshelf', -3.25, 4.6, [4.2, 2.8, 0.65], E, { seed: 2 });
P.item('tvshelf', 3.25, -3.2, [6, 2.8, 0.65], W, { seed: 3 });
P.item('tvshelf', 3.25, 3.8, [5, 2.8, 0.65], W, { seed: 4 });
// Counter with the pyramid behind it.
P.item('shopcounter', 0, 4.6, [3.6, 1.0, 0.8], N);
P.item('tvpyramid', 0, 6.3, [4.6, 3.0, 1.0], N);
P.item('tvstack', -2.3, 1.9, [1.0, 1.5, 0.7], E + 0.2, { seed: 5 });
P.item('tvstack', 2.2, -0.6, [1.0, 1.7, 0.7], W - 0.2, { seed: 6 });
P.item('workbench', 1.9, 2.2, [1.8, 0.9, 0.8], W, { top: 'repair' });
P.item('oldsofa', -2.4, 0.0, [1.8, 0.8, 0.85], E, { mat: 'fabric' });
P.item('poster', -3.58, 0.0, [0.6, 0.8, 0.02], E, { y: 1.4, art: 1 });
P.item('poster', 3.58, 0.55, [0.6, 0.9, 0.02], W, { y: 1.5, art: 2 });
P.item('poster', -1.15, -6.98, [0.45, 0.7, 0.02], S, { y: 1.4, art: 3 });
P.item('boxes', 2.3, -6.3, [1.2, 0.8, 0.8], 0.2);
P.item('litter', 0, 0, [5, 0.02, 12], 0, { n: 30 });

// Daylight from the shop front. `chars` is the share that reaches people, so faces near the door hold up.
P.light([0, 2.6, -6.4], '#e8f4ec', 32, 16, { target: [0, 0.5, 2], angle: 0.8, shadow: true, volumetric: 0.3, fxShare: 0.2, chars: 0.45 });
P.light([-3.2, 2.6, 1.5], '#e4ece4', 16, 9, { target: [1.5, 0.5, 2.5], angle: 0.7, volumetric: 0.3, fxShare: 0.3 });
P.light([0, 2.9, 4], '#d8e4dc', 4, 7, { volumetric: 0.1 });
P.light([1.6, 1.6, 2.2], '#ffc890', 2, 3);

export default P.done({
  id: 'btr-tvshop', look: 'matrix-interior', ambience: 'room', floorMat: 'wood',
  bounds: [-6, -2, -12, 6, 6, 9],
  env: { finish: { weather: 1.2, wear: 1.2 }, interior: true, reverb: 'room', fog: { color: '#2a3430', density: 0.005 }, vol: { density: 0.01 }, key: 0.05, ev: [-1.5, 1], charLimit: 1.4, fill: { key: 0.1, rim: 0.35 }, ambient: { intensity: 0.3, fill: 0.15 }, gi: 0.7, fxShare: 0.4, vignette: 0.5, grade: { sat: 0.9, strength: 0.6, contrast: 1.22, teal: 1, skin: 0.7, balance: [0.88, 1.03, 1.1] }, probes: [{ pos: [0, 1.6, -1], box: [-3.6, 0, -7, 3.6, 3.8, 7] }] },
  anchors: {
    start: [0, 0, -6.2, S], enter: [0, 0, -8, S], enter2: [0.5, 0, -7.6, S],
    mid: [0, 0, -1.5, S],
    phone_at: [0.3, 0, 3.75, S], phone_at2: [-0.6, 0, 3.7, 0.4],
    t_call: [-0.4, 0, -3.6, 0.2],
    n1: [-0.9, 0, 2.6, 0.5], n2: [-0.9, 0, -2.2, 2.8],
    ap1: [0.9, 0, 0.6, -0.3], ap2: [0.6, 0, -0.6, N],
    sw1: [-1.4, 0, 0.0, 1.4], sw2: [-2.35, 0, 0.0, E], sw3: [-1.3, 0, -1.6, 2.6],
    t_end: [0.75, 0, 3.2, W], n_end: [-0.75, 0, 3.2, E],
    t_look: [0.6, 0, 1.4, face(0.6, 1.4, -0.6, 0.6)], n_look: [-0.6, 0, 0.6, face(-0.6, 0.6, 0.6, 1.4)],
  },
  props: {
    phone: { kind: 'deskphone', pos: [0.3, 1.0, 4.45], yaw: N, size: [0.24, 0.14, 0.24], state: 0 },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 1.8, -2], size: [6, 3, 9], intensity: 0.5 }],
});
