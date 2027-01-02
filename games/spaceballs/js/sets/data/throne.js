import { E, W, S, N, box, cyl, low, seatc, many, shot } from './util.js';

// The throne room of Druidia, and the king's private study as a variant.
const props = {
  door: { at: [0, 0, -14], size: [4, 5, 0.3], st: { open: 0 } },
  // additions: gale 1 whips the curtains about as the air is drawn off; lights dims the room
  fx: { at: [0, 0, 0], size: [1, 1, 1], st: { lights: 1, gale: 0 } },
};
const marks = {
  door: [0, 0, -12.8, N], mid: [0, 0, -3, N], throne: [0, 0.5, 10, S], king: [0, 0, 5, S], guest: [0, 0, 3.5, N], guest2: [1.3, 0, 2.8, N], guest3: [-1.3, 0, 2.8, N], guest4: [2.4, 0, 2, -0.4],
  chair: [4.2, 0, 6, -0.5], usher: [2.4, 0, -12, W], window: [-8.6, 0, 2.7, W],
  // additions
  throne2: [1.6, 0.5, 10.2, S], dais: [0, 0.5, 8.4, S], hearth: [8.2, 0, 0, E], guard1: [-3.2, 0.5, 10.8, S], guard2: [3.2, 0.5, 10.8, S], guard3: [-2.8, 0, -13, N], guard4: [2.8, 0, -13, N],
  ...many('court', 6, i => [(i % 2 ? 1 : -1) * 6, 0, -8 + (i >> 1) * 3.5, i % 2 ? W : E]), outside: [0, 0, -16, N],
};
const shots = {
  est: shot([6, 4, -12], [0, 1.8, 6], 55),
  throne: shot([0, 2.0, 5.5], [0, 1.9, 10], 42), reverse: shot([0, 3.2, 9], [0, 1.5, -10], 55), doors: shot([1.5, 1.8, -7], [0, 2, -14], 48),
  king: shot([1.2, 1.7, 1.5], [0, 1.5, 5], 40), court: shot([-4, 2.2, 0], [1, 1.4, 4.5], 48), chair: shot([2.6, 1.5, 3.4], [4.2, 1.1, 6], 40),
  window: shot([-4, 1.8, 0.2], [-9.5, 2.5, 2.7], 50), hearth: shot([4.5, 1.8, -2], [10, 2, 0], 50), high: shot([-8, 8, -11], [2, 0, 4], 55),
};

const study = {
  study: true, look: { base: 'palace', shadowR: 10, az: -2.8 }, bounds: [-5, -5, 5, 5], room: [-4.8, 0.2, -4.8, 4.8, 4.2, 4.8], cam: { dist: 3.2 },
  floors: [],
  walls: [low(0, 3.2, 2.6, 1.1, 0.9), low(4.7, 0, 0.6, 7, 3.5), low(-1.5, -4.6, 3, 0.6, 1), low(3.2, 4.6, 1.6, 0.6, 1), seatc(0, 4.3), seatc(-3.2, 3.2), cyl(-4.3, -4.3, 0.4, 2, { cam: false }), cyl(3.6, -4.2, 0.4, 1.5, { cam: false })],
  marks: {
    door: [2, 0, -4.3, N], mid: [0, 0, -1.5, N], throne: [0, 0, 4.3, S], king: [0, 0, 1.6, S], guest: [0, 0, 0, N], guest2: [1.3, 0, -0.6, N], guest3: [-1.3, 0, -0.6, N], guest4: [2.3, 0, -1.3, -0.4],
    chair: [-3.2, 0, 3.2, 2.4], usher: [3.2, 0, -3.2, W], window: [-4.0, 0, 0, W],
    throne2: [-3.2, 0, 3.2, 2.4], dais: [0, 0, 2.1, S], hearth: [3.8, 0, 0, E], guard1: [-2.5, 0, 2, S], guard2: [2.5, 0, 2, S], guard3: [0.8, 0, -4, N], guard4: [2.9, 0, -4.2, N],
    ...many('court', 6, i => [(i % 2 ? 1 : -1) * 3, 0, -2.5 + (i >> 1) * 1.5, i % 2 ? W : E]), outside: [2, 0, -6.5, N], desk: [0, 0, 2.2, N],
  },
  props: { ...props, door: { at: [2, 0, -5], size: [1.8, 3, 0.3], st: { open: 0 } } },
  shots: {
    est: shot([3.6, 2.4, -4.2], [-0.5, 1.3, 2], 58), throne: shot([0.4, 1.6, 1.2], [0, 1.3, 4.4], 42), reverse: shot([-2, 2, 2.2], [1.5, 1.3, -4], 58), doors: shot([0.5, 1.7, -0.5], [2, 1.5, -5], 48),
    king: shot([0.8, 1.65, -1.2], [0, 1.5, 1.6], 40), court: shot([-3, 1.9, -2.5], [0.5, 1.3, 1], 50), chair: shot([-1.2, 1.5, 1.2], [-3.2, 1.0, 3.2], 42),
    window: shot([-0.5, 1.7, -1.5], [-5, 2, 0], 50), hearth: shot([0.5, 1.7, -1], [5, 1.8, 0], 50), high: shot([-4, 3.9, -4], [1, 0.5, 2], 60), desk: shot([0.6, 1.9, 1.9], [0, 0.85, 3.2], 40),
  },
};

export const throne = {
  look: { base: 'palace', az: 2.9, el: 0.9, shadowR: 20 }, amb: 'palace', bounds: [-10, -14, 10, 12], room: [-9.7, 0.2, -13.8, 9.7, 9.5, 11.7], cam: { dist: 4.5 },
  place: { ground: 0x8a5a40, age: 0.2 },
  floors: [{ box: [0, 10, 10, 4], h: 0.5 }, { box: [0, 7.5, 10, 1], h: 0, h1: 0.5 }],
  walls: [
    low(0, 10.2, 1.2, 1, 2.5), low(1.6, 10.3, 0.8, 0.8, 1.8), seatc(4.2, 6, 0.4),
    low(9.3, 0, 1.4, 4.2, 2.6), low(9.4, -8, 0.9, 3, 1), low(9.5, 7, 0.8, 3, 1), low(-9.4, -11, 0.9, 2.5, 1),
    ...[-1, 1].flatMap(s => [cyl(s * 3.6, -13.3, 0.4, 2.5, { cam: false }), cyl(s * 6.5, 11.2, 0.5, 3, { cam: false }), cyl(s * 8.8, 11, 0.6, 3, { cam: false })]),
    cyl(5.6, 6.8, 0.25, 1.6, { cam: false }), ...[-5.35, 0, 5.35].map(z => cyl(-9.3, z, 0.35, 2, { cam: false })),
  ],
  marks, props, shots,
  variants: { study },
};
