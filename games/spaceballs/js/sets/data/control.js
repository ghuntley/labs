import { E, W, S, N, box, cyl, low, many, shot } from './util.js';

// Central Control in Spaceball City. Main viewer at +z, door at -z, transporter in the south-west corner.
// Console banks: [x, z, width]. Operators sit on the -z side facing +z.
export const BANKS = [[-5.2, 3.4, 4.8], [5.2, 3.4, 4.8], [-5.2, -1.0, 4.8], [5.2, -1.0, 4.8]];
const seat = (b, k) => [+(BANKS[b][0] + k * 1.6).toFixed(2), 0, +(BANKS[b][1] - 0.95).toFixed(2), N];
// the inner seats fill first
const SEATS = [seat(0, 1), seat(1, -1), seat(2, 1), seat(3, -1), seat(0, 0), seat(1, 0), seat(2, 0), seat(3, 0), seat(0, -1), seat(1, 1), seat(2, -1), seat(3, 1)];
export { SEATS };

export const control = {
  look: { base: 'control', az: -2.5, el: 1.05 }, amb: 'control', bounds: [-10, -9, 10, 9], room: [-9.6, 0.2, -8.8, 9.6, 6, 8.6], cam: { dist: 4.5 },
  place: { ground: 0x8a8c90, age: 0.3 },
  walls: [
    ...BANKS.map(([x, z, w]) => low(x, z, w, 0.9, 1.3)),
    box(-9.6, 0, 0.8, 18, 3, { cam: false }), box(9.6, 0, 0.8, 18, 3, { cam: false }),
    low(-4.6, -7.0, 1.6, 0.7, 1.1), low(6, -8.5, 6, 0.8, 2.6), low(0, 8.4, 7.4, 1.2, 1.2), ...[[-9.4, -6.85], [-7.6, -8.1], [-5.8, -6.85]].map(([x, z]) => cyl(x, z, 0.2, 4, { cam: false })), low(-7.2, 8.5, 4, 0.8, 2.6), low(7.2, 8.5, 4, 0.8, 2.6),
    cyl(-4.25, 8.3, 0.35, 2, { cam: false }), cyl(4.25, 8.3, 0.35, 2, { cam: false }), cyl(-2.2, -8.4, 0.35, 2, { cam: false }), cyl(2.2, -8.4, 0.35, 2, { cam: false }),
  ],
  floors: [{ cyl: [-7.6, -6.2, 0.9], h: 0.25 }],
  marks: {
    door: [0, 0, -8.3, N], mid: [0, 0, -3, N], front: [0, 0, 5.8, N], zircon: [1.4, 0, 5.2, S], snotty: [-4.6, 0, -7.9, N],
    podIn: [-7.6, 0.25, -6.2, E], pod: [-6.0, 0, -5.6, W],
    twin1: [-0.8, 0, 0.6, S], twin2: [-1.7, 0, 0.9, S], screen: [0, 3.4, 8.8, S], ...many('crew', 6, i => SEATS[i]),
    // additions
    ...many('op', 6, i => SEATS[i + 6]),
    guard1: [-3.0, 0, 7.2, S], guard2: [3.0, 0, 7.2, S], guard3: [-1.9, 0, -7.6, N], guard4: [1.9, 0, -7.6, N],
    aisleL: [8.4, 0, 1, N], aisleR: [-8.4, 0, 1, N], outside: [0, 0, -11, N],
  },
  props: {
    pod: { at: [-7.6, 0, -6.2], size: [1.8, 0.25, 1.8], st: { on: 0 } }, door: { at: [0, 0, -9], size: [2.6, 3, 0.2], st: { open: 0 } },
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { lights: 1, alarm: 0, tv: 1 } },
  },
  shots: {
    est: shot([6.5, 4.2, -7.8], [-0.5, 1.5, 4], 58), screen: shot([0, 2.0, 0.5], [0, 3.3, 8.8], 50), feed: shot([0, 3.3, 2.2], [0, 3.4, 8.8], 42),
    pod: shot([-3.6, 1.7, -3.8], [-7.4, 1.4, -6.2], 45),
    // additions
    reverse: shot([0, 2.2, 7.6], [0, 1.4, -6], 55), door: shot([1.5, 1.7, -3.5], [0, 1.4, -8.5], 45),
    console: shot([-3.2, 1.8, -4.8], [-4.8, 1.3, -7.6], 45), twins: shot([-0.6, 1.6, -2.4], [-1.2, 1.4, 0.7], 42),
    crew: shot([1.6, 1.7, 0.6], [5.5, 1.0, 3.0], 50), crew2: shot([-1.6, 1.7, 0.6], [-5.5, 1.0, 3.0], 50),
    front: shot([-2.5, 1.7, 1.5], [1, 1.8, 6], 50), overhead: shot([0, 5.8, -4], [0, 0, 2], 65), low: shot([0.5, 0.5, -6.5], [0, 2.2, 6], 55),
  },
  variants: { alarm: { look: 'alarm', amb: 'alarm' } },
};
