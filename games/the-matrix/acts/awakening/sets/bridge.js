import { block, pillar, N, S, E, W } from '../../../core/kit.js';

// Adams Street. The road runs along Z (x -6..6). The underpass spans z -16..16.
// Neo approaches from the south (z = 52) on the west pavement. The car comes from the north through the rain curtain at z = -16,
// so its kerb-side door (-X in the car's frame) faces him.
// Driving scenes use a looping stretch of avenue at x = 200: the car stays put and the street scrolls past.
// Seats are offsets in the car's frame: [left(+x), up, forward(+z)]. The car faces +Z at yaw 0.
export const SEATS = { driver: [0.5, 0.07, 0.4], passenger: [-0.5, 0.07, 0.4], rearL: [0.52, 0.07, -1.0], rearR: [-0.52, 0.07, -1.0] };
export default {
  id: 'awk-bridge', look: 'matrix-rain', ambience: 'rain', floor: 0, floorMat: 'concrete', bounds: [-30, -2, -260, 230, 40, 120],
  colliders: [
    { min: [7, 0, -16], max: [12, 8, 16], mat: 'stone' }, { min: [-12, 0, -16], max: [-7, 8, 16], mat: 'stone' }, { min: [-12, 6.5, -16], max: [12, 9, 16], mat: 'stone', tag: 'ceiling' },
    { min: [10, 0, 16], max: [12, 20, 80], mat: 'brick' }, { min: [-12, 0, 16], max: [-10, 20, 80], mat: 'brick' },
    { min: [7, 0, 16], max: [10, 20, 17], mat: 'stone' }, { min: [-10, 0, 16], max: [-7, 20, 17], mat: 'stone' },
    { min: [-10, 0, 60], max: [10, 5, 61], clip: true }, { min: [-7, 0, -15], max: [7, 5, -14], clip: true },
    block(-9.2, 34, 1.2, 1.3, 2, { mat: 'metal', tag: 'cover' }),
    pillar(-6.4, 26, 0.12, 6, { mat: 'metal', cam: false }), pillar(-6.4, 46, 0.12, 6, { mat: 'metal', cam: false }),
    // Keeps the rain out of the cabin on the driving stretch.
    { min: [198.9, 1.6, -1.8], max: [201.1, 1.7, 1.2], mat: 'metal', cam: false, walk: false, tag: 'ceiling' },
  ],
  anchors: { start: [-7.5, 0, 52, N], mouth: [-5.5, 0, 17, N], wait: [-5.8, 0, 2, E], pickup: [-3.6, 0, 2.6, S], board: [-4.9, 0, 1.8, E],
    watcher: [7.5, 0, 40, W], alley: [-9, 0, 30, W], stop: [3.5, 0, -90, N], road: [200, 0, 0, S] },
  props: {
    car: { kind: 'car', pos: [-3.6, 0, -70], yaw: S, size: [2.2, 1.6, 5.8], mat: 'metal', data: { type: 'lincoln' } },
    extractor: { kind: 'extractor', pos: [0, -5, 0], size: [0.2, 0.2, 0.32], visible: false, mat: 'metal' },
    bug: { kind: 'bug', pos: [0, -5, 0], size: [0.05, 0.05, 0.2], visible: false, mat: 'metal' },
  },
  emitters: [{ fx: 'rain', intensity: 1.2 }],
  env: { interior: false, finish: { imperfect: 1, weather: 1.2, wear: 1.1, damp: 1, dust: 0.3 }, hdri: 'rain', grounding: 1.2, sky: 'rain', wet: 1, rain: 1, fog: 0.014, vol: { density: 0.012, lights: 0.8 }, fill: { key: 0.25, rim: 0.6 }, charLimit: 0.7, giBox: [-12, -1, -30, 12, 14, 60] },
  layout: { seats: SEATS, arch: { w: 14, h: 6.5, spring: 2.5, z0: -16, z1: 16 }, lamps: [26, 46], road: [200, 0, 0], loop: 120, loopLamps: [-45, -15, 15, 45] },
};
