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
  // Low key with little bounce, so the lamps pool in the dark. Extra rim keeps black coats readable in a fight.
  env: { interior: true, finish: { imperfect: 1.2, weather: 1.4, wear: 1.3 }, dress, reverb: 'hall', giBox: [-9, -2, -44, 10, 11, 52], key: 0.05, gi: 0.5,
    grade: { sat: 1.08, contrast: 1.2, strength: 0.75, balance: [0.92, 1.0, 1.2], teal: 0.8 }, fill: { key: 0.65, rim: 1.0 } },
  assets: ['assets/finale/subway.glb'],
  view: () => import('./fin-subway.view.js'),
};
