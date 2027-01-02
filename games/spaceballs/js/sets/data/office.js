import { E, W, S, N, box, cyl, low, shot } from './util.js';

// President Skroob's office. Desk at +z, video wall at -x, door at +x.
// The room is an octagon: corners are cut by CHAMFER metres.
export const ROOM = { x: 7, z: 6, h: 3.9, c: 2.2 };
const cut = (sx, sz) => box(sx * (ROOM.x - ROOM.c / 2 + 0.7), sz * (ROOM.z - ROOM.c / 2 + 0.7), 3.4, 2, 5, { yaw: sx * sz * Math.PI / 4 });

const marks = {
  desk: [0, 0, 3.75, S], chair: [0, 0, 3.75, S], visitor: [0, 0, 0.9, N], visitor2: [1.5, 0, 0.7, N], door: [6.4, 0, -2.4, W],
  pod: [-4.3, 0, 2.5, 2.6], podIn: [-5.1, 0.2, 3.9, 2.6],
  wall: [-6.9, 2.0, -1.2, E], watch: [-3.4, 0, -1.5, W], watch2: [-3.2, 0, -0.2, W],
  table: [4.2, 0, 2.6, W], doctor: [3.5, 0, 3.9, W], nurse: [4.8, 0, 4.0, W], orderly: [4.6, 0, 1.1, W], mid: [0, 0, -2, N],
  // additions
  deskSide: [2.1, 0, 3.4, -2.2], behindDesk: [-1.2, 0, 4.2, S], coin: [0, 2.2, 5.9, S], sofa: [-2.2, 0, -5.3, N], sofa2: [-1.0, 0, -5.3, N],
  bar: [6.0, 0, 0.2, E], guard1: [6.2, 0, -0.9, W], guard2: [6.0, 0, -3.9, -1.2], outside: [8.5, 0, -2.4, W], putt: [2.0, 0, 2.6, W],
  lounge: [-5.3, 0, -4.1, 1.047], lounge2: [-4.4, 0, -5.2, 0.349],
};
const walls = [
  cut(1, 1), cut(-1, 1), cut(1, -1), cut(-1, -1),
  low(0, 2.65, 3.1, 1.15, 0.85), low(0, 5.65, 3.6, 0.6, 0.9),
  low(-1.6, -5.45, 3.0, 0.9, 0.9), low(6.65, 0.4, 0.6, 1.8, 1.1), low(2.6, -5.7, 2.4, 0.5, 1.2),
  cyl(2.2, 5.6, 0.2, 2.5, { cam: false, soft: true }), cyl(-2.2, 5.6, 0.2, 2.5, { cam: false, soft: true }),
  cyl(-5.3, -4.1, 0.4, 1, { cam: false }), cyl(-4.4, -5.2, 0.4, 1, { cam: false }), cyl(-4.7, -3.9, 0.3, 0.5, { cam: false }), low(4.4, -5.3, 0.6, 0.6, 1.8),
  cyl(3.6, 5.45, 0.3, 2.4, { cam: false }), cyl(-3.6, 5.45, 0.3, 2.4, { cam: false }),
];

export const office = {
  look: { base: 'office', az: -2.4, el: 1.0 }, amb: 'office', bounds: [-7, -6, 7, 6], room: [-6.8, 0.2, -5.8, 6.8, 3.7, 5.8], cam: { dist: 3.6 },
  place: { ground: 0x5a5c60, age: 0.2 },
  walls, floors: [{ cyl: [-5.1, 3.9, 0.75], h: 0.2 }], marks,
  props: {
    drawer: { at: [0.95, 0.62, 3.25], size: [0.6, 0.2, 0.5], st: { open: 0 } }, door: { at: [7, 0, -2.4, W], size: [2, 2.8, 0.2], st: { open: 0 } },
    pod: { at: [-5.1, 0, 3.9], size: [1.5, 3, 1.5], st: { on: 0 } }, table: { at: [4.2, 0, 2.6, W], size: [1, 2.2, 0.4], st: { tilt: 0 }, visible: false },
    // additions: surgery 1 rolls in the operating kit even without the table; lights dims the room; tv 0 blanks the wall
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { lights: 1, alarm: 0, surgery: 0, tv: 1 } },
  },
  shots: {
    est: shot([2.6, 1.5, 4.9], [-1.6, 1.0, 1.2], 50), desk: shot([0.3, 1.5, 0.2], [0, 1.4, 3.7], 40),
    wall: shot([-0.6, 1.7, -2.9], [-6.9, 1.95, -1.0], 50), feed: shot([-3.4, 2.0, -1.2], [-6.9, 2.0, -1.2], 40),
    // additions
    over: shot([1.3, 1.8, 5.1], [-1.5, 1.1, -2], 55), reverse: shot([-3.2, 2.4, 4.2], [2.5, 1.2, -3], 58),
    pod: shot([-1.9, 1.4, 0.6], [-5.1, 1.5, 3.9], 48), drawer: shot([1.5, 1.35, 4.3], [0.95, 0.6, 3.4], 38),
    table: shot([1.4, 1.8, 0.2], [4.2, 1.2, 2.6], 45), door: shot([2.0, 1.7, -0.6], [7, 1.4, -2.4], 45),
    coin: shot([0.6, 1.9, 1.6], [0, 2.2, 5.9], 40), watch: shot([-6.3, 1.9, -0.2], [-3.3, 1.4, -0.9], 45),
    desktop: shot([-0.9, 1.6, 1.6], [0, 0.8, 2.7], 40), wide: shot([0.6, 1.7, -4.4], [1.8, 1.2, 2.6], 54),
  },
  variants: { surgery: { surgery: true } },
};
