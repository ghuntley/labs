import { S, N, E, W, shot } from './util.js';

// Open space. Variants add scenery far from the flight path.
export const space = {
  look: 'space', amb: 'space', floor: null, bounds: [-5000, -5000, 5000, 5000],
  marks: {
    origin: [0, 0, 0, N], far: [0, 0, 1500, S], near: [0, 0, 60, S], planet: [-1500, -600, 4000, 0],
    left: [80, 0, 40, W], right: [-80, 0, 40, E], above: [0, 200, 0, N], below: [0, -200, 0, N], behind: [0, 0, -400, N],
    planetLow: [0, -1400, 1200, 0], planetRight: [2500, -1200, 5000, 0], orbit: [0, 0, 2600, S],
  },
  // fx: warp and plaid wrap a tunnel around the camera along +z; dust scales the drifting motes
  props: { fx: { at: [0, 0, 0], size: [1, 1, 1], st: { warp: 0, plaid: 0, dust: 1 } } },
  shots: {
    est: shot([0, 5, -30], [0, 0, 50], 50),
    vista: shot([60, 20, -120], [0, 0, 200], 50), chase: shot([0, 4, -18], [0, 1, 30], 60), ahead: shot([4, 2, 25], [0, 0, 0], 45),
    flank: shot([30, 3, 0], [0, 0, 0], 45), under: shot([10, -25, -20], [0, 0, 10], 55), planet: shot([0, 10, -60], [-600, -240, 1600], 55),
    epic: shot([400, 150, -900], [0, 0, 600], 50),
  },
  variants: {
    warm: { look: 'spaceWarm' },
    druidia: { backdrop: 'druidia' }, vega: { backdrop: 'vega', look: 'spaceWarm' }, spaceball: { backdrop: 'spaceballWorld' },
    asteroids: { rocks: 1 }, hyper: { hyper: 1 }, clear: { clear: 1 },
  },
};
