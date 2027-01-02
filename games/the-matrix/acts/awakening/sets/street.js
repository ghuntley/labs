import { block, N, S, E, W } from '../../../core/kit.js';

// A downtown street. Road runs along X (z -6..6). The hero facade is on the south side at z = 10.
// Default: Heart O' the City Hotel at night. 'day': the Metacortex entrance. 'lafayette': the Lafayette at night.
const car = (x, z, yaw = E, o = {}) => ({ kind: 'car', pos: [x, 0, z], yaw, size: [1.9, 1.45, 5], mat: 'metal', solid: true, tag: 'cover', ...o });
const shell = [
  { min: [-70, 0, 10], max: [70, 40, 12], mat: 'brick' }, { min: [-70, 0, -12], max: [70, 40, -10], mat: 'brick' },
  { min: [-46, 0, -10], max: [-45, 5, 10], clip: true }, { min: [45, 0, -10], max: [46, 5, 10], clip: true },
];
const night = {
  cruiser1: car(-6.5, 4.4, E + 0.2, { data: { type: 'police' } }), cruiser2: car(11, 3.6, W - 0.3, { data: { type: 'police' } }),
  cruiser3: car(-20, -3.5, E, { data: { type: 'police' } }), cruiser4: car(22, -2, W + 0.4, { data: { type: 'police' } }),
  sedan1: car(1.5, 0.2, E, { data: { type: 'sedan' } }), sedan2: car(-6.5, -0.6, E, { data: { type: 'sedan' } }),
};
export default {
  id: 'awk-street', look: 'matrix-night', ambience: 'city_night', floor: 0, floorMat: 'concrete', bounds: [-60, -2, -14, 60, 60, 14],
  colliders: shell,
  anchors: { start: [1.8, 0, 1.8, S], smith: [1.9, 0, 8.1, -2.36], brown: [3.6, 0, 8.3, -2.06], jones: [4.9, 0, 9.5, -2.14], lt: [0.4, 0, 6.6, 0.785],
    exit1: [1.8, 0, 1.7, S], exit2: [4.6, 0, 0.6, S], exit3: [-5.5, 0, 0.9, E],
    lobby: [0, 0, 9.3, S], radio: [-4.5, 0, 6.4, N], cop1: [-3.0, 0, 6.6, 1.4], cop2: [5.6, 0, 9.2, -2.2], cop3: [-2.2, 0, 3.0, 0.6], cop4: [-1.6, 0, 5.9, 1.2], cop5: [14, 0, 6.5, W] },
  props: night,
  // The moon is faint between these blocks; the lamp over the entrance casts the shadows that matter.
  env: { interior: false, finish: { imperfect: 1, weather: 1.2, wear: 1.1, damp: 0.8, dust: 0.5 }, hdri: 'night', grounding: 1.3, sky: 'night', wet: 0.6, fog: 0.008, sun: { shadow: false }, vol: { density: 0.005, lights: 0.6, sun: 0 }, windows: 0.15 },
  layout: { road: 6, facade: 10, len: 70, sign: [5, 9, 8.6], neon: [-3.4, 3.3, 9.8] },
  variants: {
    day: { look: 'matrix-day', ambience: 'city_day', env: { finish: { imperfect: 0.9, weather: 0.8, wear: 0.8, damp: 0.3, dust: 0.5 }, hdri: 'overcast', contact: 1.1, sky: 'overcast', wet: 0.1, fog: 0.004, sun: { shadow: true }, vol: { density: 0.003, sun: 0.3, lights: 0.3, ambient: 0.05 }, windows: 0.05 },
      anchors: { start: [-12, 0, -1.5, E], bike: [-12, 0, -1.5, E], lobby: [0, 0, 9.3, N], curb: [1, 0, 6.6, N], cardoor: [1.2, 0, 5.9, N] },
      props: { cruiser1: car(10, 4.6, W, { data: { type: 'police' } }), cruiser2: null, cruiser3: null, cruiser4: null,
        sedan1: car(1, 4.6, W, { data: { type: 'sedan' } }), sedan2: car(-24, 3, E, { data: { type: 'taxi' } }),
        bus: { kind: 'bus', pos: [26, 0, -3.5], yaw: W, size: [2.5, 3.2, 11], mat: 'metal', solid: true },
        bike: { kind: 'bike', pos: [-12, 0, -1.5], yaw: E, size: [0.7, 1.1, 2.1], mat: 'metal' } } },
    lafayette: { look: 'matrix-rain', ambience: 'rain', emitters: [{ fx: 'rain' }], env: { finish: { imperfect: 1, weather: 1.2, wear: 1.1, damp: 1, dust: 0.3 }, hdri: 'storm', sky: 'rain', wet: 1, fog: { density: 0.007, color: '#14262a' }, vol: { density: 0.006, lights: 0.5, sun: 0 }, autoExposure: [-0.5, 1.2] },
      props: { cruiser1: null, cruiser2: null, cruiser3: null, cruiser4: null, sedan1: car(0, 4.6, E, { data: { type: 'lincoln' } }), sedan2: null } },
  },
};
