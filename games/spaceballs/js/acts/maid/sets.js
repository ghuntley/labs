// Sets used only in the last act.
import { fbm, smooth, clamp } from '../../core/util.js';
const PI = Math.PI, E = PI / 2, W = -PI / 2, S = PI, N = 0;
const box = (x, z, w, d, h = 5, o = {}) => ({ box: [x, z, w, d], y0: -1, y1: h, ...o });
const many = (name, n, f) => Object.fromEntries(Array.from({ length: n }, (_, i) => [name + (i + 1), f(i)]));

// A mountain and forest on Druidia, seen only from afar.
export const PEAK = [0, 700];
export function alps(x, z) {
  const d = Math.hypot(x - PEAK[0], z - PEAK[1]), cone = Math.max(0, 1 - d / 520);
  return cone ** 1.3 * 380 + cone * fbm(x * 0.01, z * 0.01, 5, 4) * 90 + fbm(x * 0.006, z * 0.006, 2, 3) * 30 * smooth(clamp((Math.abs(z - 60) - 40) / 100, 0, 1)) + Math.max(0, z - 900) * 0.3;
}
const valley = {
  look: { base: 'day', shadowR: 80, dens: 0.0006 }, amb: 'none', bounds: [-100, -100, 100, 200], terrain: alps,
  marks: { mid: [0, 0, 60, N], peak: [PEAK[0], 380, PEAK[1], N] },
  props: { woods: { at: [0, 0, 60], size: [1, 1, 1], st: { lift: 0 } } },
  shots: { est: { pos: [0, 30, -80], at: [0, 150, 600], fov: 50 }, woods: { pos: [30, 18, -20], at: [0, 14, 70], fov: 50 }, peak: { pos: [0, 120, 150], at: [0, 280, 700], fov: 45 } },
};

// Inside Mega Maid's ear canal, where Eagle 5 hovers.
const canal = {
  look: { base: 'canal', exp: 1.6, power: 1.2 }, amb: 'canal', bounds: [-6, -20, 6, 24], room: [-7, 0.2, -24, 7, 10, 30], cam: { dist: 4 },
  marks: { hover: [0, 0, -8, N], ladder: [0, 0, -8.5, N], exit: [5.4, 0, 14, E], mid: [0, 0, 4, N] },
  props: { door: { at: [6.2, 0, 14, W], size: [1.6, 2.6, 0.2], st: { open: 0 } } },
  shots: { est: { pos: [3, 3, 20], at: [0, 4, -8], fov: 55 }, exit: { pos: [1, 2, 9], at: [6, 1.6, 14], fov: 50 } },
  variants: { alarm: { look: 'alarm', amb: 'alarm' } },
};

// The corridor outside the self-destruct room.
const corridor = {
  look: { base: 'prison', exp: 1.5 }, amb: 'prison', bounds: [-3, -18, 3, 14], room: [-3, 0.2, -18, 3, 4, 14], cam: { dist: 3.4 },
  walls: [box(-2.4, -8, 1.2, 1.2, 1.4, { cam: false }), box(2.4, 0, 1.2, 1.2, 1.4, { cam: false })],
  marks: { start: [0, 0, -16, N], guard: [0.6, 0, 11.5, N], behind: [0.6, 0, 10.6, N], panel: [-1.8, 0, 13.2, N], door: [0.6, 0, 13.4, N], mid: [0, 0, 0, N] },
  props: { door: { at: [0.6, 0, 14, S], size: [1.8, 2.8, 0.2], st: { open: 0 } }, panel: { at: [-1.8, 1.3, 13.95, S], size: [0.5, 0.6, 0.1], st: { ok: 0 } } },
  shots: { est: { pos: [1.5, 2.4, -17], at: [0, 1.4, 10], fov: 55 }, panel: { pos: [-1.6, 1.45, 12.9], at: [-1.8, 1.3, 14], fov: 40 } },
};

// The self-destruct room, where the duel is fought. The button sits in an alcove at +z.
const vault = {
  look: { base: 'bridge', sun: 0xe0e4f0, exp: 1.45, shadowR: 14 }, amb: 'prison', bounds: [-8, -10, 8, 12], room: [-8, 0.2, -10, 8, 6, 12], cam: { dist: 4.5 },
  walls: [box(-5.5, 10, 5, 4, 6), box(5.5, 10, 5, 4, 6), box(-7.5, -2, 1, 3, 1, { cam: false }), box(7.5, 3, 1, 2.4, 2.4)],
  marks: { door: [0, 0, -9.4, N], mid: [0, 0, 0, N], a: [0, 0, 2.5, S], b: [0, 0, -2.5, N], button: [0.7, 0, 11, N], bars: [0, 0, 7, N], reader: [3.6, 0, 7.3, N],
    guard: [-5.8, 0, -2, W], shelf: [-7.4, 1.05, -1.2, E], shelf2: [7.6, 1.4, -5, W], grate: [3, 0, 1, N], locker: [6.2, 0, 3, E], corner: [6, 0, -6, -2.2], ledge: [-7, 3.5, 4, E] },
  props: { door: { at: [0, 0, -10, N], size: [2.4, 3, 0.2], st: { open: 0 } }, bars: { at: [0, 0, 8.2, S], size: [6, 4, 0.2], st: { open: 1 } }, button: { at: [0, 1.5, 11.9, S], size: [0.4, 0.4, 0.2], st: { on: 0 } }, locker: { at: [7.5, 0, 3, W], size: [2.4, 2.4, 0.8], st: { dent: 0 } } },
  shots: { est: { pos: [6, 4, -9], at: [0, 1.2, 4], fov: 58 }, button: { pos: [0, 1.45, 10.4], at: [0, 1.35, 12], fov: 40 }, bars: { pos: [1.5, 1.8, 2], at: [0, 1.8, 10], fov: 50 }, door: { pos: [1, 1.4, -3], at: [0, 1.4, -10], fov: 45 } },
  variants: { alarm: { look: 'alarm', amb: 'alarm' } },
};

// The escape pod gallery.
const podbay = {
  look: { base: 'bridgeRed', exp: 1.6 }, amb: 'alarm', bounds: [-12, -5, 12, 4], room: [-12, 0.2, -5, 12, 5, 4], cam: { dist: 4 },
  walls: [box(0, 4.2, 24, 0.4, 5)],
  marks: { start: [-10.5, 0, -2, E], mid: [0, 0, -1, N], ...many('pod', 4, i => [-7.5 + i * 5, 0, 3.3, S]), ...many('at', 4, i => [-7.5 + i * 5 + 0.6, 0, 1.2, N]) },
  props: Object.fromEntries([1, 2, 3, 4].map(i => ['hatch' + i, { at: [-12.5 + i * 5, 0, 4, S], size: [2, 2.6, 0.3], st: { open: 1, gone: 0 } }])),
  shots: { est: { pos: [-11, 3, -4.5], at: [4, 1.4, 3], fov: 60 }, ...many('pod', 4, i => ({ pos: [-7.5 + i * 5 - 1.2, 1.7, -1.6], at: [-7.5 + i * 5, 1.4, 3.6], fov: 48 })) },
};

// A truck stop floating in space. The counter runs along x; customers sit on the -z side.
export const STOOLS = [-6, -4.8, -3.6, -1.2, 0, 2.4, 3.6, 4.8, 6];
export const TABLES = [[-5, -4.5], [0, -5], [5, -4.5]];
const diner = {
  look: 'diner', amb: 'diner', env: { sky: 'space', noSky: false, fogSky: 0, flare: 0, rays: 0, dens: 0.0004, fogStart: 30, neb1: [0.16, 0.22, 0.5], neb2: [0.4, 0.16, 0.34], neb: 4, gain: 2, stars: 3, sunAt: [-0.6, 0.3], bodies: [[-1.35, -0.01, 0.06, 0xd09060, 5], [-1.95, 0.02, 0.025, 0x90b0e0, 1]] }, bounds: [-9, -8, 9, 6], room: [-9, 0.2, -8, 9, 4, 6], cam: { dist: 3.6 },
  walls: [box(0, 2, 15, 1, 0.85, { cam: false }), box(0, 5.5, 18, 1, 1.1, { cam: false }), ...TABLES.map(([x, z]) => ({ cyl: [x, z, 0.8], y0: -1, y1: 0.8, cam: false }))],
  marks: { door: [-8.4, 0, -1.5, E], mid: [0, 0, -1.5, N], starr: [-1.2, 0, 1.05, N], barf: [0, 0, 1.05, N], serve: [-0.6, 0, 3.1, S], serve2: [4.2, 0, 3.1, S],
    kane: [4.8, 0, 1.05, N], trucker: [6, 0, 1.05, N], patron: [3.6, 0, 1.05, N], table: [0.6, 0, -3.8, S], guest1: [-0.9, 0, -5.4, 1.2], guest2: [0.9, 0, -5.6, -1.1],
    top: [4.8, 0.85, 2, W], topEnd: [-6.8, 0.85, 2, W], flap: [-7.6, 0.85, 2, E],
    ...Object.fromEntries(STOOLS.map((x, i) => ['stool' + (i + 1), [x, 0, 1.05, N]])) },
  props: { flap: { at: [-7.6, 0.85, 2, E], size: [0.6, 0.7, 0.1], st: { open: 0 } } },
  shots: { est: { pos: [8, 2.8, -7], at: [-1, 1, 2], fov: 58 }, bar: { pos: [-0.6, 1.55, 3.6], at: [-0.6, 1.25, 1], fov: 45 }, bar2: { pos: [4.8, 1.6, 3.8], at: [4.8, 1.25, 1], fov: 50 }, top: { pos: [0, 1.6, -0.5], at: [0, 1.1, 2], fov: 45 } },
};

// The beach where Mega Maid's head comes to rest. Sea toward -x.
export function shore(x, z) {
  const slope = clamp((x + 30) * 0.06, -6, 3), cliff = smooth(clamp((x - 50) / 40, 0, 1)) * (40 + fbm(x * 0.03, z * 0.03, 4, 4) * 40);
  return slope + cliff + fbm(x * 0.05, z * 0.05, 8, 2) * 0.8;
}
const beach = {
  look: 'beach', amb: 'beach', bounds: [-40, -150, 60, 200], terrain: shore,
  marks: { head: [-5, 0, 120, S], ride: [15, 0, -60, N], stop: [12, 0, 20, -0.2], nose: [-5, 0, 86, S] },
  shots: { est: { pos: [30, 6, -40], at: [-5, 25, 120], fov: 50 }, sky: { pos: [20, 4, 0], at: [-5, 120, 120], fov: 55 } },
};

export const sets = { valley, canal, corridor, vault, podbay, diner, beach };
