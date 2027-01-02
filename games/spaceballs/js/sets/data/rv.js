import { E, W, S, N, box, low, seatc, shot } from './util.js';

// Inside Eagle 5. The cab is at +z, the lounge behind a curtained doorway.
const marks = {
  pilot: [0.68, 0, 3.15, -0.12], copilot: [-0.68, 0, 3.15, 0.12], back1: [0.55, 0, 2.2, -0.1], back2: [-0.55, 0, 2.2, 0.1],
  aisle: [0, 0, 1.1, N], galley: [0.6, 0, -0.5, E], door: [-1.05, 0, 0.6, E], mid: [0, 0, -1.5, N], rear: [0, 0, -4, N],
  bunk: [-1.2, 0, -2.6, E], bunk2: [1.2, 0, -3.2, W], hatch: [0, 0, -0.6, N], tank: [0, 0, 0.4, N], doorway: [0, 0, 1.55, N],
  tv: [0.08, 2.12, 4.25, S], dash: [0, 1.0, 3.95, S], glovebox: [-0.72, 0.72, 3.92, S], lever: [0, 0.75, 3.45, S],
  // additions
  bunk3: [-1.2, 0, -3.5, E], bunk4: [1.2, 0, -4.0, W], fridge: [0.6, 0, 0.85, E], laundry: [0.6, 0, -4.2, S], pegboard: [-0.6, 0, -4.3, S],
  guest: [0, 0, 2.3, N], outside: [-2.4, -0.6, 0.6, E], window: [0, 1.4, 30, S],
};
const walls = [
  low(1.35, -0.55, 0.6, 2.3, 0.95), box(1.35, 0.95, 0.6, 0.7, 2.4), low(1.35, -3.65, 0.6, 2.4, 0.5),
  low(-1.35, -2.9, 0.6, 2.8, 0.5), low(-1.4, -0.8, 0.5, 1.2, 0.9), low(0, -5.05, 3.2, 0.4, 0.8),
  box(1.3, 1.6, 0.7, 0.15, 2.4, { cam: false }), box(-1.3, 1.6, 0.7, 0.15, 2.4, { cam: false }),
  seatc(0.68, 3.15, 0.28), seatc(-0.68, 3.15, 0.28), low(0, 3.75, 0.36, 0.8, 0.8),
];
const props = {
  door: { at: [-1.65, 0, 0.6, E], size: [0.9, 2, 0.1], st: { open: 0 } }, hatch: { at: [0, 0, -0.6], size: [0.9, 0.05, 0.9], st: { open: 0 } },
  lever: { at: [0, 0.75, 3.45], size: [0.1, 0.3, 0.1], st: { on: 0 } }, scope: { at: [-1.0, 2.4, 3.6], size: [0.2, 0.8, 0.2], st: { down: 0 } },
  tank: { at: [0, 0, 0.4], size: [0.4, 0.05, 0.4], st: { open: 0, glow: 0 } }, glovebox: { at: [-0.72, 0.72, 3.92], size: [0.4, 0.2, 0.1], st: { open: 0, empty: 0 } },
  autopilot: { at: [0.68, 1.02, 4.0], size: [0.4, 0.1, 0.05], st: { on: 0 } }, mess: { at: [0, 0, -2], size: [2, 0.5, 4], st: { on: 1 } },
  // additions: warp and plaid fill the windows; alarm reddens the cabin; lights dims it; curtains 1 draws them; tv 0 switches the set off
  fx: { at: [0, 0, 0], size: [1, 1, 1], st: { warp: 0, plaid: 0, alarm: 0, lights: 1, curtains: 0, tv: 1 } },
};
const shots = {
  est: shot([0.3, 1.7, -4.7], [0, 1.2, 3], 55), cab: shot([0, 1.36, 4.7], [0, 1.14, 3], 62), wind: shot([0, 1.5, 1.9], [0, 1.45, 12], 50),
  rear: shot([0, 1.65, 1.3], [0, 1.0, -3.5], 58), tv: shot([0, 1.6, 2.6], [0, 2.05, 4.25], 42), feed: shot([0.08, 1.9, 3.4], [0.08, 2.12, 4.25], 40),
  // additions
  lounge: shot([0.9, 1.7, -4.6], [-0.3, 1.0, -1], 58), galley: shot([-0.9, 1.6, 0.3], [1.2, 1.1, -0.6], 50), door: shot([0.8, 1.5, -0.4], [-1.6, 1.2, 0.6], 50),
  bunk: shot([0.9, 1.3, -1.6], [-1.2, 1.0, -2.7], 45), bunk2: shot([-0.9, 1.3, -2.2], [1.2, 1.0, -3.3], 45),
  hatch: shot([0.7, 1.9, 0.4], [0, 0, -0.6], 50), tank: shot([0.35, 0.95, -0.15], [0, 0, 0.4], 40), glovebox: shot([-0.25, 1.05, 3.45], [-0.72, 0.72, 3.95], 40),
  lever: shot([0.45, 1.15, 3.05], [0, 0.85, 3.45], 38), dash: shot([0.25, 1.35, 3.3], [0.68, 1.0, 4.05], 40), scope: shot([-0.1, 1.35, 4.5], [-0.6, 1.3, 3.3], 45),
  pilot: shot([0.3, 1.28, 4.45], [0.68, 1.15, 3.15], 40), copilot: shot([-0.3, 1.28, 4.45], [-0.68, 1.15, 3.15], 40),
  side: shot([1.45, 1.4, 3.7], [-0.5, 1.1, 3.1], 50), doorway: shot([0, 1.5, -0.6], [0, 1.3, 4], 50), gang: shot([0, 1.5, 4.75], [0, 1.25, 2.5], 68),
};
const sky = s => ({ sky: s, noSky: false, fogSky: 0, flare: 0, rays: 0, dens: 0.0004, fogStart: 30 });

export const rv = {
  look: { base: 'rv', sat: 0.95, exp: 1.15 }, amb: 'rv', env: { ...sky('space'), neb1: [0.02, 0.025, 0.05], neb2: [0.03, 0.02, 0.04] }, outside: 'space',
  bounds: [-1.6, -5.2, 1.6, 3.9], room: [-1.5, 0.2, -5.0, 1.5, 2.3, 4.6],
  cam: { dist: 2.6, height: 1.5, shoulder: 0.2, pitch: 0.15 }, place: { ground: 0x6a4a2a, age: 0.6 },
  walls, marks, props, shots,
  variants: {
    desert: { env: sky('day'), outside: 'desert' }, night: { env: sky('night'), outside: 'night' },
    canal: { env: { sky: 'grad', noSky: true }, look: { base: 'rv', sun: 0xffb0a0, power: 0.8 }, outside: 'canal' },
    day: { env: sky('day'), outside: 'day' },
    city: { env: sky('night'), outside: 'city' }, hyper: { outside: 'hyper' }, dusk: { env: sky('dusk'), outside: 'dusk' },
  },
};
