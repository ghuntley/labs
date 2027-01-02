import { E, W, S, N, box, cyl, low, seatc, many, shot } from './util.js';

// The royal chapel of Druidia. Altar at +z, great doors at -z with the organ loft above them.
export const NAVE = { x: 10, z0: -20, z1: 18, h: 11, dais: 0.6, rows: 8, row0: -10.5, gap: 2.4, pewX: 5.1, pewW: 5.8 };
const rowZ = i => +(NAVE.row0 + i * NAVE.gap).toFixed(2);
// Guests fill from the front.
const pew = i => { const r = NAVE.rows - 1 - (i >> 1); return [(i % 2 ? 1 : -1) * [3.0, 4.4, 3.7][r % 3], 0, rowZ(r), N]; };
const more = i => { const r = NAVE.rows - 1 - ((i >> 1) % NAVE.rows); return [(i % 2 ? 1 : -1) * (i < 16 ? 5.6 : 7.0), 0, rowZ(r), N]; };

const walls = [];
for (let i = 0; i < NAVE.rows; i++) for (const s of [-1, 1]) walls.push(low(s * NAVE.pewX, rowZ(i) - 0.05, NAVE.pewW, 0.6, 1));
walls.push(low(-5.2, 10.3, 5.6, 0.2, 1), low(5.2, 10.3, 5.6, 0.2, 1), low(0, 16.6, 4, 1.2, 1.8), low(-9.3, 13.6, 1.2, 2.6, 2),
  ...[-1, 1].flatMap(s => [cyl(s * 4.6, 15.8, 0.6, 3, { cam: false }), cyl(s * 6.8, 16.5, 0.3, 2, { cam: false }), cyl(s * 3.2, -19.3, 0.4, 2, { cam: false }), cyl(s > 0 ? 8.6 : -7.5, -19, 0.5, 2.5, { cam: false })]),
  low(-7.5, -14.5, 3, 0.8, 1), low(6.6, -18.9, 2.4, 0.8, 1), cyl(4.2, -14, 0.4, 2, { cam: false }), seatc(-8.1, 13.6));

export const chapel = {
  look: { base: 'chapel', az: -1.9, el: 0.85, shadowR: 24 }, amb: 'chapel', bounds: [-10, -20, 10, 18], room: [-9.7, 0.2, -19.8, 9.7, 10, 17.7], cam: { dist: 4.5 },
  place: { ground: 0xb89870, age: 0.2 },
  walls, floors: [{ box: [0, 14.9, 20, 6.2], h: 0.6 }, { box: [0, 11.2, 20, 1.2], h: 0, h1: 0.6 }],
  marks: {
    door: [0, 0, -18.8, N], vestry: [0.5, 0, -15.5, N], vestry2: [-0.5, 0, -15.5, N], vestry3: [0, 0, -17, N], usher: [1.9, 0, -14.2, W],
    aisle: [0, 0, -4, N], aisle2: [-0.9, 0, -4, N], halfway: [0, 0, 2, N],
    bride: [0.7, 0.6, 13.0, N], groom: [-0.7, 0.6, 13.0, N], minister: [0, 0.6, 14.9, S], maid: [2.2, 0.6, 12.6, -0.3], best: [-2.2, 0.6, 12.6, 0.3],
    father: [2.8, 0, 9.0, -0.3], organ: [-8.1, 0.6, 13.6, W], exit: [9.3, 0, 9.4, E], side: [9.0, 0, 0, N],
    ...many('pew', 14, pew),
    // additions
    ...many('guest', 32, more), altar: [0, 0.6, 15.8, S], steps: [0, 0, 10.2, N], guestbook: [-7.5, 0, -13.6, S], sideR: [-9.0, 0, 0, N],
    outside: [0, 0, -22, N], outsideExit: [12, 0, 9.4, W], front1: [-3.4, 0, 9.0, 0.3], front2: [4.2, 0, 9.0, -0.4],
  },
  props: {
    door: { at: [0, 0, -20], size: [4, 5, 0.3], st: { open: 0 } },
    // additions: petals drift down the aisle; exit opens the side door; lights dims the hall
    exitDoor: { at: [10, 0, 9.4, W], size: [2, 3.2, 0.3], st: { open: 0 } },
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { lights: 1, petals: 0, organ: 0 } },
  },
  shots: {
    est: shot([0, 5.6, -14.5], [0, 2.0, 12], 55), altar: shot([0, 2.3, 6.8], [0, 2.0, 13.5], 45), back: shot([0, 3.2, 15.8], [0, 2.2, -10], 55),
    // additions
    vestry: shot([3.0, 1.8, -12.2], [-0.5, 1.6, -16.5], 50), doors: shot([0, 1.8, -11], [0, 2.2, -20], 50), loft: shot([0, 3, -4], [0, 7.5, -19], 45),
    couple: shot([2.6, 2.2, 15.2], [0, 1.9, 13], 42), minister: shot([0.4, 2.2, 12.0], [0, 2.1, 14.9], 38), aisle: shot([1.2, 1.3, 6], [0, 1.4, -8], 45),
    pewsL: shot([-1.2, 1.9, 8.5], [5, 1.1, 2], 50), pewsR: shot([1.2, 1.9, 8.5], [-5, 1.1, 2], 50), organ: shot([-6.0, 2.3, 11.0], [-8.4, 1.7, 13.6], 45),
    exit: shot([4.5, 1.8, 7.8], [10, 1.6, 9.4], 45), side: shot([8.8, 3.5, 8], [-2, 1.5, -6], 55), high: shot([7, 8.5, 14], [-1, 0, -4], 55),
    window: shot([-6, 3, 0], [10, 6, 2], 50), rose: shot([0, 3, 4], [0, 7, 18], 45),
  },
  variants: { again: { again: true } },
};
