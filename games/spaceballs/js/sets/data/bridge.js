import { PI, E, W, S, N, box, cyl, low, seatc, many, shot } from './util.js';

const crew = i => [i % 2 ? 6.2 : -6.2, 0, -6 + (i >> 1) * 3.4 + (i % 2 ? -1 : 0), i % 2 ? E : W];
const marks = {
  door: [0, 0, -21, N], entry: [0, 0, -15, N], mid: [0, 0, -4, N], front: [0, 0, 10, N],
  helmet: [0.8, 0, 8, N], sandurz: [-0.9, 0, 7.6, N], skroob: [2.4, 0, 7.2, N], rico: [-1.2, 0, 5.5, N],
  coffee: [-5.5, 0, 9.8, N], radar: [5.5, 0, 9.8, N], radarTech: [4.4, 0, 10.1, 0.5], rental: [-7.2, 0, -13, W],
  seat: [-2.5, 0, 4, N], seat2: [2.5, 0, 4, N], brake: [-3.9, 0, 5, E], console: [0, 0, 12.4, N],
  gunner: [6.2, 0, 4.9, E], major: [5, 0, 2.5, E], drums: [-6.05, 0, -10, E], cancel: [2.6, 0, -1.2, S],
  ...many('crew', 8, crew),
  ...many('pod', 4, i => [-6 + i * 4, 3, -19.6, S]), ladder: [8, 0, -9.5, S],
  window: [0, 4, 30, S],
  // additions
  viewer: [3.4, 0, 8.2, 0.6], viewer2: [5.2, 0, 8.4, 0.1], tv: [-5.6, 0, -16.2, W], tv2: [-4.6, 0, -15.2, -1.9], tv3: [-4.8, 0, -17.3, -1.2],
  rail: [0, 0, 12.2, N], railL: [1.2, 0, 12.2, N], railR: [-1.2, 0, 12.2, N],
  gallery: [0, 3, -18.6, N], stairTop: [8, 3, -17.6, W], behindDoor: [0, 0, -24, N],
  ...many('guard', 4, i => [(i % 2 ? 1 : -1) * (2.6 + (i >> 1) * 1.4), 0, -20.5, N]),
  ...many('watch', 4, i => [(i < 2 ? -1 : 1) * (3.1 + (i % 2) * 1.1), 0, 12.4, N]),
  // spare seats between the regular crew, and standing room for a fuller bridge
  ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7].map(i => ['crew' + (i + 9), [i % 2 ? 6.2 : -6.2, 0, -4.3 + (i >> 1) * 3.4 + (i % 2 ? -1 : 0), i % 2 ? E : W]]).filter(([, m]) => m[2] < 4.5 || m[0] < 0)),
  ...many('rank', 12, i => [(i % 2 ? 1 : -1) * 2.75, 0, -15.5 + (i >> 1) * 1.3, i % 2 ? W : E]),
  ...many('upper', 6, i => [-7 + i * 2.6, 3, -17.7, N]),
};
const walls = [
  low(-7.4, -0.5, 1.2, 15.5, 1.3), low(7.4, -0.5, 1.2, 15.5, 1.3),
  box(-8.6, -0.5, 1.2, 16, 8, { cam: false }), box(8.6, -0.5, 1.2, 16, 8, { cam: false }),
  low(0, 13.6, 10, 1, 1.1), low(-2, 13.3, 0.9, 0.8, 1.2), low(2, 13.3, 0.9, 0.8, 1.2),
  box(-5.5, 11.3, 3.2, 1, 2.8), box(5.5, 11.3, 3.8, 1, 3),
  box(-8.5, -13, 1, 4.4, 3), box(-8.5, -16.4, 1, 2, 2.6),
  seatc(-2.5, 4), seatc(2.5, 4), cyl(-3.25, 4.3, 0.25, 1, { cam: false, soft: true }),
  low(-3.9, -7, 1.6, 2.3, 1.6), low(3.9, -7, 1.6, 2.3, 1.6), low(-3.9, -0.6, 1.6, 2.3, 1.6),
  box(-8.9, 8, 0.8, 0.8, 3, { cam: false }), box(8.9, 8, 0.8, 0.8, 3, { cam: false }), box(-8.9, -9.6, 0.8, 0.8, 3, { cam: false }), box(8.9, -9.6, 0.8, 0.8, 3, { cam: false }),
  // gallery rail
  box(-1, -17, 16, 0.2, 4, { y0: 3.05, cam: false, soft: true }),
];
const maidWalls = [...walls, low(2.6, -2.1, 0.8, 0.7, 1.1), cyl(-5.4, -10, 0.8, 1, { cam: false, soft: true })];
const props = {
  door: { at: [0, 0, -22], size: [3, 3.5, 0.3], st: { open: 0 } }, coffee: { at: [-5.5, 1, 10.8, S], size: [0.4, 0.5, 0.4], st: { on: 0 } }, radar: { at: [5.5, 1.2, 10.8, S], size: [2, 1.4, 0.2], st: { on: 0, jam: 0 } },
  rental: { at: [-8.5, 0, -13, E], size: [4, 3, 0.5], st: { open: 0 } }, brake: { at: [-3.25, 0.9, 4.3, E], size: [0.3, 1.2, 0.3], st: { on: 0 } },
  speedo: { at: [0, 6.75, 15.5, S], size: [6, 1, 0.2], st: { level: 0 } }, cancel: { at: [2.6, 0, -2.1], size: [0.8, 1.1, 0.8], st: { open: 0 } },
  // additions: alarm 0..1 tints the hall red; warp 0..1 fills the windows with streaks, plaid 0..1 with tartan; lights dims the hall
  fx: { at: [0, 0, 0], size: [1, 1, 1], st: { alarm: 0, warp: 0, plaid: 0, lights: 1 } },
  ...Object.fromEntries([1, 2, 3, 4].map(i => ['pod' + i, { at: [-10 + i * 4, 3, -21.5], size: [2.4, 2.6, 1], st: { open: 1, gone: 0 } }])),
};
const shots = {
  est: shot([2.6, 3.0, -8.4], [0, 2.0, 10], 55), front: shot([0, 1.8, 14.2], [0, 1.5, 4], 50), window: shot([0, 2.4, 3], [0, 3.2, 30], 55), door: shot([0, 1.4, -14.5], [0, 1.4, -21], 40),
  radar: shot([3.6, 1.9, 6.6], [5.3, 1.75, 10.8], 42), feed: shot([5.5, 1.95, 8.3], [5.5, 1.95, 10.85], 40), pods: shot([0, 4.2, -9], [0, 4.2, -21], 58),
  // additions
  hall: shot([0, 2.2, 13.8], [0, 2.2, -12], 55), reverse: shot([-3, 3.4, 12.5], [1.5, 1.5, -10], 55), coffee: shot([-4.2, 1.7, 7.4], [-5.5, 1.5, 10.8], 42),
  rental: shot([-4.2, 1.7, -12], [-8.2, 1.6, -13], 45), tv: shot([-3.2, 1.8, -15.6], [-8.2, 1.7, -16.4], 45), speedo: shot([0, 5, 10.5], [0, 6.75, 15.5], 40),
  brake: shot([-2.2, 1.7, 5.2], [-3.25, 1.05, 4.3], 38), seats: shot([0, 1.5, 8], [0, 1, 4], 55), rail: shot([2.6, 1.5, 10.2], [0, 1.3, 12.4], 45),
  crewL: shot([2.5, 1.8, 6], [6.5, 1, -2], 50), crewR: shot([-2.5, 1.8, 6], [-6.5, 1, -2], 50), gunner: shot([3.6, 1.7, 3.6], [6.2, 1.2, 4.9], 42),
  cancel: shot([2.9, 1.6, -0.6], [2.6, 1.05, -2.1], 38), drums: shot([-2.6, 1.8, -10.6], [-6, 1.2, -10], 45), gallery: shot([-6, 5.2, -18], [2, 1, 6], 55),
  overhead: shot([0, 7.2, -6], [0, 0, 4], 60), hero: shot([0.6, 0.6, 11.5], [0.4, 1.5, 7.5], 45), outside: shot([0, 3.4, 12.5], [0, 4, 60], 50),
};
const env = { sky: 'space', noSky: false, fogSky: 0, neb1: [0.02, 0.025, 0.05], neb2: [0.03, 0.02, 0.04], flare: 0, rays: 0 };

// An alert on the bridge keeps the room's own light and adds red from the beacons.
const alert = { base: 'alarm', iblTint: [1.15, 0.95, 0.92], sun: 0xffd8cc, power: 1.0, fog: 0x140c0c, hemiC: 0xa89898, hemi: 0.7, exp: 1.25, fill: 0.26, fillC: 0xffd0c8, lampTint: 0xffa090, glowK: 1, gainC: [1.04, 0.98, 0.97], shade: [1, 0.98, 1], pulse: 0.12 };

export const bridge = {
  look: 'bridge', amb: 'bridge', env, bounds: [-9, -22, 9, 14], room: [-9, 0.2, -21.8, 9, 6.5, 14.6],
  cam: { dist: 4.5 }, place: { ground: 0x46423e, age: 0.4 },
  walls, marks, props, shots,
  floors: [{ box: [0, -19.5, 18, 5], h: 3 }, { box: [8, -13.5, 2, 7], h: 0, h1: 3, yaw: PI }],
  variants: {
    maid: { maid: true, walls: maidWalls },
    alarm: { look: alert, amb: 'alarm' }, red: { look: 'bridgeRed' },
    maidAlarm: { look: alert, amb: 'alarm', maid: true, walls: maidWalls },
  },
};
