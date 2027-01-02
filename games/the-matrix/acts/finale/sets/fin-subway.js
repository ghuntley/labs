import gen from './gen/subway.js';
import { layout } from './gen.js';
import { subway as dress } from './dressing.js';

// Wells Street station. Platform x -5..4, z -42..36 at y = 0; colonnade at x = 2.4; track bed at y = -1.25
// centred on x = 5.75. Exit stairs climb toward +Z from z = 36. The `train` prop's origin is its nose.
const { anchors, colliders, prop } = layout(gen);
export default {
  id: 'fin-subway', look: 'subway', ambience: 'subway', floor: -1.25, floorMat: 'dirt', bounds: [-14, -4, -190, 12, 12, 150], killY: -10,
  colliders, anchors,
  track: { x: 5.75, y: -1.25, edge: 4, wall: -5, z0: -42, z1: 36, len: 62, door: 3.2 },
  props: {
    train: { kind: 'train', pos: [5.75, -1.0, -150], size: [2.9, 3.8, 62], visible: false },
    boothglass: prop('booth', { kind: 'glass', size: [1.2, 2.3, 1.2], mat: 'glass' }),
    handset: prop('handset', { kind: 'handset', size: [0.07, 0.26, 0.08], mat: 'metal' }),
    kioskglass: { kind: 'glass', pos: [-5.2, 1.12, 10], yaw: Math.PI / 2, size: [4, 1.4, 0.05], mat: 'glass' },
  },
  emitters: [{ fx: 'dust_motes', pos: [-0.5, 2.2, 0], size: [8, 4, 60] }],
  // Low key with little bounce, so the lamps pool in the dark. Exposure moves little, which keeps the dark bays dark.
  env: { interior: true, finish: { imperfect: 1.1, weather: 1.2, wear: 1.1 }, dress, reverb: 'hall', giBox: [-9, -2, -44, 10, 11, 52], key: 0.045, ev: [0.2, 1.1], adapt: 0.6, gi: 0.6,
    ambient: { sky: '#90a8a0', ground: '#3a3a30', intensity: 0.2 }, fog: { color: '#101a18', density: 0.006, falloff: 0 }, vol: { density: 0.015, ambient: 0.04, lights: 0.8 },
    grade: { sat: 1.25, contrast: 1.15, strength: 0.75, balance: [0.9, 1.0, 1.12], teal: 0.8 }, fill: { key: 0.6, rim: 0.9 },
    shotLight: { preset: 'hard', fill: 0.12, rim: 1.0 } },
  assets: ['assets/finale/subway.glb'],
  view: () => import('./fin-subway.view.js'),
};
