// SHARED SET (owner: crown; also used by quest). Rodeo Drive in Far Far Away.
// The street runs along Z from the town entrance (z = -62) up toward the castle gate (z = 70).
// Facing uptown (+Z), the left-hand shops are at +X and the right-hand shops at -X.
// Facades stand at x = ±10; pavements run from |x| = 6.5 to 10. The roadway |x| < 5.5 is kept clear
// for brawls, chases and low flights. The square around `plaza` widens to |x| = 15.
// Everything is flat at y = 0 (kerbs are cosmetic).
import { fence, block, pillar, N, S, E, W } from '../../../core/kit.js';

// Building lots: [side (+1 left, -1 right), z0, z1, facade |x|, height, style, sign]
export const LOTS = [
  [1, -50, -43, 10, 9, 'arch', ''],
  [1, -43, -34, 10, 11, 'stone', ''],
  [1, -34, -25, 10, 10, 'arch', 'Friar Tuck & Co'],
  [1, -25, -15, 10, 12, 'gothic', 'Versarchery'],
  [1, -15, -5, 10, 10, 'arch', 'Abercrombie & Witch'],
  [1, -5, 4, 10, 13, 'gothic', 'Pottery Barnaby'],
  [1, 4, 13, 10, 10, 'arch', 'Ye Olde Bootery'],
  [1, 13, 27, 15, 14, 'palace', 'Old Knighty'],
  [1, 27, 36, 10, 11, 'gothic', 'Lutes & Ladders'],
  [1, 36, 46, 10, 10, 'arch', 'Saxon Fifth Avenue'],
  [1, 46, 56, 10, 12, 'stone', ''],
  [-1, -50, -43, 10, 10, 'stone', ''],
  [-1, -37, -25, 10, 11, 'gothic', 'Bard and Noble'],
  [-1, -25, -15, 10, 10, 'arch', 'Burger Prince'],
  [-1, -15, -5, 10, 12, 'palace', 'Tiffany & Squire'],
  [-1, -5, 4, 10, 10, 'arch', 'Banana Kingdom'],
  [-1, 4, 13, 10, 12, 'gothic', 'Ye Olde Hard Rock'],
  [-1, 13, 27, 15, 14, 'palace', 'Ye Grande Armoury'],
  [-1, 27, 35, 10, 10, 'arch', 'Farbucks'],
  [-1, 35, 46, 10, 11, 'gothic', 'Hansel & Gretel Bakery'],
  [-1, 46, 56, 10, 12, 'stone', ''],
];
// Palms and red-leafed trees along the kerbs: [x, z, kind]
export const STREET_TREES = [];
for (const s of [1, -1]) [-46, -34.5, -25, -15, -5, 4, 35.5, 46, 54].forEach((z, i) => { if (!(s > 0 && i === 1) && !(s < 0 && i === 6)) STREET_TREES.push([s * 7.1, z, i % 2 ? 'maple' : 'palm']); });
STREET_TREES.push([12.5, 16, 'maple'], [12.5, 24, 'maple'], [-12.5, 16, 'maple'], [-12.5, 24, 'maple']);

const H = 14;
const cols = [
  ...LOTS.map(([s, z0, z1, f, h]) => ({ min: [s > 0 ? f : -f - 8, 0, z0], max: [s > 0 ? f + 8 : -f, h, z1], mat: 'stone' })),
  // close the corners of the square
  { min: [10, 0, 12.5], max: [15, H, 13] }, { min: [10, 0, 27], max: [15, H, 27.5] }, { min: [-15, 0, 12.5], max: [-10, H, 13] }, { min: [-15, 0, 27], max: [-10, H, 27.5] },
  // alley end
  { min: [-22, 0, -43], max: [-21, 10, -37], mat: 'stone' },
  // town wall and gate towers at the entrance
  { min: [6.5, 0, -51.5], max: [30, 8, -50] }, { min: [-30, 0, -51.5], max: [-6.5, 8, -50] },
  pillar(9, -51.5, 2.4, 14), pillar(-9, -51.5, 2.4, 14),
  // castle forecourt walls
  { min: [10, 0, 56], max: [11, 10, 72] }, { min: [-11, 0, 56], max: [-10, 10, 72] }, { min: [-12, 0, 71], max: [12, 16, 73] },
  // welcome sign
  pillar(7.4, -60, 0.25, 3, { mat: 'wood', cam: false }),
  // puppet booth, mailbox, cafe tables
  block(8.9, -40, 1.4, 3, 1.8, { mat: 'wood', cam: false }),
  block(7.3, -20, 0.6, 1.3, 0.6, { mat: 'metal', cam: false }),
  pillar(-8.4, 28.6, 0.55, 0.8, { mat: 'wood', cam: false }), pillar(-8.4, 32.6, 0.55, 0.8, { mat: 'wood', cam: false }),
  ...STREET_TREES.map(([x, z]) => pillar(x, z, 0.3, 6, { mat: 'wood', cam: false })),
  ...fence(-28, -70, 28, 74),
];

const marks = {
  start: [0, 0, -55, S], entrance: [0, 0, -62, S], sign: [6, 0, -60, N], center: [0, 0, 0, S], plaza: [0, 0, 20, S], uptown: [0, 0, 50, S], castle: [0, 0, 65, S],
  shopL1: [7, 0, -30, W], shopL2: [7, 0, -10, W], shopL3: [7, 0, 10, W], shopR1: [-7, 0, -30, E], shopR2: [-7, 0, -10, E], shopR3: [-7, 0, 10, E],
  cafe: [-6, 0, 30, E], mailbox: [6, 0, -20, W], puppets: [6.5, 0, -40, W], poster: [8, 0, -36, W], alley: [-8, 0, -40, E], bakery: [-7, 0, 40, E],
  a: [3, 0, 8, N], b: [-3, 0, 8, N], c: [3, 0, -8, S], d: [-3, 0, -8, S],
  // additions
  gate: [0, 0, -50, S], alleyDeep: [-17, 0, -40, E], alleyMouth: [-10.5, 0, -40, E], puppetStage: [8.7, 1.15, -40, W],
  plazaL: [10, 0, 20, W], plazaR: [-10, 0, 20, E], cafeSeat: [-8.4, 0, 29.6, N], cafeSeat2: [-8.4, 0, 31.6, S],
  bakeryWindow: [-9.2, 0, 40, E], downtown: [0, 0, -30, S],
};

// Wreckage for the occupied street, kept to the kerbs.
const wreck = [[-5.6, -27, 1.6], [5.6, 0, 1.4], [-5.4, 44, 1.6], [5.8, 41, 1.2]];
export const WRECKS = wreck;

export default {
  id: 'rodeo', look: 'day', ambience: 'town', floor: 0, floorMat: 'stone', bounds: [-30, -5, -80, 30, 80, 90],
  colliders: cols, marks,
  props: {
    // The curtain of the puppet booth: state 0 open, 1 closed.
    curtain: { kind: 'curtain', pos: [8.25, 1.15, -40], yaw: W, size: [1.4, 1.3, 0.05], mat: 'carpet' },
    // Letters on the Bootery window: state 1 swaps them for the gag.
    bootery: { kind: 'sign', pos: [9.9, 1.2, 8.5], yaw: W, size: [5, 2.6, 0.1], mat: 'glass' },
    poster: { kind: 'poster', pos: [9.95, 1.2, -36], yaw: W, size: [1, 1.4, 0.05] },
    bakeryGlass: { kind: 'glass', pos: [-9.9, 0.9, 40], yaw: E, size: [4, 2.4, 0.1], mat: 'glass', breakable: false },
  },
  env: { sun: { dir: [-0.55, 0.75, -0.35] }, dress: { theme: 'street', density: 0.25, maxHeight: 1.5, skip: ['handcart', 'sandwich_board'], keepOut: [[-5.5, -80, 5.5, 90], [-15, 12, 15, 28]] } },
  assets: ['assets/crown/booth.glb', 'assets/crown/gate.glb', 'assets/crown/castle.glb'],
  cams: [[2, 3, -69, 3, 5, -40], [3, 2.5, -35, -2, 5, 20], [-4, 2.5, 2, 10, 3, 9], [2, 4, 40, 0, 14, 90], [0, 30, -70, 0, 0, 10]],
  variants: {
    mourning: { look: 'overcast', ambience: 'wind', env: { dress: { theme: 'street', density: 0.4, clutter: false, decals: ['leaves', 'petals'], wallDecals: false } } },
    attack: { look: 'day', ambience: 'town_chaos' },
    occupied: { look: 'occupied', ambience: 'town_chaos', env: { dress: { theme: 'ruins', density: 0.3, maxHeight: 1.4, skip: ['handcart'], keepOut: [[-5, -80, 5, 90], [6, -43, 10, -34]] } }, emitters: [{ fx: 'smoke', pos: [-14, 10, -10], scale: 4 }, { fx: 'smoke', pos: [16, 12, 30], scale: 5 }, { fx: 'fire', pos: [-5.6, 0.6, -27], scale: 1.2 }, { fx: 'embers', pos: [-5.6, 1.5, -27], size: [2, 2, 2] }], colliders: wreck.map(([x, z, r]) => block(x, z, r, 1.2, r * 1.6, { mat: 'wood', cam: false })) },
    night: { look: 'night', ambience: 'night' },
  },
};
