// Poses no capture covers, and the names by which places ask for them.
import { makePose, mirrorDef, Pose, UPPER } from '../../anim.js';

// Weightless rest: the neutral body posture of people in orbit, each a little lopsided.
// Hips and knees half bent, arms floating forward of the chest, feet pointed.
const DRIFT = [
  { hips: [-8, 0, 2], spine: [12, 4, -2], head: [-4, 0, 2], armL: [[0.32, -0.8, 0.45], [-0.15, -0.25, 1], [-0.6, -0.8, 0], null, -5], armR: [[0.28, -0.9, 0.25], [-0.05, -0.6, 0.8], [-0.8, -0.5, 0], null, -4],
    legL: [[0.14, -0.8, 0.55], [0.06, -0.95, -0.3], 38], legR: [[0.12, -0.95, 0.28], [0.05, -0.85, -0.5], 42] },
  { hips: [-4, -6, -3], spine: [10, -6, 3], head: [-6, 0, -3], armL: [[0.25, -0.95, 0.2], [-0.2, -0.55, 0.8], [-0.8, -0.5, 0], null, -3], armR: [[0.38, -0.75, 0.5], [-0.3, -0.1, 1], [-0.5, -0.85, 0], null, -6],
    legL: [[0.1, -1, 0.2], [0.02, -0.9, -0.4], 45], legR: [[0.16, -0.75, 0.62], [0.04, -1, -0.2], 35] },
  { hips: [-12, 5, 0], spine: [16, 0, 2], head: [-4, 0, 0], armL: [[0.3, -0.85, 0.4], [-0.55, -0.2, 0.8], [-0.3, -1, 0], null, -4], armR: [[0.3, -0.85, 0.35], [-0.5, -0.35, 0.8], [-0.3, -1, 0.1], null, -4],
    legL: [[0.18, -0.7, 0.7], [0.02, -0.95, -0.3], 36], legR: [[0.15, -0.85, 0.5], [0.0, -0.9, -0.45], 40] },
  { hips: [4, 0, 3], spine: [8, 6, -3], head: [-12, 0, 0], armL: [[0.4, -0.85, 0.3], [0.0, -0.4, 0.9], [-0.7, -0.7, 0], null, -4], armR: [[0.25, -0.95, 0.1], [-0.1, -0.75, 0.6], [-1, -0.3, 0], null, -3],
    legL: [[0.1, -0.9, 0.4], [0.05, -0.9, -0.4], 40], legR: [[0.12, -1, 0.12], [0.06, -0.8, -0.6], 45] },
  { hips: [-6, 8, -2], spine: [10, -8, 0], head: [-4, 0, 3], armL: [[0.35, -0.8, 0.2], [-0.7, 0.25, 0.65], [0, -0.3, -1], null, 0], armR: [[0.33, -0.85, 0.25], [-0.75, 0.15, 0.6], [0, 0.2, -1], null, 0],
    legL: [[0.12, -0.9, 0.4], [-0.05, -0.95, -0.3], 40], legR: [[0.1, -0.95, 0.3], [-0.08, -0.9, -0.4], 42] },
  { hips: [-10, 0, 0], spine: [12, 0, 0], head: [-2, 0, -2], armL: [[0.45, -0.8, 0.35], [0.1, -0.3, 1], [-0.8, -0.6, 0], null, -6], armR: [[0.42, -0.85, 0.25], [0.05, -0.45, 0.9], [-0.8, -0.6, 0], null, -6],
    legL: [[0.16, -0.9, 0.4], [0.08, -0.95, -0.3], 30], legR: [[0.16, -0.95, 0.25], [0.08, -0.9, -0.4], 32] },
];
export const driftPoses = () => DRIFT.flatMap(d => [d, mirrorDef(d)]).map(d => makePose({ root: [0, 1, 0], air: true, fist: [0.38, 0.32], ...d }));

// Where the hands are carried while standing. Wrist targets in hip heights from the hips, for the left hand.
export const STANCE = {
  behind: { at: [0.05, 0.06, -0.2], pole: [0.8, -0.3, -0.6], dir: [-1, -0.3, 0], palm: [0, 0, -1], curl: 0.4, dz: 0.04 },
  clasp: { at: [0.07, 0.02, 0.17], pole: [0.7, -0.6, -0.3], dir: [-0.8, -0.6, 0.1], palm: [-0.3, 0, -1], curl: 0.35, dz: 0.035 },
  hips: { at: [0.2, 0.13, 0.0], pole: [1, 0.1, -0.4], dir: [-0.5, -0.6, 0.6], palm: [-1, -0.2, 0], curl: 0.25, dz: 0 },
  pockets: { at: [0.17, 0.0, 0.07], pole: [0.6, -0.2, -0.8], dir: [-0.4, -0.9, 0.3], palm: [-1, 0, -0.3], curl: 0.5, dz: 0 },
};

// Hands placed against the body in authored poses: wrist offset from a bone (metres at 1.78 m), for the left side.
export const TOUCH = {
  salute: [{ k: 1, on: 'head', at: [0.13, 0.07, 0.1], pole: [1, 0.1, 0.1], dir: [-0.8, 0.35, 0.3], palm: [0, -0.7, 0.7], curl: 0.02 }],
  shade: [{ k: 1, on: 'head', at: [0.12, 0.1, 0.17], pole: [1, -0.3, 0.3], dir: [-1, 0.1, 0.2], palm: [0, -1, 0], curl: 0.05 }],
  pray: [0, 1].map(k => ({ k, on: 'upperChest', at: [0.025, -0.02, 0.3], pole: [0.6, -1, 0], dir: [0, 0.8, 0.6], palm: [-1, 0, 0], curl: 0.05 })),
  kneel: [{ k: 0, on: 'thigh', at: [0.02, -0.36, 0.13], pole: [0.6, -0.2, -1], dir: [-0.3, -1, -0.3], palm: [0, 0, -1], curl: 0.3 },
    { k: 1, on: 'thigh', at: [0.0, -0.24, 0.12], pole: [0.6, -0.2, -1], dir: [-0.2, -1, 0], palm: [0, 0, -1], curl: 0.35 }],
  kneel2: [0, 1].map(k => ({ k, on: 'thigh', at: [0.0, -0.26, 0.12], pole: [0.5, -0.3, -1], dir: [-0.1, -1, 0.1], palm: [0, 0, -1], curl: 0.25 })),
};

export function authored() {
  const lie = makePose({ hips: [-90, 0, 0], root: [0, 0.13, 0], air: true, arms: [[0.3, -1, 0.05], [0.1, -1, 0.25]], legs: [[0.1, -1, 0.02], [0.08, -1, -0.02], 30] });
  const open = makePose({ spine: [-4, 0, 0], head: [-8, 0, 0], arms: [[0.8, -0.3, 0.5], [0.6, 0.1, 0.8], [0, 0.3, 1]], fist: 0.05 });
  const cheer = makePose({ spine: [-6, 0, 0], head: [-12, 0, 0], arms: [[0.6, 0.8, 0.1], [0.3, 1, 0.15]], fist: 0.5 });
  const haul = makePose({ root: [0, 1, 0], air: true, hips: [12, 0, 0], spine: [22, 0, 0], head: [-34, 0, 0], armL: [[0.4, 0.05, 0.9], [-0.15, -0.05, 1], [0, -1, 0]], armR: [[0.35, 0.1, 0.95], [-0.1, -0.1, 1], [0, -1, 0]],
    legL: [[0.12, -1, 0.2], [0.05, -1, -0.3], 40], legR: [[0.12, -1, -0.1], [0.05, -0.9, -0.4], 40], fist: 0.55 });
  const pull = makePose({ spine: [-8, 0, 0], head: [8, 0, 0], arms: [[0.15, -0.6, 0.8], [-0.1, 0.15, 1]], fist: 0.9 });
  const brace = makePose({ spine: [8, 0, 0], head: [10, 0, 0], arms: [[0.35, -0.5, 0.8], [-0.5, 0.8, 0.3]], fist: 0.8 });
  const tend = makePose({ spine: [4, 0, 0], head: [6, 0, 0], armR: [[0.2, -0.5, 0.85], [-0.1, 0.4, 0.9]], fist: 0.3 });
  const guard = makePose({ spine: [10, 15, 0], head: [8, -15, 0], armL: [[0.3, -0.6, 0.7], [-0.3, 0.8, 0.5]], armR: [[0.3, -0.7, 0.5], [-0.4, 0.8, 0.4]], fist: 1 });
  const lotus = makePose({ root: [0, 0.2, 0], air: true, spine: [4, 0, 0], head: [6, 0, 0], arms: [[0.3, -0.9, 0.3], [0.35, -0.35, 0.9], [0, 1, 0]],
    legL: [[0.75, -0.12, 0.65], [-0.95, -0.05, 0.3], 20, [0.8, 0.2, 0.5]], legR: [[0.75, -0.18, 0.65], [-0.95, 0.02, 0.15], 20, [0.8, 0.2, 0.5]], fist: 0.2 });
  const gun = [[0.1, -0.12, 1], [-0.12, 0.02, 1], [-1, 0, 0]];
  const aim = makePose({ root: [0, 0, 0], air: true, spine: [8, -10, 0], head: [-6, 10, 0], armR: gun, armL: [[0.3, -0.4, 0.85], [-0.75, 0.3, 0.6]],
    legL: [[0.12, -0.8, 0.55], [0.05, -0.9, -0.45], 40], legR: [[0.12, -1, 0.1], [0.05, -0.85, -0.5], 45], fist: 0.9 });
  const dive = makePose({ root: [0, 0, 0], air: true, hips: [70, 0, 0], armSpace: 'body', head: [-55, 0, 0], armR: gun, armL: [[0.25, -0.3, -0.9], [0.15, -0.3, -0.95]],
    legL: [[0.08, -1, 0.05], [0.05, -1, -0.1], 60], legR: [[0.08, -1, 0.15], [0.05, -0.95, -0.3], 60], fist: 0.8 });
  const shield = makePose({ root: [0, 0, 0], air: true, hips: [-62, 0, 0], spine: [40, 0, 0], armSpace: 'body', head: [10, 0, 0], armR: [[0.35, 0.05, 1], [-0.1, 0.05, 1], [-1, 0, 0]], armL: [[0.3, -0.2, 0.9], [-0.8, 0.2, 0.5]],
    legSpace: 'body', legs: [[0.18, 0.25, 1], [0.02, -0.45, 0.9], 10, [0, 1, 0]], fist: 0.9 });
  const stiff = makePose({ root: [0, 0, 0], air: true, spine: [-8, 0, 0], head: [-10, 0, 0], arms: [[0.55, -0.8, 0.2], [0.5, -0.8, 0.3]], legs: [[0.2, -1, 0.05], [0.2, -1, 0], 40], fist: 0.1 });
  // on the right knee, left foot forward, head bowed
  const kneel = makePose({ hips: [6, 0, 0], spine: [14, 0, 0], head: [18, 0, 0], arms: [[0.2, -0.95, 0.3], [0, -0.7, 0.7]],
    legL: [[0.15, -0.05, 1], [0.05, -1, 0.05]], legR: [[0.12, -0.97, -0.2], [0.05, -0.1, -1], 70], fist: 0.3 });
  // kneeling upright on both knees, sitting back a little toward the heels
  const kneel2 = makePose({ hips: [4, 0, 0], spine: [8, 0, 0], head: [-12, 0, 0], arms: [[0.2, -0.95, 0.2], [-0.2, -0.8, 0.55], [-0.3, -1, 0]], legs: [[0.12, -0.95, 0.25], [0.06, -0.12, -1], 75], fist: 0.3 });
  const pray = makePose({ hips: [8, 0, 0], spine: [14, 0, 0], head: [-22, 0, 0], arms: [[0.2, -0.8, 0.55], [-0.75, 0.55, 0.4], [-1, 0, 0]], legs: [[0.12, -0.85, 0.5], [0.06, -0.1, -1], 75], fist: 0.1 });
  const point = makePose({ spine: [2, 8, 0], head: [0, -8, 0], armR: [[0.15, -0.05, 1], [0.05, 0.1, 1], [-0.8, -0.6, 0]], fist: [0.3, 0.95], point: 1 });
  const salute = makePose({ spine: [-3, 0, 0], head: [-3, 0, 0], armR: [[0.9, 0.15, 0.4], [-0.75, 0.62, 0.2], [0, -0.6, 0.8]], fist: [0.3, 0.02] });
  const look = makePose({ spine: [3, 0, 0], head: [-4, 0, 3], armR: [[0.2, -0.95, 0.2], [-0.75, 0.1, 0.65], [-0.3, 0.3, -1]], armL: [[0.22, -0.95, 0.15], [-0.7, 0.2, 0.65], [-0.3, -0.3, -1]], fist: 0.35 });
  const shade = makePose({ spine: [-2, 0, 0], head: [-10, 0, 0], armR: [[0.6, 0.1, 0.8], [-0.7, 0.65, 0.2], [0, -1, 0.2]], fist: [0.3, 0.05] });
  return { kneel, lie, open, cheer, haul, pull, brace, tend, guard, lotus, aim, dive, shield, stiff, kneel2, pray, point, salute, look, shade };
}

export const UPPER_ONLY = new Set(['open', 'cheer', 'pull', 'brace', 'tend', 'guard', 'point', 'salute', 'look', 'shade']);
export const AIR = new Set(['float', 'aim', 'dive', 'shield', 'stiff', 'haul']);
export const SEATED = n => n === 'sit' || n === 'sittalk' || n.startsWith('sit_');

// Names places may use, and what plays for them.
export const POSE = {
  attention: { clip: 'idle3', stance: 'none' }, atease: { clip: 'idle3', stance: 'behind' }, clasp: { clip: 'idle', stance: 'clasp' },
  akimbo: { clip: 'idle', stance: 'hips' }, pockets: { clip: 'loose', stance: 'pockets' },
  chat: { clip: 'talk', chat: true }, talk: { clip: 'talk', chat: true }, sittalk: { clip: 'sit', chat: true },
  listen: { clip: 'listen' }, mourn: { clip: 'kneel2' }, worship: { clip: 'pray' }, gazeup: { clip: 'shade' },
  interact: { clip: 'bench' }, inspect: { clip: 'inspect', or: 'crouch' }, dig: { clip: 'inspect', or: 'crouch' },
};

export function over(base, top, w = 1, mask = UPPER) { return new Pose().copy(base).blend(top, w, mask); }
