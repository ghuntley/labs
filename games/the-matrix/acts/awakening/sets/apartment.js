import { room, block, N, S, E, W } from '../../../core/kit.js';

// Neo's studio, room 101. x -3.4..3.4, z -2.8..2.8. Horseshoe desk in the north-west. Door on the south wall at x = 1.8.
// Hallway z 3..5.2.
export default {
  id: 'awk-apartment', look: 'matrix-noir', ambience: 'apartment', floor: 0, floorMat: 'wood', bounds: [-8, -2, -5, 8, 5, 7],
  colliders: [
    ...room(-3.4, -2.8, 3.4, 2.8, 2.9, { gaps: [{ side: 's', at: 1.8, w: 1.1, h: 2.15 }] }),
    ...room(-5, 3, 6, 5.2, 2.9, { skip: 'n' }), { min: [-5, 0, 2.8], max: [-3.4, 2.9, 3] }, { min: [3.4, 0, 2.8], max: [6, 2.9, 3] },
    block(-1.3, -2.4, 2.9, 0.75, 0.8, { mat: 'wood', cam: false }), block(-2.75, -1.775, 1.3, 0.75, 2.05, { mat: 'wood', cam: false }), block(-0.175, -1.375, 0.65, 0.75, 1.25, { mat: 'wood', cam: false }), block(-3.18, -0.28, 0.4, 1.95, 0.86, { mat: 'metal', cam: false }),
    block(-2.55, 1.6, 1.5, 0.5, 2.1, { mat: 'fabric', cam: false }),
    block(-1.2, 2.5, 1.0, 0.9, 0.5, { mat: 'wood', cam: false }),
    block(2.2, -2.55, 1.8, 2.0, 0.45, { mat: 'wood' }),
    block(3.05, -0.6, 0.6, 0.8, 1.4, { mat: 'wood', cam: false }), block(0.92, -2.5, 0.5, 1.7, 0.45, { mat: 'metal', cam: false }), block(3.05, 1.3, 0.5, 0.8, 1.0, { mat: 'paper', cam: false }), block(-0.3, 2.5, 0.45, 0.9, 0.45, { mat: 'paper', cam: false }),
  ],
  anchors: { start: [-1.3, 0, -0.6, S], desk: [-1.3, 0, -1.65, N], desk_out: [-1.3, 0, -0.5, N],
    bed: [-2.55, 0, 1.6, N], bedside: [-1.35, 0, 1.5, W], bedsit: [-2.1, 0, 1.5, E], phone: [-1.2, 0, 1.85, S],
    shelf: [2.2, 0, -1.85, N], bench: [2.3, 0, -0.6, E], door_in: [1.8, 0, 2.2, S], door_out: [1.8, 0, 3.6, N],
    dujour: [2.55, 0, 3.75, -2.8], friend1: [0.7, 0, 4.4, 2.7], friend2: [3.6, 0, 4.5, -2.6], mid: [0.6, 0, 0.4, S] },
  props: {
    door: { kind: 'door', pos: [1.8, 0, 2.9], yaw: N, size: [1.1, 2.15, 0.06] },
    chair: { kind: 'chair', pos: [-1.3, 0, -1.65], yaw: N, size: [0.55, 1, 0.55] },
    book: { kind: 'book', pos: [1.9, 1.05, -2.52], size: [0.2, 0.06, 0.26] },
    phone: { kind: 'phone', pos: [-0.88, 0.9, 2.58], yaw: N, size: [0.22, 0.12, 0.22] },
    clock: { kind: 'clock', pos: [-1.3, 0.9, 2.42], yaw: -2.0, size: [0.24, 0.08, 0.14] },
  },
  emitters: [{ fx: 'dust_motes', pos: [0, 1.5, 0], size: [5, 2, 4] }],
  env: { interior: true, reverb: 'room', finish: { imperfect: 1, weather: 1, wear: 1.1, damp: 0.2, dust: 0.8 }, hdri: { id: 'home', mix: 0.3 }, contact: 1.1, grounding: 1.1, ambient: { sky: '#6c7c68', ground: '#24241c', intensity: 0.14, fill: 0.35 }, bounce: 0.7, fog: { density: 0.006, color: '#0a100c' }, vol: { density: 0.01, lights: 0.4, ambient: 0.03 }, fill: { key: 0.25, rim: 0.8, rimColor: '#90c8a0' }, spotShadows: 2,
    grade: { strength: 0.6, teal: 0.5, warm: 0.1, sat: 0.85, contrast: 1.18 }, autoExposure: false, exposure: 1.0, key: 0.05, vignette: 0.5 },
  // Main monitor screen centre, facing +Z.
  layout: { screen: [-1.3, 1.011, -2.382], screenSize: [0.368, 0.289], window: [-3.5, 1.7, 0.9] },
  variants: { morning: { look: 'matrix-interior', ambience: 'apartment', env: { morning: true, hdri: { id: 'kitchen', mix: 0.3 }, ambient: { sky: '#a4b8ac', ground: '#3c4438', intensity: 0.3 }, key: 0.075, autoExposure: [-1.5, 1.2], grade: { contrast: 1.15 }, exposure: 0, bounce: 1, fill: { key: 0.4, rim: 0.6 }, vol: { density: 0.012, lights: 0.6 }, fog: { density: 0.008, color: '#101814' }, vignette: 0.38 } } },
};
