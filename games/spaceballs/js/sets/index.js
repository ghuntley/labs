// Sets shared by several acts. Pure data. Keep every mark, prop and shot named here.
// Marks are [x, y, z, yaw]. Yaw 0 faces +z; PI/2 faces +x.
import { fbm, smooth, clamp } from '../core/util.js';

const PI = Math.PI, E = PI / 2, W = -PI / 2, S = PI, N = 0;
const box = (x, z, w, d, h = 3, o = {}) => ({ box: [x, z, w, d], y0: -1, y1: h, ...o });
const cyl = (x, z, r, h = 3, o = {}) => ({ cyl: [x, z, r], y0: -1, y1: h, ...o });
const many = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + (i + 1), f(i)]));

// Rolling dunes with flat clearings for the camp, the landing site and the temple door.
export const DUNES = { camp: [0, 0], landing: [-40, -30], temple: [45, 40], field: [0, 90] };
export function dune(x, z) {
  let flat = 1;
  for (const [k, [cx, cz]] of Object.entries(DUNES)) { const r = k === 'field' ? 40 : 14; flat = Math.min(flat, smooth(clamp((Math.hypot(x - cx, z - cz) - r) / 22, 0, 1))); }
  const far = smooth(clamp((Math.hypot(x, z - 20) - 130) / 200, 0, 1));
  return flat * (fbm(x * 0.018, z * 0.03, 7, 3) - 0.35) * 14 + far * fbm(x * 0.004, z * 0.004, 3, 3) * 90;
}

const bridge = {
  look: 'bridge', amb: 'bridge', env: { sky: 'space', noSky: false, fogSky: 0 }, bounds: [-9, -22, 9, 14], room: [-9.5, 0.2, -22, 9.5, 7, 14.5],
  cam: { dist: 4.5 },
  walls: [box(-7.5, 0, 2, 16, 1.1), box(7.5, 0, 2, 16, 1.1), box(0, 13.5, 10, 1, 1.1), box(-5.5, 11, 2, 1, 2), box(5.5, 11, 2.4, 1, 2.2), box(-8.5, -13, 1, 4, 3)],
  marks: {
    door: [0, 0, -21, N], entry: [0, 0, -15, N], mid: [0, 0, -4, N], front: [0, 0, 10, N],
    helmet: [0.8, 0, 8, N], sandurz: [-0.9, 0, 7.6, N], skroob: [2.4, 0, 7.2, N], rico: [-1.2, 0, 5.5, N],
    coffee: [-5.5, 0, 9.8, N], radar: [5.5, 0, 9.8, N], radarTech: [4.2, 0, 9.8, N], rental: [-7.2, 0, -13, W],
    seat: [-2.5, 0, 4, N], seat2: [2.5, 0, 4, N], brake: [-3.6, 0, 5, E], console: [0, 0, 12.4, N],
    gunner: [6.2, 0, 4, E], major: [5, 0, 2.5, E], drums: [-6, 0, -8, E], cancel: [0, 0, -2, S],
    ...many('crew', 8, i => [i % 2 ? 6.2 : -6.2, 0, -6 + (i >> 1) * 3.4 + (i % 2 ? -1 : 0), i % 2 ? E : W]),
    ...many('pod', 4, i => [-6 + i * 4, 3, -19, S]), ladder: [8, 0, -9.5, S],
    window: [0, 4, 30, S],
  },
  floors: [{ box: [0, -19.5, 18, 5], h: 3 }, { box: [8, -13.5, 2, 7], h: 0, h1: 3, yaw: PI }],
  props: {
    door: { at: [0, 0, -22], size: [3, 3.5, 0.3], st: { open: 0 } }, coffee: { at: [-5.5, 1, 11], size: [0.4, 0.5, 0.4] }, radar: { at: [5.5, 1.2, 10.5], size: [2, 1.4, 0.2] },
    rental: { at: [-8.5, 0, -13, E], size: [4, 3, 0.5], st: { open: 0 } }, brake: { at: [-4.2, 0, 5], size: [0.3, 1.2, 0.3], st: { on: 0 } },
    speedo: { at: [0, 6, 14], size: [6, 1, 0.2], st: { level: 0 } }, cancel: { at: [0, 0, -3], size: [0.8, 1.1, 0.8], st: { open: 0 } },
    ...Object.fromEntries([1, 2, 3, 4].map(i => ['pod' + i, { at: [-10 + i * 4, 3, -21.5], size: [2.4, 2.6, 1], st: { open: 1, gone: 0 } }])),
  },
  shots: { est: { pos: [6, 5, -14], at: [0, 1.5, 8], fov: 55 }, front: { pos: [0, 1.8, 13.5], at: [0, 1.4, 6], fov: 45 }, window: { pos: [0, 2.4, 3], at: [0, 3, 30], fov: 55 }, door: { pos: [0, 1.3, -10], at: [0, 1.5, -21], fov: 40 }, radar: { pos: [4.5, 2, 7], at: [5.5, 1.8, 10.5], fov: 40 }, feed: { pos: [5.5, 2.5, 8], at: [5.5, 2.6, 11.4], fov: 45 }, pods: { pos: [0, 4, -10], at: [0, 4, -21], fov: 55 } },
  variants: { maid: {}, alarm: { look: 'alarm', amb: 'alarm' }, red: { look: 'bridgeRed' } },
};

// The Winnebago. Cab at +z, living quarters behind.
const rv = {
  look: 'rv', amb: 'rv', env: { sky: 'space', noSky: false, fogSky: 0 }, bounds: [-1.5, -5, 1.5, 4.2], room: [-1.45, 0.2, -5, 1.45, 2.3, 4.6],
  cam: { dist: 2.6, height: 1.5, shoulder: 0.2, pitch: 0.15 },
  walls: [box(1.25, -0.5, 0.5, 2, 1), box(-1.2, -2.6, 0.6, 2.4, 0.5, { cam: false }), box(1.2, -3.2, 0.6, 2, 0.5, { cam: false })],
  marks: {
    pilot: [0.65, 0, 3.2, N], copilot: [-0.65, 0, 3.2, N], back1: [0.6, 0, 2, N], back2: [-0.6, 0, 2, N],
    aisle: [0, 0, 1.2, N], galley: [0.5, 0, -0.5, E], door: [-1, 0, 0.6, E], mid: [0, 0, -1.5, N], rear: [0, 0, -4, N],
    bunk: [-1.1, 0, -2.6, E], bunk2: [1.1, 0, -3.2, W], hatch: [0, 0, -0.6, N], tank: [0, 0, 0.4, N], doorway: [0, 0, 1.5, N],
    tv: [0, 2.05, 4.3, S], dash: [0, 1.1, 4.1, S], glovebox: [-0.65, 0.8, 4, S], lever: [0, 0.9, 3.6, S],
  },
  props: {
    door: { at: [-1.5, 0, 0.6, E], size: [0.9, 2, 0.1], st: { open: 0 } }, hatch: { at: [0, 0, -0.6], size: [0.9, 0.05, 0.9], st: { open: 0 } },
    lever: { at: [0, 0.8, 3.6], size: [0.1, 0.3, 0.1], st: { on: 0 } }, scope: { at: [-0.65, 2.3, 3.6], size: [0.2, 0.8, 0.2], st: { down: 0 } },
    tank: { at: [0, 0, 0.4], size: [0.4, 0.05, 0.4], st: { open: 0, glow: 0 } }, glovebox: { at: [-0.65, 0.8, 4], size: [0.4, 0.2, 0.1], st: { open: 0 } },
    autopilot: { at: [0.65, 1.15, 4.1], size: [0.4, 0.1, 0.05], st: { on: 0 } }, mess: { at: [0, 0, -2], size: [2, 0.5, 4], st: {} },
  },
  shots: { est: { pos: [0, 1.6, -4.5], at: [0, 1.1, 3], fov: 55 }, cab: { pos: [0, 1.35, 4.9], at: [0, 1.15, 3], fov: 62 }, wind: { pos: [0, 1.5, 1.6], at: [0, 1.3, 12], fov: 55 }, rear: { pos: [0, 1.6, 1.5], at: [0, 1, -3.5], fov: 58 }, tv: { pos: [0, 1.7, 3.1], at: [0, 2.05, 4.3], fov: 40 }, feed: { pos: [0, 1.75, 3.3], at: [0, 2.05, 4.3], fov: 40 } },
  variants: { desert: { env: { sky: 'day', noSky: false, fogSky: 0 } }, night: { env: { sky: 'night', noSky: false, fogSky: 0 } }, canal: { env: { sky: 'grad', noSky: true }, look: { base: 'rv', sun: 0xffb0a0, power: 0.8 } }, day: { env: { sky: 'day', noSky: false, fogSky: 0 } } },
};

const car = {
  look: 'car', amb: 'car', env: { sky: 'space', noSky: false, fogSky: 0 }, bounds: [-1, -1.6, 1, 1.4], room: [-1.1, 0.1, -1.8, 1.1, 1.7, 1.8],
  marks: { driver: [0.45, 0, 0, N], passenger: [-0.45, 0, 0, N], back: [0.4, 0, -1.1, N], back2: [-0.4, 0, -1.1, N], roof: [0, 1.2, -0.5, N], dash: [0, 0.9, 0.9, S] },
  props: { roof: { at: [0, 1.6, -0.4], size: [1, 0.05, 0.8], st: { open: 0 } }, ladder: { at: [0, 0, -0.7], size: [0.5, 3, 0.1], visible: false } },
  shots: { est: { pos: [0, 1.15, 1.9], at: [0, 1.05, 0], fov: 60 }, wind: { pos: [0, 1.3, -1.6], at: [0, 1.1, 8], fov: 60 }, up: { pos: [0.3, 0.8, 0.8], at: [0, 2.2, -0.5], fov: 60 } },
};

const office = {
  look: 'office', amb: 'office', bounds: [-7, -6, 7, 6], room: [-7, 0.2, -6, 7, 4.5, 6], cam: { dist: 3.6 },
  walls: [box(0, 2.5, 3.2, 1.2, 0.85)],
  marks: { desk: [0, 0, 3.6, S], chair: [0, 0, 3.7, S], visitor: [0, 0, 0.8, N], visitor2: [1.5, 0, 0.6, N], door: [6.5, 0, -3, W], pod: [-5.5, 0, 2.6, N], podIn: [-5.5, 0, 4, S],
    wall: [-6.9, 2.2, -1.5, E], watch: [-3.5, 0, -1.5, W], watch2: [-3.3, 0, -0.2, W], table: [4, 0, 2.5, W], doctor: [3.2, 0, 3.8, W], nurse: [4.5, 0, 4, W], orderly: [4.5, 0, 1, W], mid: [0, 0, -2, N] },
  props: { drawer: { at: [0.8, 0.6, 3.1], size: [0.6, 0.2, 0.5], st: { open: 0 } }, door: { at: [7, 0, -3, W], size: [1.8, 2.8, 0.2], st: { open: 0 } }, pod: { at: [-5.5, 0, 4], size: [2, 3, 2], st: { on: 0 } }, table: { at: [4, 0, 2.5, W], size: [1, 2.2, 0.4], st: { tilt: 0 }, visible: false } },
  shots: { est: { pos: [5, 2.6, -5.5], at: [0, 1.2, 2.5], fov: 55 }, desk: { pos: [0, 1.5, -0.5], at: [0, 1.2, 3.6], fov: 40 }, wall: { pos: [-1.5, 1.8, -2.5], at: [-6.9, 2.1, -1.5], fov: 50 }, feed: { pos: [-2.8, 2.1, -1.5], at: [-6.9, 2.2, -1.5], fov: 42 } },
};

const control = {
  look: 'control', amb: 'control', bounds: [-10, -9, 10, 9], room: [-10, 0.2, -9, 10, 7, 9], cam: { dist: 4.5 },
  walls: [box(-5, 3, 4, 1, 1), box(5, 3, 4, 1, 1), box(-5, -2, 4, 1, 1), box(5, -2, 4, 1, 1)], floors: [{ cyl: [-8, -6.5, 1.2], h: 0.3 }],
  marks: { door: [0, 0, -8.5, N], mid: [0, 0, -3, N], front: [0, 0, 5.5, N], zircon: [1.2, 0, 4.5, S], snotty: [-5.8, 0, -6, W], podIn: [-8, 0.3, -6.5, E], pod: [-6.3, 0, -7.5, W],
    twin1: [-1.2, 0, 0.5, S], twin2: [-2, 0, 0.8, S], screen: [0, 3.5, 9, S], ...many('crew', 6, i => [(i % 2 ? 4 : -4) - (i % 2 ? -1 : 1) * ((i >> 1) % 2) * 1.5, 0, i < 4 ? 2 : -3, N]) },
  props: { pod: { at: [-8, 0, -6.5], size: [2.4, 0.3, 2.4], st: { on: 0 } }, door: { at: [0, 0, -9], size: [2.4, 3, 0.2], st: { open: 0 } } },
  shots: { est: { pos: [7, 4.5, -8], at: [0, 1.5, 4], fov: 58 }, screen: { pos: [0, 2, 0], at: [0, 3.5, 9], fov: 50 }, feed: { pos: [0, 3, 1.5], at: [0, 3.5, 9], fov: 45 }, pod: { pos: [-4, 1.7, -4.5], at: [-8, 1.6, -6.5], fov: 45 } },
};

const pews = []; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) pews.push(box(s * 5, -10 + i * 2.6, 6, 0.7, 1, { cam: false }));
const chapel = {
  look: 'chapel', amb: 'chapel', bounds: [-10, -20, 10, 18], room: [-10, 0.2, -20, 10, 12, 18], cam: { dist: 4.5 },
  walls: pews, floors: [{ box: [0, 14, 12, 6], h: 0.6 }, { box: [0, 10.4, 4, 1.2], h: 0, h1: 0.6 }],
  marks: { door: [0, 0, -19, N], vestry: [0.5, 0, -16, N], vestry2: [-0.5, 0, -16, N], vestry3: [0, 0, -17.5, N], usher: [1.8, 0, -14.5, W], aisle: [0, 0, -4, N], aisle2: [-0.9, 0, -4, N], halfway: [0, 0, 2, N],
    bride: [0.7, 0.6, 12.5, N], groom: [-0.7, 0.6, 12.5, N], minister: [0, 0.6, 14.5, S], maid: [2.2, 0.6, 12, N], best: [-2.2, 0.6, 12, N], father: [2.6, 0, 9, N], organ: [-8, 0, 12, E], exit: [9.5, 0, 9, E], side: [8.8, 0, 0, N],
    ...many('pew', 14, i => [(i % 2 ? 1 : -1) * (3 + ((i >> 1) % 3) * 1.6), 0, -9.4 + (i >> 1) * 2.6, N]) },
  props: { door: { at: [0, 0, -20], size: [4, 5, 0.3], st: { open: 0 } } },
  shots: { est: { pos: [0, 6, -18], at: [0, 1.5, 12], fov: 55 }, altar: { pos: [0, 2.2, 6], at: [0, 1.9, 13], fov: 45 }, back: { pos: [0, 3, 15.5], at: [0, 1.5, -10], fov: 55 } },
  variants: { again: {} },
};

// Outside the chapel and palace on Druidia, with the launch ramp.
const grounds = {
  look: 'day', amb: 'palace', bounds: [-40, -40, 40, 30], cam: { dist: 5 },
  walls: [box(0, 40, 40, 20, 30)],
  marks: { door: [0, 0, 29, S], steps: [0, 0, 22, S], mid: [0, 0, 5, S], car: [10, 0, -8, S], carDoor: [8.4, 0, -8, E], ramp: [10, 0, -20, S], sign: [-7, 0, 18, S], landing: [-15, 0, -15, E], crowd: [0, 0, 20, S] },
  props: { sign: { at: [-7, 0, 19, S], size: [3, 2.4, 0.3] }, ramp: { at: [10, 0, -10, S], size: [4, 0.3, 10], st: { tilt: 0 } } },
  shots: { est: { pos: [25, 8, -35], at: [0, 10, 30], fov: 50 }, sign: { pos: [-7, 1.7, 14.5], at: [-7, 1.6, 19], fov: 40 }, sky: { pos: [0, 60, -140], at: [0, 15, 30], fov: 50 } },
  variants: { again: {}, palace: {} },
};

const [lx, lz] = DUNES.landing, [tx, tz] = DUNES.temple, [fx, fz] = DUNES.field;
const desert = {
  look: 'desert', amb: 'desert', bounds: [-110, -90, 110, 150], terrain: dune, cam: { dist: 5 },
  marks: { camp: [0, 0, 0, N], fire: [0, 0, 0, N], sit1: [1.3, 0, 1.2, -2.3], sit2: [0.4, 0, 1.8, -2.9], sit3: [-1.8, 0, -0.6, 1.3], sit4: [1.6, 0, -1.6, -0.8],
    landing: [lx, 0, lz, E], shipDoor: [lx, 0, lz + 3.5, N], trek1: [-25, 0, -15, 0.9], trek2: [15, 0, 15, 0.8], trek3: [30, 0, 28, 0.8],
    temple: [tx, 0, tz, S], templeOut: [tx, 0, tz - 6, N], lure: [tx + 8, 0, tz - 16, -2.6], field: [fx, 0, fz, N], cruiser: [fx - 20, 0, fz - 20, 0.6],
    ...many('row', 4, i => [fx - 18 + i * 12, 0, fz + 5, S]) },
  props: { fire: { at: [0, 0, 0], size: [1, 0.5, 1], visible: false }, hatch: { at: [tx, 0, tz], size: [3, 0.2, 3], st: { open: 0, found: 0 } } },
  shots: { est: { pos: [20, 8, -30], at: [0, 1, 0], fov: 50 }, camp: { pos: [4, 1.6, -4], at: [0, 0.8, 0.5], fov: 45 }, sky: { pos: [0, 1.2, 0], at: [10, 30, 40], fov: 55 } },
  variants: { night: { look: 'night', amb: 'night' }, harsh: { look: 'desertHarsh' }, dusk: { look: 'dusk' }, golden: { look: 'golden' } },
};

const space = {
  look: 'space', amb: 'space', floor: null, bounds: [-5000, -5000, 5000, 5000], marks: { origin: [0, 0, 0, N], far: [0, 0, 1500, S], near: [0, 0, 60, S], planet: [-1500, -600, 4000, 0] },
  shots: { est: { pos: [0, 5, -30], at: [0, 0, 50], fov: 50 } },
  variants: { warm: { look: 'spaceWarm' } },
};

// Small backdrops for people seen only on a screen.
const booth = (look, o = {}) => ({ look, amb: 'none', bounds: [-4, -4, 4, 4], room: [-4, 0.2, -4, 4, 4, 4], marks: { host: [0, 0, -1, N], side: [1.6, 0, -0.6, -0.3], side2: [-1.6, 0, -0.6, 0.3], front: [0, 0, 1, N] }, shots: { est: { pos: [0, 1.5, 3.2], at: [0, 1.3, -1], fov: 45 } }, ...o });

const throne = {
  look: 'palace', amb: 'palace', bounds: [-10, -14, 10, 12], room: [-10, 0.2, -14, 10, 10, 12], cam: { dist: 4.5 },
  floors: [{ box: [0, 9.5, 8, 5], h: 0.5 }],
  marks: { door: [0, 0, -13, N], mid: [0, 0, -3, N], throne: [0, 0.5, 10, S], king: [0, 0, 5, S], guest: [0, 0, 3.5, N], guest2: [1.3, 0, 2.8, N], guest3: [-1.3, 0, 2.8, N], guest4: [2.4, 0, 2, -0.4], chair: [4, 0, 6, -0.5], usher: [2, 0, -12, W], window: [-9, 0, 0, W] },
  props: { door: { at: [0, 0, -14], size: [4, 5, 0.3], st: { open: 0 } } },
  shots: { est: { pos: [6, 4, -12], at: [0, 1.5, 6], fov: 55 } },
  variants: { study: {} },
};

export const sets = { space, bridge, rv, car, office, control, chapel, grounds, desert, throne, lair: booth('lair'), news: booth('control'),
  // callers' booths
  royal: booth('palace'), comms: booth('control') };
