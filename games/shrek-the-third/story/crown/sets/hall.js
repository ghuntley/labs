// The great hall of Far Far Away. Dais at the north end (z < -12), entrance south.
// Variants: (knighting ceremony), ball (evening, curtain across the dais, backstage behind it).
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';

export const DAIS = 1.5;
export const COLS = [-10, -3, 4, 11, 18];
const shell = [
  ...room(-14, -26, 14, 24, 16),
  { min: [-14, 0, -26], max: [14, DAIS, -14], mat: 'stone' },
  { ramp: [0, 0, -11.5, 10, DAIS, 5], yaw: Math.PI, mat: 'carpet' },
  ...COLS.flatMap(z => [-1, 1].map(s => pillar(s * 9.5, z, 0.8, 14))),
];
const D = DAIS;
export const BUFFETS = [[-6.5, -6, E], [6.5, 2, W], [-6.5, 9, E], [6.5, 14, W]];

export default {
  id: 'c-hall', look: 'palace', ambience: 'palace', floor: 0, floorMat: 'stone', bounds: [-15, -2, -27, 15, 20, 25],
  colliders: [...shell, block(-1.2, -22.5, 1.4, 2.5, 1.1, { y: D }), block(1.2, -22.5, 1.4, 2.5, 1.1, { y: D })],
  marks: {
    start: [0, 0, 19, N], center: [0, 0, 2, N], foot: [0, 0, -8, N], dais: [0, D, -16.5, N],
    knight: [0, D, -17.2, N], squire: [0, D, -19, S], fiona: [2.6, D, -19.5, -0.6], donkey: [-3, D, -19.6, 0.7], puss: [-1.8, D, -18.2, 1.2],
    throne: [0, D, -21, S], secret: [12.5, 0, 21, 0],
  },
  env: { interior: true, reverb: 0.55, sun: { dir: [0.4, 0.7, -0.6], intensity: 1.6 }, exposure: 1.0, contrast: 1.1, dress: { theme: 'palace', density: 0.3, skip: ['gifts', 'cushions'], keepOut: [[0, 5, 8], [0, -16, 6]] } },
  assets: ['assets/crown/throne.glb'],
  cams: [[0, 3, 16, 0, 5, -20], [6, 5, -20, -2, 2, 10], [3, 3.5, -12, 0, 3, -19]],
  variants: {
    ball: {
      look: 'palace-night', ambience: 'ballroom', replaceColliders: true,
      env: { sun: { dir: [0.4, 0.7, -0.6], intensity: 0.5, color: '#ffb070' }, ambient: 0.7, exposure: 1.15 },
      colliders: [...shell,
        { min: [-14, D, -19.2], max: [-4, 12, -18.8] }, { min: [4, D, -19.2], max: [14, 12, -18.8] },
        { min: [-4, D, -19.2], max: [4, 8, -18.8], id: 'curtain', cam: false },
      ],
      marks: { start: [-1.2, D, -22.5, S], back: [0, D, -22.5, S], backF: [1.3, D, -22.5, S], fiddles: [9, D, -23, W], stage: [0, D, -16.5, S], stageF: [1.8, D, -16.5, S],
        herald: [-6.5, D, -15.5, 0.3], floor: [0, 0, -6, N], guard: [5, 0, -3, W], lady: [-3.5, 0, -2, E], vaseAt: [4.5, 0, -7.5, 0], waiterAt: [-4, 0, 4, E], banner: [8.6, 6, -3, W] },
      props: { curtain: { kind: 'c-none', pos: [0, D, -19], size: [8, 7, 0.3] }, crest: { kind: 'c-shieldcrest', pos: [0, 10.2, -18.5], size: [2.6, 3, 0.3] },
        ...Object.fromEntries(BUFFETS.map(([x, z, r], i) => ['buffet' + i, { kind: 'c-buffet', pos: [x, 0, z], yaw: r, size: [3, 0.9, 1.1], solid: true, cam: false, data: { seed: i + 2 } }])) },
      cams: [[0, 4, 14, 0, 5, -18], [-6, 3.5, -25, 2, 3, -20], [5, 5, -16, -2, 1, 8]],
    },
  },
};
