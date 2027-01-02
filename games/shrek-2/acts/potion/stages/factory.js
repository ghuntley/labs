// Inside the potion works. Hall x -26..26, z -44..44, roof at 26. North is -Z.
//   catwalk   y=8 along the west wall from the staff door (south) to the north-west, then east to the study door.
//   aisle     clear central aisle x -4..4 from the south end to the Potion Room door in the north wall.
//   nook      crate-stacked corner in the south-east where the disguise is borrowed.
//   course    conveyor run on the east side: up a ramp, north along a raised belt, up again to the cauldron deck.
//   deck      y=6 platform in the north-east carrying the great cauldron.
//   line      pulley cable from the deck hoist to a high window in the south wall.
import { B, block, post, walls, N, S, E, W } from './util.js';

export const HALL = { x: 26, z: 44, h: 26 };
export const WALK_Y = 8, DECK_Y = 6, BELT_Y = 3;
export const DECK = [8, -42, 25, -22]; // x0 z0 x1 z1
export const CAULDRON = [15, DECK_Y, -32, 3.2]; // x y z r
// Raised conveyor: x 14..18, z 14..-12 at BELT_Y. Ramps at both ends.
export const BELT = { x0: 14, x1: 18, z0: -12, z1: 14 };
export const LINE = [[11, 17, -27], [-10, 11, 43.5]];
// Floor vats [x, z, r, color]
export const VATS = [[-12, 22, 3, '#7dff6a'], [-12.5, 6, 2.8, '#ff6ad0'], [-12, -10, 3, '#b07aff'], [-13, -26, 2.6, '#5ad8ff']];
// Copper stills [x, z, r, h]
export const STILLS = [[-18.5, 32, 2.4, 10], [-18.5, 14, 2.2, 11], [-18.5, -2, 2.4, 12], [-18.5, -18, 2.2, 11], [-18, -34, 2.4, 7.5], [22.5, 4, 2.2, 12], [22.5, -12, 2, 11]];
// Floor conveyor along the west of the aisle.
export const CONVEYOR = [-6.5, -24, -5.3, 26];
// Crates in the nook [x, z, sx, sy, sz]
export const CRATES = [[12, 31, 2, 2, 2], [12, 33.2, 2, 3.4, 2], [12, 35.4, 2, 2, 2], [20.5, 29, 3, 2.4, 2], [23, 32, 2.4, 3, 2.4], [23, 41, 3, 2.5, 3], [8, 41.5, 2, 1.6, 2]];
// Gilded cages on the floor [x, z]
export const CAGES = [[9, 22], [9, -4]];
// Small mixing tubs [x, z, r, color] and bottling benches [x, z, yawDeg] east of the aisle.
export const TUBS = [[9.5, 5, 1.5, '#c890ff'], [9.5, -16, 1.5, '#ffb0d8']];
export const BENCHES = [[9.5, 11, 90], [-10, 37, 0], [20.5, 36.5, -90]];

const rail = (x0, z0, x1, z1, y) => B(x0, y, z0, x1, y + 1.1, z1, { cam: false, shot: false, tag: 'rail', surface: 'metal' });
const slab = (x0, z0, x1, z1, y, tag, surface = 'wood') => B(x0, y - 0.4, z0, x1, y, z1, { tag, surface });

const solids = [
  ...walls(-HALL.x, -HALL.z, HALL.x, HALL.z, HALL.h),
  // Catwalk.
  slab(-26, -44, -22, 38, WALK_Y, 'catwalk'), slab(-22, -44, -8, -40, WALK_Y, 'catwalk'),
  rail(-22.2, -40, -22, 38, WALK_Y), rail(-22, -40.2, -8, -40, WALK_Y), rail(-8.2, -44, -8, -40, WALK_Y), rail(-26, 38, -22, 38.2, WALK_Y),
  // Course: ramp up (north), belt, ramp up to deck.
  { ramp: [16, 0, 19, 4, BELT_Y, 10], yaw: N, surface: 'wood', tag: 'ramp' },
  B(BELT.x0, 0, BELT.z0, BELT.x1, BELT_Y, BELT.z1, { surface: 'wood', tag: 'belt' }),
  { ramp: [16, BELT_Y, -17, 4, DECK_Y - BELT_Y, 10], yaw: N, surface: 'wood', tag: 'ramp' },
  B(14, 0, -22, 18, BELT_Y, -12, { surface: 'wood', tag: 'belt' }),
  rail(13.8, -22, 14, 22, 0), rail(18, -22, 18.2, 22, 0),
  // Deck.
  B(DECK[0], 0, DECK[1], DECK[2], DECK_Y, DECK[3], { surface: 'wood', tag: 'deck' }),
  rail(8, -22.2, 14, -22, DECK_Y), rail(18, -22.2, 25, -22, DECK_Y), rail(8, -42, 8.2, -22, DECK_Y), rail(8, -42, 25, -41.8, DECK_Y), rail(24.8, -42, 25, -22, DECK_Y),
  post(CAULDRON[0], CAULDRON[2], CAULDRON[3], 4.5, { y: DECK_Y, surface: 'metal', tag: 'cauldron', id: 'cauldron' }),
  // Floor machinery.
  ...VATS.map(([x, z, r]) => post(x, z, r, 1.3, { surface: 'metal', tag: 'vat', cam: false })),
  ...STILLS.map(([x, z, r, h]) => post(x, z, r, h, { surface: 'metal', tag: 'still' })),
  // Riser pipes beside the catwalk, for the camera only.
  ...STILLS.filter(([x, z]) => x < 0 && z > -30).map(([, z, , h]) => post(-21.2, z - 1, 0.35, h - 4.7, { y: 6.5, walk: false, cam: false, tag: 'pipe' })),
  B(CONVEYOR[0], 0, CONVEYOR[1], CONVEYOR[2], 1.1, CONVEYOR[3], { surface: 'wood', tag: 'conveyor', cam: false }),
  ...CRATES.map(([x, z, sx, sy, sz]) => block(x, z, sx, sy, sz, { surface: 'wood', tag: 'crate' })),
  ...TUBS.map(([x, z, r]) => post(x, z, r, 1.3, { surface: 'wood', tag: 'vat', cam: false })),
  ...BENCHES.map(([x, z, ry]) => block(x, z, ry ? 1.2 : 3.2, 1, ry ? 3.2 : 1.2, { surface: 'wood', tag: 'bench', cam: false })),
  ...CAGES.map(([x, z]) => block(x, z, 2.4, 3.2, 2.4, { surface: 'metal', tag: 'cage', cam: false })),
];
// Course rails must reach above the upper ramp.
for (const s of solids) if (s.tag === 'rail' && s.min[1] === 0) { s.max[1] = DECK_Y + 1.2; s.hidden = true; }

export default {
  id: 'pot-factory', lighting: 'factory', ambience: 'factory', floor: 0, surface: 'stone', bounds: [-27, -3, -45, 27, 28, 45],
  solids,
  marks: {
    start: [-24, WALK_Y, 36, N], walk1: [-23.2, WALK_Y, 18, E], walk2: [-23.2, WALK_Y, -6, E], walk3: [-23.5, WALK_Y, -38, N], study: [-11, WALK_Y, -42.8, N],
    nook: [17, 0, 36, W], nook_out: [9, 0, 38.5, W], victim: [9.5, 0, 33, S],
    aisle_s: [0, 0, 34, N], aisle1: [0, 0, 14, N], aisle2: [0, 0, -8, N], aisle3: [0, 0, -28, N], vault: [0, 0, -41.5, N],
    course: [16, 0, 26, N], belt1: [16, BELT_Y, 12, N], belt2: [16, BELT_Y, -10, N], deck_in: [16, DECK_Y, -24.5, N],
    deck: [20.5, DECK_Y, -27, W], lever: [19.6, DECK_Y, -32, W], hoist: [10.5, DECK_Y, -26, -0.3],
    floor: [0, 0, -14, S], floor_a: [-1.5, 0, -12, E], floor_b: [1.5, 0, -12, W], spill: [4, 0, -26, W],
    cage: [9, 0, 24.4, N],
  },
  props: {
    staff_door: { kind: 'door', pos: [-25.9, WALK_Y, 36], yaw: E, size: [2, 3, 0.1] },
    study_door: { kind: 'door', pos: [-11, WALK_Y, -43.9], yaw: S, size: [2.2, 3.2, 0.1] },
    vault_door: { kind: 'door', pos: [0, 0, -43.9], yaw: S, size: [3.2, 4, 0.15] },
    cauldron: { kind: 'cauldron', pos: [CAULDRON[0], DECK_Y, CAULDRON[2]], yaw: W, size: [6.4, 6.4, 6.4], state: 0 },
  },
  emitters: [
    ...VATS.map(([x, z, r, color]) => ({ fx: 'cauldron', pos: [x, 1.2, z], size: r, color })),
    { fx: 'steam', pos: [-18.5, 11, 14], size: 2 }, { fx: 'steam', pos: [22.5, 12, 4], size: 2 }, { fx: 'dust_motes', pos: [0, 6, 0], size: 30 },
  ],
  env: { interior: true, reverb: 'factory', sun: { dir: [0.5, 0.8, 0.3], color: '#ffe2b8', intensity: 2.2, shadow: 0.75 }, ambient: { color: '#a8b8b0', intensity: 0.37, ground: '#5a5040' }, fog: { color: '#3c4c48', density: 0.008 }, shadowRange: 45, grade: { target: 64 } },
  variants: {
    alarm: { lighting: 'alarm', ambience: 'factory_alarm', env: { sun: { dir: [0.5, 0.8, 0.3], color: '#ffc0a0', intensity: 2.2, shadow: 0.7 }, ambient: { color: '#c0a8a8', intensity: 0.42, ground: '#5a4038' }, grade: {}, fog: { color: '#44343a', density: 0.008 }, rim: { color: '#ff7050', intensity: 0.9 }, fill: { color: '#ffd8c8', intensity: 0.4 } } },
    wrecked: { lighting: 'factory', ambience: 'factory', emitters: [{ fx: 'smoke', pos: [6.5, 0.5, -30], size: 3 }, { fx: 'sparkles', pos: [2, 1, -16], size: 10, color: '#d070ff' }], props: { cauldron: { kind: 'cauldron', pos: [CAULDRON[0], DECK_Y, CAULDRON[2]], yaw: W, size: [6.4, 6.4, 6.4], state: 1 } } },
  },
  assets: ['assets/potion/factory.glb'],
  view: () => import('../view/factory.js'),
};
