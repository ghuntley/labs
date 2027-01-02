// Poses, procedural moves and grips particular to this cast.
import { POSES, mirror, both, ARMS_DOWN } from './actor.js';

// Moves in core/moves.js that now have a clip of their own.
export const BUILT_MOVES = new Set();
const H = Math.PI / 2;
// How each held prop sits in the hand: { bone, off, rot, s, clasp, over }.
export const GRIPS = {
  club: { off: [-0.07, -0.03, 0], rot: [H, 0, 0], clasp: 1.3, over: null },
  briefcase: { off: [-0.1, -0.04, 0], rot: [0, 0, H], clasp: 1.2, over: null },
};
// carried hanging from the hand
for (const n of ['bag', 'case', 'ringer', 'carrier', 'boombox']) GRIPS[n] = { off: [-0.42, -0.03, 0], rot: [0, H, H, 'ZYX'], clasp: 1.2, over: null };
// swung like a club, long axis out of the thumb side
for (const n of ['crowbar', 'bat', 'sword', 'shears', 'mallet', 'trident', 'brush', 'pencil']) GRIPS[n] = { off: [-0.08, -0.03, 0], rot: [H, 0, 0], clasp: 1.3, over: null };
for (const n of ['sheet', 'envelope', 'clipboard', 'record', 'menu', 'photo']) GRIPS[n] = { off: [-0.1, -0.04, -0.05], rot: [-H, 0, H, 'ZXY'], clasp: 0.5, over: 'hands' };
for (const n of ['cellphone', 'handset']) GRIPS[n] = { off: [-0.1, -0.04, 0], rot: [H, 0, 0], clasp: 1, over: null };
for (const n of ['groceries', 'parcel', 'urn', 'ball', 'marmot']) GRIPS[n] = { bone: 'upperChest', off: [0, -0.25, 0.32], rot: [0, 0, 0], clasp: 0, over: 'bowlHold' };
GRIPS.pistol = { off: [-0.1, -0.03, -0.06], rot: [0, -H, 0], clasp: 1.25, over: null };
GRIPS.rugroll = { bone: 'upperChest', off: [-0.2, 0.25, 0], rot: [0, 0, 0], clasp: 0, over: null };
GRIPS.shades = { bone: 'head', off: [0, 0.08, 0.11], rot: [0, 0, 0], clasp: 0, over: null };
GRIPS.phones = { bone: 'head', off: [0, 0.07, 0], rot: [0, 0, 0], clasp: 0, over: null };

const cup = [[-0.2, -0.16, 0.3], [-0.6, -1, -0.3], [0.5, 0, 1], [1, 0, -0.4], 0.9];
Object.assign(POSES, {
  drinkHold: { base: 'idle', reach: { R: cup } },
  drink: { base: 'idle', over: { head: [-0.25, 0, 0] }, reach: { R: [[-0.08, 0.16, 0.2], [-0.6, -1, 0], [0.6, 0.5, 0.6], [0.8, 0, -0.5], 0.9] } },
  point: { base: 'idle', reach: { R: [[-0.18, 0.05, 0.55], [-0.6, -1, 0], [0, 0.05, 1], [1, 0, 0], 1.0] } },
  clasped: { base: 'idle', reach: both([[0.04, -0.42, 0.2], [0.6, -0.5, -0.6], [-0.8, -0.5, 0.3], [-0.3, 0, -1], 0.6]) },
  hips: { base: 'idle', reach: both([[0.22, -0.36, 0.02], [1, 0.2, -0.3], [-0.3, -0.8, 0.5], [-1, 0, 0], 0.4]) },
  bowlHold: { base: 'idle', reach: both([[0.1, -0.08, 0.3], [0.7, -1, -0.2], [-0.5, 0.2, 0.8], [-0.8, 0.5, 0], 0.5]) },
  fly: { base: 'idle', full: mirror({ upperArmL: [0, 0, 1.2], thighL: [0.05, 0, 0.08], shinL: [0.2, 0, 0], head: [-0.9, 0, 0] }), y: 0.5, lie: Math.PI / 2 },
  glide: { base: 'idle', full: mirror({ ...ARMS_DOWN, head: [-0.8, 0, 0] }), y: 0.3, lie: Math.PI / 2 },
  lieFront: { base: 'idle', full: mirror({ ...ARMS_DOWN, head: [0, 1.0, 0] }), y: 0.14, lie: Math.PI / 2 },
  facepalm: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.04, 0.2, 0.16], [-0.5, -1, 0], [0.3, 1, 0], [0, 0, -1], 0.3] } },
});
Object.assign(POSES, {
  shrugS: { base: 'sit', over: { head: [0, 0, 0.12] }, reach: both([[0.3, -0.15, 0.25], [0.5, -1, -0.3], [0.6, 0.2, 0.8], [0, 1, 0], 0.2]) },
  nodS: { base: 'sit', over: { head: [0.35, 0, 0] } },
  noS: { base: 'sit', over: { head: [0, 0.45, 0] } },
  flinchS: { base: 'sit', over: { spine: [-0.15, 0, 0], chest: [-0.12, 0, 0], head: [-0.2, 0, 0] } },
});
POSES.swim = POSES.fly; POSES.sling = POSES.glide; POSES.bowlReady = POSES.bowlHold;
