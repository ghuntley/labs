import { S, N, shot } from './util.js';

// Inside the princess's space sedan. Built a little roomier than life so cameras fit.
export const car = {
  look: 'car', amb: 'car', env: { sky: 'space', noSky: false, fogSky: 0, flare: 0, rays: 0, neb1: [0.02, 0.025, 0.05], neb2: [0.03, 0.02, 0.04] }, outside: 'space',
  bounds: [-1, -1.8, 1, 1.2], room: [-1.0, 0.1, -1.8, 1.0, 1.6, 2.0], near: 0.05, place: { ground: 0x807868, age: 0.1 },
  marks: { driver: [0.48, 0, 0, N], passenger: [-0.48, 0, 0, N], back: [0.45, 0, -1.25, N], back2: [-0.45, 0, -1.25, N], roof: [0, 1.2, -0.55, N], dash: [0, 0.85, 0.85, S], middle: [0, 0, -0.85, N] },
  props: {
    roof: { at: [0, 1.68, -0.75], size: [1.1, 0.05, 0.9], st: { open: 0 } }, ladder: { at: [0, 0, -0.85], size: [0.5, 3, 0.1], visible: false },
    fx: { at: [0, 0, 0], size: [1, 1, 1], st: { warp: 0, alarm: 0, lights: 1, beam: 0 } },
  },
  shots: {
    est: shot([0, 1.3, 1.15], [0, 1.12, 0], 64), wind: shot([0, 1.35, -1.5], [0, 1.15, 8], 58), up: shot([0.25, 0.95, 0.75], [0, 2.0, -0.8], 60),
    driver: shot([0.2, 1.18, 1.2], [0.48, 1.1, 0], 40), passenger: shot([-0.2, 1.18, 1.2], [-0.48, 1.08, 0], 40),
    dash: shot([0, 1.2, 0.1], [0, 0.8, 0.9], 45), back: shot([0, 1.4, 0.6], [0, 1.0, -1.2], 55), side: shot([1.0, 1.25, 0.6], [-0.5, 1.05, 0], 50),
  },
  variants: { day: { env: { sky: 'day', noSky: false, fogSky: 0, flare: 0, rays: 0, dens: 0.0004, fogStart: 30 }, outside: 'day' } },
};
