// The shabby dinner theatre: auditorium, stage, backstage passage and the alley "dressing room".
// Variant `grad` redresses the stage for Shrek's nightmare graduation.
import { block, pillar, room, N, S, E, W } from '../../../core/kit.js';

export const STAGE_Y = 1.2;
export const TABLES = [[-6.5, 4.5], [-2.2, 5.2], [2.2, 5.2], [6.5, 4.5], [-8, 9.5], [-3.6, 10], [3.6, 10], [8, 9.5], [-6, 14.5], [0, 14], [6, 14.5]];
// The tower flat hinges on its front edge and falls toward the audience; its window lands around `crush`.
export const TOWER = { x: -3.6, z: -7, w: 2.8, h: 6.2, win: 4.4 };

const Y = STAGE_Y;
const cols = [
  ...room(-12, 0, 12, 19, 9, { skip: 'n' }),
  { min: [-12, 0, -0.4], max: [-8, 9, 0] }, { min: [8, 0, -0.4], max: [12, 9, 0] },
  { min: [-8, 7.5, -0.4], max: [8, 9, 0] },
  // stage house
  { min: [-13, 0, -10], max: [13, Y, 0], mat: 'wood' },
  ...room(-13, -10, 13, 0, 11, { skip: 's', gaps: [{ side: 'n', at: -11, w: 2.6, h: 4.5 }] }),
  { min: [8, 0, -0.4], max: [13, 11, 0] }, { min: [-13, 0, -0.4], max: [-8, 11, 0] },
  // steps up at stage right
  { ramp: [6.8, 0, 1.5, 2.2, Y, 3], yaw: Math.PI, mat: 'wood' },
  // backstage passage
  { min: [-12.6, 0, -20], max: [-9.4, Y, -10], mat: 'wood' },
  ...room(-12.6, -22, -9.4, -10.3, 5, { skip: 'ns' }),
  { min: [-12.6, 0, -23], max: [-9.4, Y, -20], mat: 'wood' },
  { ramp: [-11, 0, -24.5, 3.2, Y, 3], yaw: 0 },
  // alley
  { min: [-16.5, 0, -52], max: [-15.5, 12, -19] }, { min: [-7.5, 0, -52], max: [-6.5, 12, -19] },
  { min: [-16, 0, -20], max: [-12.6, 12, -19] }, { min: [-9.4, 0, -20], max: [-7, 12, -19] },
  { min: [-16, 0, -51], max: [-7, 6, -50], clip: true },
  block(-14.9, -31, 0.9, 0.9, 1.8, { mat: 'wood', cam: false }),
  block(-8.4, -38, 1.6, 1.4, 2.4, { mat: 'wood', cam: false }),
  ...TABLES.map(([x, z]) => pillar(x, z, 0.85, 0.8, { mat: 'wood', cam: false })),
  block(0, 18, 10, 1.1, 1.2, { mat: 'wood' }),
];

const marks = {
  start: [0, Y, -3.5, S], center: [0, Y, -3.5, S], ride: [1.5, Y, -5, W], front: [0, Y, -1.4, S],
  crush: [TOWER.x, Y, TOWER.z + TOWER.win, S],
  hero: [0.4, Y, -3, S], ogre: [4.2, Y, -3.6, -1.1], wingR: [10.5, Y, -4, W], wingL: [-10.5, Y, -4, E],
  princess: [TOWER.x, Y + TOWER.win - 1.3, TOWER.z - 0.5, S],
  bellows: [9.2, Y, -5.5, W], crank: [-9.5, Y, -7.5, E], pit: [-4, 0, 1.3, N],
  gingy: [-2.2, 0.8, 5.3, N], pinocchio: [-3.3, 0, 5.9, 2.6], pig1: [-1.2, 0, 6.2, N], pig2: [-2.3, 0, 6.6, N], pig3: [-3.6, 0, 4.9, 2.2], wolf: [-0.9, 0, 5.0, -2.4],
  oldlady: [3.2, 0, 5.9, -2.6], oldman: [1.3, 0, 6.1, 2.8], waiter: [10, 0, 16, N], cakeAt: [3.8, 0, 4.6, -1.8],
  hall: [0, 0, 10, N], steps: [6.8, 0, 3.6, N],
  passage: [-11, Y, -12, N], stardoor: [-11, Y, -19, N], alley: [-11, 0, -27, N], vanity: [-13.6, 0, -31, W], vow: [-11.5, 0, -36, N], alleyEnd: [-11.5, 0, -48, N],
  podium: [0, Y, -2.2, S], speaker: [0, Y, -3.1, S],
  secret: [11.5, Y, -8.5, 0],
};

export default {
  id: 'c-theatre', look: 'theatre', ambience: 'theatre', floor: 0, floorMat: 'wood', bounds: [-17, -5, -52, 14, 20, 20],
  colliders: cols, marks,
  props: {
    tower: { kind: 'c-none', pos: [TOWER.x, Y, TOWER.z], size: [TOWER.w, TOWER.h, 0.3] },
    backdrop: { kind: 'c-none', pos: [0, Y, -8.6], size: [14, 6, 0.2] },
    stardoor: { kind: 'c-none', pos: [-12.2, Y, -21.5], size: [2.4, 3, 0.15] },
    hobby: { kind: 'c-hobby', pos: [2.2, Y + 0.12, -1.6], rot: [0, 0.6, 1.45], size: [0.4, 1.4, 0.4], visible: false },
  },
  env: { interior: true, reverb: 0.55, sun: { dir: [0.3, 0.9, 0.5], intensity: 0.5 }, dress: [{ theme: 'backstage', density: 0.35, bounds: [-13, -23, 13, 0], y: 1.2, maxHeight: 1.6, skip: ['flat', 'costumes'], keepOut: [[-8, -9, 8, 0]] }, { theme: 'street', density: 0.4, bounds: [-15.5, -50, -7.5, -26], y: 0, maxHeight: 1.3, skip: ['planter', 'sandwich_board', 'plant', 'produce', 'handcart'], decals: ['puddle', 'stain', 'crack'] }] },
  assets: ['assets/crown/stagetower.glb', 'assets/crown/vanity.glb'],
  view: () => import('./theatre.view.js'),
  variants: { grad: { look: 'theatre', ambience: 'audience', env: { dream: 0.25, exposure: 1.3, dress: { theme: 'theatre', density: 0.3, clutter: false, wallDecals: false } }, props: { tower: null, stardoor: null, hobby: null } } },
};
