// Hotel Lafayette service alley. Hotel wall on the north (z = -4.5); the alley runs along X.
import { plan, N, S, E, W } from './plan.js';

const P = plan();
// Enclosing walls.
P.slab('hotelwall', -24, 0, -6.5, 24, 26, -4.5, { mat: 'brick', style: 'hotel' });
P.slab('alleywall', -24, 0, 4.5, 24, 9, 5.5, { mat: 'brick' });
P.slab('alleywall', -25, 0, -6.5, -24, 12, 5.5, { mat: 'brick' });
P.slab('alleywall', 24, 0, -6.5, 25, 12, 5.5, { mat: 'brick' });
P.slab('asphalt', -24, -0.3, -4.5, 24, 0, 4.5, { solid: false });
P.clip(-16, 0, -4.5, -15.8, 4, 4.5); P.clip(15.8, 0, -4.5, 16, 4, 4.5);

// Loading dock on timber posts, steps down toward +X.
P.slab('dock', -7, 0, -4.5, 0.5, 1.1, -2.5, { mat: 'concrete' });
P.stairs('steelstair', 1.6, 0, -3.4, 1.3, 1.1, 2.2, W);
P.clip(-7, 1.1, -2.55, 0.5, 2.2, -2.45);
P.clip(-7.05, 1.1, -4.5, -6.95, 2.2, -2.5);
P.clip(0.5, 0, -2.8, 2.7, 2.2, -2.7);
P.clip(0.5, 0, -4.1, 2.7, 2.2, -4.0);
P.clip(0.45, 1.1, -4.5, 0.55, 2.2, -4.05); P.clip(0.45, 1.1, -2.75, 0.55, 2.2, -2.5);
// Doorway recess behind the service door.
P.slab('recess', -1.6, 1.1, -5.6, -0.4, 3.4, -4.5, { solid: false });

// Dressing.
P.item('bin', 9.1, -3.6, [0.62, 0.85, 0.62], 0, { mat: 'metal', lid: 1 });
P.item('bin', 10.8, -3.7, [0.62, 0.85, 0.62], 0.7, { mat: 'metal', lid: 1 });
P.item('bin', 11.5, -3.3, [0.62, 0.85, 0.62], 1.9, { mat: 'metal', lid: 1 });
P.item('bin', -8.0, -3.8, [0.62, 0.85, 0.62], 0.3, { mat: 'metal', lid: 1 });
P.item('drum', -8.8, -3.9, [0.6, 0.9, 0.6], 0, { mat: 'metal' });
P.item('drum', -9.5, -3.7, [0.6, 0.9, 0.6], 1, { mat: 'metal' });
P.item('trolley', -11.5, -3.6, [1.6, 1.2, 0.9], 0.1, { mat: 'metal' });
P.item('dumpster', 13.8, -3.5, [2.2, 1.4, 1.4], 0, { mat: 'metal', tag: 'cover' });
P.item('dumpster', -4, 3.6, [2.2, 1.4, 1.4], N, { mat: 'metal', tag: 'cover' });
P.item('crates', 1.5, 3.8, [1.8, 1.1, 1.0], N, { tag: 'cover' });
P.item('crates', -13.5, 3.7, [1.6, 1.4, 1.2], N);
P.item('bags', 12.2, -2.6, [1.0, 0.6, 0.8], 0.4, { solid: false });
P.item('bags', -2.2, 3.8, [1.2, 0.6, 0.8], 2, { solid: false });
P.item('bags', -6.4, -4.0, [0.7, 0.5, 0.6], 0, { y: 1.1, solid: false });
P.item('litter', 0, 0, [30, 0.02, 8.5], 0, { n: 70 });
P.item('puddles', 0, 0, [28, 0.01, 8], 0, { n: 7 });

P.light([-1, 3.8, -3.8], '#ffd9a0', 2, 5, { only: 'world', fxShare: 0 });

export default P.done({
  id: 'btr-alley', look: 'matrix-day', ambience: 'city_day', floorMat: 'concrete',
  bounds: [-24, -2, -8, 24, 30, 8],
  env: { finish: { weather: 1.3, wear: 1.2 }, sky: 'overcast', sun: { dir: [0.35, 1, 0.6], color: '#fff4e4', intensity: 3.2, soft: 2.5 }, ambient: { sky: '#c8d4c8', ground: '#5a5448', intensity: 1.05, fill: 0.2 }, fog: { density: 0.0012 }, vol: { density: 0.003, sun: 0.6, lights: 0.2, ambient: 0.05 }, key: 0.16, ev: [-1, 1.5], charLimit: 0.7, wet: 0.15, reflectors: [{ y: 0, strength: 0.5 }], reverb: 'outdoor', grade: { sat: 0.95, strength: 0.6, teal: 0.6, warm: 0, contrast: 1.14 }, giBox: [-20, -0.5, -6, 20, 12, 6] },
  anchors: {
    start: [-1, 1.1, -4.0, S],
    door: [-1, 1.1, -4.1, S], dock: [-0.4, 1.1, -3.3, E], dock2: [-2.2, 1.1, -3.4, E], dock3: [-3.4, 1.1, -3.6, E], dock4: [-4.6, 1.1, -3.3, E],
    stair_top: [0.2, 1.1, -3.4, E], stair_foot: [3.4, 0, -3.4, E],
    guard1: [-2.0, 1.1, -3.9, S], guard2: [0.0, 1.1, -4.1, S],
    meet: [4.2, 0, -1.6, N], meet2: [3.0, 0, -1.2, 2.2], meet3: [5.4, 0, -2.2, -1.2],
    car_rear: [5.5, 0, -0.3, S], car_driver: [6.7, 0, -0.3, S], car_front: [6.7, 0, 2.9, N], car_rear2: [5.5, 0, 2.9, N], car_nose: [9.6, 0, 2.2, -2.2],
    bin_at: [9.95, 0, -2.85, N], cypher_start: [8.6, 0, -1.2, 2.4],
    poster: [-13.6, 0, -3.8, N], far: [14, 0, 0.5, W],
  },
  props: {
    car: { kind: 'car', pos: [6.2, 0, 1.3], yaw: E, size: [2.0, 1.45, 5.4], solid: true, mat: 'metal' },
    dropbin: { kind: 'openbin', pos: [9.95, 0, -3.6], size: [0.72, 0.9, 0.72], solid: true, mat: 'metal' },
    phone: { kind: 'cellphone', pos: [9.95, 0.505, -3.6], yaw: 0.6, size: [0.05, 0.03, 0.14], visible: false },
    servicedoor: { kind: 'door', pos: [-1.55, 1.1, -4.52], yaw: 0, size: [1.1, 2.25, 0.06], state: 1, swing: 1.6 },
  },
  emitters: [{ fx: 'steam', pos: [-10, 0.2, 3.5], scale: 0.8 }],
  variants: {},
});
