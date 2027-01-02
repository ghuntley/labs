import { block, N, S, E, W } from '../../../core/kit.js';

// A downtown street. Road runs along X (z -6..6). The hero facade is on the south side at z = 10.
// Default: Heart O' the City Hotel at night. 'day': the Metacortex entrance. 'lafayette': the Lafayette at night.
const car = (x, z, yaw = E, o = {}) => ({ kind: 'car', pos: [x, 0, z], yaw, size: [1.9, 1.45, 5], mat: 'metal', solid: true, tag: 'cover', ...o });
const shell = [
  { min: [-70, 0, 10], max: [70, 40, 12], mat: 'brick' }, { min: [-70, 0, -12], max: [70, 40, -10], mat: 'brick' },
  { min: [-46, 0, -10], max: [-45, 5, 10], clip: true }, { min: [45, 0, -10], max: [46, 5, 10], clip: true },
];
const night = {
  cruiser1: car(-9, 4.2, E + 0.25, { data: { type: 'police' } }), cruiser2: car(11, 3.6, W - 0.3, { data: { type: 'police' } }),
  cruiser3: car(-20, -3.5, E, { data: { type: 'police' } }), cruiser4: car(22, -2, W + 0.4, { data: { type: 'police' } }),
  sedan1: car(-1.5, 0.2, E, { data: { type: 'sedan' } }), sedan2: car(-8.5, -0.6, E, { data: { type: 'sedan' } }),
};
export default {
  id: 'awk-street', look: 'matrix-night', ambience: 'city_night', floor: 0, floorMat: 'concrete', bounds: [-60, -2, -14, 60, 60, 14],
  colliders: shell,
  anchors: { start: [-1.5, 0, 1.8, S], smith: [0.6, 0, 5.6, S], brown: [-0.5, 0, 4.8, 0.3], jones: [1.8, 0, 4.9, -0.3], lt: [0.6, 0, 7.6, N],
    exit1: [-1.2, 0, 1.7, S], exit2: [-2.2, 0, -1.3, S], exit3: [-7.5, 0, 0.9, E],
    lobby: [0, 0, 9.3, S], cop1: [-3, 0, 8.6, 2.6], cop2: [4.2, 0, 8.8, -2.6], cop3: [6, 0, 6.4, -1.8], cop4: [-5.5, 0, 6.8, 1.6], cop5: [14, 0, 6.5, W] },
  props: night,
  emitters: [{ fx: 'police_lights', pos: [-9, 1.7, 4.2] }, { fx: 'police_lights', pos: [11, 1.7, 3.6] }],
  env: { interior: false, sky: 'night', wet: 0.6, fog: 0.012 },
  layout: { road: 6, facade: 10, len: 70, sign: [5, 6, 9.2], neon: [-3.4, 3.6, 9.9] },
  variants: {
    day: { look: 'matrix-day', ambience: 'city_day', emitters: [], env: { sky: 'overcast', wet: 0.1, fog: 0.006 },
      anchors: { start: [-12, 0, -1.5, E], bike: [-12, 0, -1.5, E], lobby: [0, 0, 9.3, N], curb: [1, 0, 6.6, N], cardoor: [1.2, 0, 5.9, N] },
      props: { cruiser1: car(10, 4.6, W, { data: { type: 'police' } }), cruiser2: null, cruiser3: null, cruiser4: null,
        sedan1: car(1, 4.6, W, { data: { type: 'sedan' } }), sedan2: car(-24, 3, E, { data: { type: 'taxi' } }),
        bus: { kind: 'bus', pos: [26, 0, -3.5], yaw: W, size: [2.5, 3.2, 11], mat: 'metal', solid: true },
        bike: { kind: 'bike', pos: [-12, 0, -1.5], yaw: E, size: [0.7, 1.1, 2.1], mat: 'metal' } } },
    lafayette: { look: 'matrix-rain', ambience: 'rain', emitters: [{ fx: 'rain' }], env: { sky: 'night', wet: 1, fog: 0.015 },
      props: { cruiser1: null, cruiser2: null, cruiser3: null, cruiser4: null, sedan1: car(0, 4.6, E, { data: { type: 'lincoln' } }), sedan2: null } },
  },
};
