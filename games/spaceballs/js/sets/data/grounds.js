import { fbm, noise, smooth, clamp } from '../../core/util.js';
import { E, W, S, N, box, cyl, low, many, shot } from './util.js';

// Outside the temple on Druidia, with the launch ramp and the royal castle on its crag beyond.
export const LAND = {
  front: 30, castle: [-105, 200, 40], pools: [[-22, 10, 12, 22], [24, 12, 10, 18]], pad: [-16, -16, 8], ramp: [10, -8],
  sign: [-7.5, 19],
};

// Scenery only: the walkable grounds are flat.
export function hills(x, z) {
  const r = Math.hypot(x, z - 10);
  let h = 0;
  const edge = smooth((r - 80) / 220);
  if (edge > 0) {
    // keep the valley open toward -z, where ships come and go
    const open = z < 0 ? 0.3 + 0.7 * smooth((Math.abs(x - 60) - 150) / 400) : 1;
    h = edge * open * (fbm(x * 0.005, z * 0.005, 4, 4) * 60 - 12);
    const far = smooth((r - 900) / 900);
    if (far > 0) {
      const mass = smooth((fbm(x * 0.0006, z * 0.0006, 21, 2) - 0.3) / 0.4);
      const ridge = 1 - Math.abs(fbm(x * 0.0013 + 3, z * 0.0013, 9, 5) * 2 - 1);
      h += far * (z < -300 ? 0.3 + 0.7 * smooth((Math.abs(x - 100) - 250) / 600) : 1) * ((0.25 + mass) * (ridge ** 2.2 * 420 + 60));
    }
  }
  const [cx, cz, ch] = LAND.castle, d = Math.hypot(x - cx, (z - cz) * 1.2);
  if (d < 170) { const k = smooth((160 - d) / 100); h = Math.max(h, k * (ch + (noise(x * 0.04, z * 0.04, 3) - 0.5) * 16 * (1 - k))); if (d < 60) h = ch; }
  return clamp(h, 0, 2000);
}

export const TREES = [[33, -30], [-36, 27], [36, 28], [-36, -6]];
const [sx, sz] = LAND.sign;
const walls = [
  box(0, 45, 44, 30, 30), box(-5.5, 29, 3, 2, 12), box(5.5, 29, 3, 2, 12),
  ...LAND.pools.map(([x, z, w, d]) => low(x, z, w + 0.8, d + 0.8, 0.6)),
  low(sx, sz, 3.2, 0.4, 3), low(13.5, -8, 0.6, 9, 1.5),
  ...[-1, 1].flatMap(s => [0, 1, 2].map(i => cyl(s * 13, 2 + i * 9, 0.5, 3, { cam: false }))),
  cyl(-32, -26, 3.2, 6), ...TREES.map(([x, z]) => cyl(x, z, 0.8, 8, { cam: false })),
];

export const grounds = {
  look: { base: 'day', az: -2.2, el: 0.7, dens: 0.00035, fall: 0.003, shadowR: 40 }, amb: 'palace', bounds: [-40, -40, 40, 30], cam: { dist: 5 },
  place: { ground: 0x4a6a2a, age: 0.3 }, far: 12000,
  walls,
  marks: {
    door: [0, 0, 28.6, S], steps: [0, 0, 22, S], mid: [0, 0, 5, S], car: [10, 0, -8, S], carDoor: [8.4, 0, -8, E], ramp: [10, 0, -20, S],
    sign: [sx, 0, sz - 1.2, S], landing: [-16, 0, -16, E], crowd: [0, 0, 20, S],
    // additions
    ...many('guest', 8, i => [(i % 2 ? 1 : -1) * (3 + (i >> 1) * 0.9), 0, 21 - (i >> 1) * 2.2, i % 2 ? -1.9 : 1.9]),
    guard1: [3.2, 0, 27.5, S], guard2: [-3.2, 0, 27.5, S], fountain: [-14.5, 0, 10, W], gazebo: [-27.5, 0, -26, W], padEdge: [-7, 0, -16, W],
    lawn: [20, 0, -28, 2.6], castle: [LAND.castle[0], LAND.castle[2] + 30, LAND.castle[1], S],
  },
  props: {
    sign: { at: [sx, 0, sz, S], size: [3, 3, 0.3], st: { take: 0 } }, ramp: { at: [10, 0, -8, S], size: [4, 0.3, 8], st: { tilt: 0 } },
    // additions: fountains 0 stills the jets; petals scatters blossom
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { fountains: 1, petals: 0 } },
  },
  shots: {
    est: shot([22, 5, -36], [-8, 11, 30], 55), sign: shot([sx, 1.85, sz - 4.6], [sx, 1.85, sz], 40), sky: shot([45, 40, -120], [-35, 25, 80], 50),
    // additions
    castle: shot([-10, 60, 10], [-105, 85, 200], 42), doors: shot([3, 1.8, 17], [0, 3, 30], 50), car: shot([3, 1.6, -13], [10, 1, -8], 45),
    ramp: shot([16, 3, -18], [10, 1.5, -8], 50), launch: shot([4, 1.2, -2], [10, 20, -60], 55), landing: shot([-2, 3, -30], [-16, 3, -16], 50),
    fountains: shot([-12, 2.5, -6], [-22, 3, 12], 50), temple: shot([0, 4, -20], [0, 12, 35], 50), reverse: shot([0, 6, 26], [0, 0, -20], 55),
    aerial: shot([-80, 90, -90], [0, 0, 20], 50),
  },
  variants: {
    again: { again: true },
    palace: { palace: true },
    golden: { look: { base: 'golden', az: -2.2, dens: 0.0007, fall: 0.004, shadowR: 40 } },
  },
};
grounds.variants.palace.shots = { ...grounds.shots, sky: shot([30, 14, -75], [-50, 38, 60], 55), est: shot([20, 6, -36], [-30, 20, 60], 55) };
