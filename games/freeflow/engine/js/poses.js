// Hand-authored key poses and the move book that maps a move's `anim` name
// onto either a motion-capture clip or a sequence of these poses.
// Content packs can add or replace entries under "anims".
import { Pose, makePose, mirrorDef } from './anim.js';
import { choreoFor, isKeyed, isStance, sample, boneOf } from './clips.js';
import { REF_RIG } from './rig.js';

// ---- building blocks (left side; +x outward, +y up, +z forward) ----
const GUARD_A = [[0.25, -0.75, 0.6], [-0.25, 0.75, 0.6], [-1, 0, 0]];
const GUARD_B = [[0.3, -0.85, 0.35], [-0.35, 0.8, 0.5], [-1, 0, 0]];
const CHAMBER = [[0.3, -0.6, -0.75], [-0.1, 0.25, 1], [-1, 0.3, 0]];
const PUNCH = [[-0.12, 0.15, 1], [-0.12, 0.15, 1], [0, -1, 0]];
const PALM = [[-0.2, 0.1, 1], [-0.25, 0.1, 1], [0, -1, 0], null, 70];
const BACK_A = [[0.5, -0.6, -0.6], [0.2, -0.3, 0.9]];
const DOWN_A = [[0.3, -1, 0.05], [0.15, -1, 0.3]];
const STANCE = { legL: [[0.25, -0.85, 0.5], [0.12, -1, -0.05]], legR: [[0.3, -0.9, -0.3], [0.15, -0.95, -0.3]] };
const LUNGE = { legSpace: 'body', legL: [[0.2, -0.6, 0.8], [0.1, -1, 0]], legR: [[0.25, -0.75, -0.65], [0.15, -0.8, -0.62]] };
const WIDE = { legs: [[0.5, -0.8, 0.35], [0.25, -1, -0.15]] };
const AIRL = { air: true, legL: [[0.15, -0.8, 0.55], [0.08, -0.95, -0.3], 40], legR: [[0.12, -1, -0.1], [0.08, -0.95, -0.35], 50] };
const AIRL2 = { air: true, legL: [[0.15, -0.95, 0.2], [0.1, -0.9, -0.45], 45], legR: [[0.15, -0.9, 0.4], [0.1, -0.95, -0.3], 45] };
const DANGLE = { air: true, legL: [[0.1, -1, 0.12], [0.06, -1, -0.15], 45], legR: [[0.1, -1, -0.02], [0.06, -1, -0.25], 50] };

export const POSES = {
  // locomotion and idles
  ready: { hips: [0, -25, 0], spine: [10, 5, 0], head: [-5, 20, 0], armL: GUARD_A, armR: GUARD_B, ...STANCE },
  stand: { spine: [2, 0, 0], arms: DOWN_A, legs: [[0.12, -1, 0], [0.08, -1, -0.04]], fist: 0.7 },
  hover: { ...AIRL, spine: [6, -10, 0], head: [0, 10, 0], armL: GUARD_A, armR: GUARD_B },
  hoverCalm: { ...DANGLE, spine: [3, 0, 0], arms: [[0.35, -1, 0.1], [0.2, -1, 0.35]], fist: 0.8 },
  float: { ...AIRL2, spine: [4, -8, 0], head: [0, 8, 0], armL: GUARD_A, armR: GUARD_B },
  fly: { air: true, spine: [-12, 0, 0], head: [-55, 0, 0], armR: [[-0.1, 1, 0.25], [-0.15, 1, 0.2]], armL: [[0.25, -1, -0.25], [0.15, -1, -0.2]],
    legL: [[0.08, -1, -0.05], [0.05, -1, -0.1], 60], legR: [[0.1, -1, 0.15], [0.05, -0.9, -0.45], 55] },
  flyFast: { air: true, spine: [-10, 0, 0], head: [-60, 0, 0], arms: [[0.3, -1, -0.35], [0.2, -1, -0.3]],
    legL: [[0.07, -1, -0.05], [0.05, -1, -0.1], 65], legR: [[0.08, -1, 0.05], [0.05, -1, -0.2], 65] },
  drift: { ...AIRL, spine: [18, 0, 0], head: [-15, 0, 0], arms: [[0.35, -0.9, -0.4], [0.2, -0.8, 0.3]] },
  driftBack: { ...AIRL2, spine: [-12, 0, 0], head: [10, 0, 0], armL: GUARD_A, armR: GUARD_B },
  rise: { ...DANGLE, spine: [-6, 0, 0], head: [-20, 0, 0], arms: [[0.4, -1, 0], [0.3, -1, 0.2]] },

  // held and staged
  kneel: { hips: [10, 0, 0], spine: [28, 0, 0], head: [25, 0, 0], legL: [[0.2, -0.15, 1], [0.1, -1, -0.1]], legR: [[0.15, -1, -0.15], [0.05, -0.05, -1], 70],
    armL: [[0.15, -0.8, 0.6], [-0.2, -0.5, 0.8]], armR: [[0.2, -1, 0.5], [0.0, -1, 0.45]], fist: [0.6, 1] },
  lie: { air: true, root: [0, 0.14, 0], hips: [-88, 0, 8], spine: [4, 0, 0], head: [10, 25, 0], armL: [[0.9, -0.3, 0.1], [0.8, 0.3, 0.2]], armR: [[0.7, -0.7, 0.1], [0.5, -0.8, 0.3]],
    legL: [[0.25, -1, 0.25], [0.2, -1, -0.2], 20], legR: [[0.2, -1, 0.02], [0.15, -1, 0], 20], fist: 0.3 },
  crossed: { spine: [-4, 0, 0], head: [6, 0, 0], armL: [[0.15, -0.8, 0.55], [-1, 0.25, 0.15], [0, 0, -1]], armR: [[0.15, -0.8, 0.6], [-1, 0.35, 0.2], [0, 0, -1]], reachL: [-0.12, 0.36, 0.24], reachR: [0.12, 0.4, 0.27], poleL: [1, -1, 0.3], poleR: [-1, -1, 0.3], legs: [[0.18, -1, 0], [0.12, -1, -0.03]], fist: 0.8 },
  tense: { hips: [0, -15, 0], spine: [14, 0, 0], head: [-10, 15, 0], arms: [[0.4, -0.9, 0.2], [0.1, -0.5, 0.85]], ...STANCE },
  dash: { air: true, spine: [20, 0, 0], head: [-45, 0, 0], armR: [[0.4, -0.3, -0.85], [-0.1, 0.6, 0.8]], armL: [[0.1, 0.6, 0.8], [-0.2, 0.8, 0.6]],
    legL: [[0.12, -0.8, 0.6], [0.08, -0.9, -0.5], 45], legR: [[0.1, -1, -0.2], [0.05, -1, -0.2], 60] },
  victory: { spine: [-6, 0, 0], head: [-8, 0, 0], armR: [[0.3, 1, 0.15], [0.1, 1, 0.1]], armL: [[0.6, -0.8, 0], [-0.8, -0.3, 0.3]], legs: [[0.2, -1, 0], [0.12, -1, 0]] },

  // defence
  guard: { hips: [0, -15, 0], spine: [14, 0, 0], head: [8, 15, 0], arms: [[0.05, -0.35, 0.95], [-0.45, 0.9, 0.15], [0, 0, -1]], reachL: [-0.04, 0.6, 0.36], reachR: [0.04, 0.62, 0.4], poleL: [0.5, -1, 0.3], poleR: [-0.5, -1, 0.3], ...STANCE },
  evade: { air: true, spine: [15, 0, 0], head: [-10, 0, 0], armL: GUARD_A, armR: GUARD_B, legL: [[0.3, -0.7, 0.65], [0.15, -0.9, -0.45], 40], legR: [[0.25, -0.9, 0.1], [0.15, -0.8, -0.6], 45] },
  slip: { hips: [0, -20, 0], spine: [22, 0, 12], head: [-15, 20, 0], armL: GUARD_A, armR: GUARD_B, ...LUNGE },

  // reactions
  hitHead: { hips: [-6, 0, 0], spine: [-24, 12, 0], head: [-30, 15, 0], arms: [[0.6, -0.6, 0.5], [0.3, 0.2, 0.9]], legL: [[0.2, -0.9, 0.4], [0.1, -1, 0.1]], legR: [[0.25, -0.9, -0.35], [0.15, -1, -0.2]], fist: 0.5 },
  hitHead2: { hips: [-4, 15, 0], spine: [-18, 30, 8], head: [-20, 40, 10], armL: [[0.7, -0.5, -0.3], [0.5, -0.2, 0.8]], armR: [[0.4, -0.5, 0.75], [-0.2, 0.4, 0.9]], ...STANCE, fist: 0.5 },
  hitBody: { hips: [12, 0, 0], spine: [38, 0, 0], head: [10, 0, 0], arms: [[0.3, -0.8, 0.5], [-0.6, 0.1, 0.8]], legL: [[0.2, -0.8, 0.55], [0.1, -1, -0.1]], legR: [[0.2, -0.9, 0.1], [0.1, -0.95, -0.35]], fist: 0.6 },
  hitSpin: { hips: [0, 50, 0], spine: [-12, 40, 10], head: [-10, 35, 0], arms: [[0.9, -0.2, 0.3], [0.8, 0.1, 0.6]], ...STANCE, fist: 0.4 },
  stagger: { hips: [-8, 0, 0], spine: [-18, 0, 0], head: [-15, 0, 0], arms: [[0.8, 0.1, 0.5], [0.6, 0.5, 0.6]], legL: [[0.2, -0.85, 0.5], [0.1, -1, 0.2]], legR: [[0.25, -0.9, -0.3], [0.15, -0.9, -0.4]], fist: 0.3 },
  hitUp: { air: true, hips: [-15, 0, 0], spine: [-25, 0, 0], head: [-35, 0, 0], arms: [[0.6, -0.7, 0.4], [0.5, -0.6, 0.6]], legL: [[0.15, -0.95, 0.3], [0.1, -1, -0.2], 50], legR: [[0.15, -1, 0.1], [0.1, -1, -0.3], 50], fist: 0.4 },
  hitDown: { air: true, hips: [20, 0, 0], spine: [35, 0, 0], head: [30, 0, 0], arms: [[0.6, 0.3, 0.7], [0.4, 0.6, 0.7]], legL: [[0.2, -0.8, 0.6], [0.1, -1, 0], 40], legR: [[0.2, -0.9, 0.4], [0.1, -1, -0.2], 40], fist: 0.4 },
  dazed: { hips: [5, 0, 5], spine: [22, 0, 8], head: [25, 10, 12], arms: [[0.2, -1, 0.2], [0.1, -1, 0.3]], legs: [[0.25, -0.95, 0.25], [0.15, -1, -0.2]], fist: 0.3 },
  dazed2: { hips: [5, 0, -5], spine: [18, 0, -8], head: [20, -10, -12], arms: [[0.25, -1, 0.15], [0.15, -1, 0.3]], legs: [[0.25, -0.95, 0.25], [0.15, -1, -0.2]], fist: 0.3 },
  tumble: { air: true, spine: [-25, 10, 0], head: [-25, 10, 0], armL: [[0.8, 0.4, 0.4], [0.6, 0.7, 0.4]], armR: [[0.9, -0.1, 0.4], [0.7, 0.3, 0.6]],
    legL: [[0.3, -0.8, 0.5], [0.2, -1, -0.1], 40], legR: [[0.25, -1, 0.15], [0.2, -0.9, -0.4], 40], fist: 0.3 },
  tumble2: { air: true, spine: [25, -10, 0], head: [15, -10, 0], armL: [[0.6, -0.2, 0.8], [0.4, 0.2, 0.9]], armR: [[0.7, 0.3, 0.65], [0.5, 0.5, 0.7]],
    legL: [[0.25, -0.95, 0.3], [0.2, -1, 0], 40], legR: [[0.3, -0.7, 0.65], [0.2, -1, 0.1], 40], fist: 0.3 },
  crouch: { hips: [15, 0, 0], spine: [25, 0, 0], head: [-25, 0, 0], legL: [[0.3, -0.3, 0.9], [0.15, -1, -0.2]], legR: [[0.3, -0.8, 0.2], [0.15, -0.4, -0.9], 40], armL: [[0.3, -0.8, 0.5], [0, -0.6, 0.8]], armR: [[0.3, -1, 0.4], [0.1, -1, 0.3]] },

  // power
  power: { spine: [-8, 0, 0], head: [-12, 0, 0], arms: [[0.6, -0.8, -0.2], [0.2, -0.75, 0.6], [-1, 0.3, 0]], ...WIDE },
  power2: { spine: [-12, 0, 0], head: [-18, 0, 0], arms: [[0.65, -0.75, -0.25], [0.25, -0.8, 0.55], [-1, 0.3, 0]], legs: [[0.52, -0.78, 0.38], [0.25, -1, -0.15]] },
  gather: { hips: [10, 0, 0], spine: [30, 0, 0], head: [25, 0, 0], arms: [[0.2, -0.8, 0.55], [-0.7, 0.5, 0.5]], legs: [[0.4, -0.8, 0.45], [0.2, -1, -0.2]] },
  roar: { spine: [-20, 0, 0], head: [-35, 0, 0], arms: [[0.75, -0.6, -0.3], [0.6, -0.75, -0.2]], ...WIDE },
  roarFwd: { hips: [8, 0, 0], spine: [22, 0, 0], head: [-28, 0, 0], arms: [[0.6, -0.6, -0.55], [0.4, -0.7, -0.6]], ...LUNGE },
  burst: { spine: [-15, 0, 0], head: [-20, 0, 0], arms: [[1, 0.25, 0.1], [1, 0.35, 0.15], [0, 0, 1]], legs: [[0.45, -0.9, 0.1], [0.3, -1, -0.1]], fist: 0.2 },
};

// ---- moves: wind (anticipation), hit (contact), follow (optional overshoot) ----
const W = (o) => ({ ...STANCE, armL: GUARD_A, armR: GUARD_B, ...o });
const S = (o) => ({ ...LUNGE, armL: GUARD_A, armR: GUARD_B, ...o });

const punchR = { limb: 'handR',
  wind: W({ hips: [0, -35, 0], spine: [8, -20, 0], head: [-5, 50, 0], armR: CHAMBER, armL: [[0.1, -0.4, 0.9], [-0.2, 0.5, 0.85]] }),
  hit: S({ hips: [5, 20, 0], spine: [14, 30, 0], head: [-15, -45, 0], armSpace: 'body', armR: PUNCH, armL: CHAMBER }) };
const punchL = { limb: 'handL', wind: mirrorDef(punchR.wind), hit: mirrorDef(punchR.hit) };

export const MOVES = {
  punch: punchR, punchL,
  straight: { limb: 'handL', wind: W({ hips: [0, -25, 0], spine: [10, 5, 0], head: [-5, 20, 0] }),
    hit: S({ hips: [4, -30, 0], spine: [12, -15, 0], head: [-12, 42, 0], armSpace: 'body', armL: PUNCH, armR: GUARD_B }) },
  elbow: { limb: 'foreArmR',
    wind: W({ hips: [0, -40, 0], spine: [8, -30, 0], head: [0, 60, 0], armR: [[0.9, 0.1, -0.4], [0.1, 0.2, 1]] }),
    hit: S({ hips: [6, 30, 0], spine: [12, 45, 0], head: [-10, -65, 0], armSpace: 'body', armR: [[-0.15, 0.2, 1], [-0.6, 0, -0.8], [0, -1, 0]], armL: CHAMBER }) },
  knee: { limb: 'shinR',
    wind: W({ hips: [0, -10, 0], spine: [5, 0, 0], arms: [[0.2, 0.1, 1], [-0.2, 0.3, 1]] }),
    hit: { hips: [-12, 10, 0], spine: [25, 5, 0], head: [-10, -10, 0], legSpace: 'body', legR: [[0.05, 0.35, 1], [0.05, -0.9, -0.4], 50], legL: [[0.12, -1, -0.2], [0.08, -1, -0.25]],
      arms: [[0.15, -0.5, 0.85], [-0.3, -0.3, 0.9]] } },
  hammer: { limb: 'handR',
    wind: { spine: [-20, 0, 0], head: [15, 0, 0], reachL: [0.04, 0.92, -0.3], reachR: [-0.04, 0.92, -0.3], poleL: [1, 0.3, 0.3], poleR: [-1, 0.3, 0.3], ...WIDE },
    hit: { hips: [12, 0, 0], spine: [28, 0, 0], head: [-25, 0, 0], reachL: [0.04, 0.25, 0.72], reachR: [-0.04, 0.25, 0.72], ...LUNGE },
    follow: { hips: [15, 0, 0], spine: [38, 0, 0], head: [-25, 0, 0], reachL: [0.04, -0.05, 0.65], reachR: [-0.04, -0.05, 0.65], ...LUNGE } },
  palm: { limb: 'handR',
    wind: W({ hips: [0, -40, 0], spine: [5, -30, 0], head: [0, 60, 0], armR: [[0.35, -0.5, -0.8], [-0.2, 0.1, 1], [0, -1, 0], null, 60], armL: [[0, -0.2, 1], [-0.3, 0.2, 1]], fist: [0.2, 0.1] }),
    hit: S({ hips: [5, 25, 0], spine: [15, 35, 0], head: [-15, -55, 0], armSpace: 'body', armR: PALM, armL: CHAMBER, fist: [1, 0] }) },
  flyingKick: { limb: 'footR',
    wind: { air: true, lift: 0.1, hips: [-15, 20, 0], spine: [15, -10, 0], head: [0, -10, 0], armL: GUARD_A, armR: BACK_A, legSpace: 'body', legR: [[0.1, 0.3, 1], [0.05, -0.8, -0.6], 30], legL: [[0.15, -0.6, 0.8], [0.1, -0.8, -0.6], 40] },
    hit: { air: true, root: [0, 1.05, 0], hips: [-30, 35, -15], spine: [20, -20, 10], head: [5, -15, 0], armL: [[0.3, -0.3, 0.9], [-0.3, 0.6, 0.7]], armR: [[0.7, -0.4, -0.6], [0.6, -0.2, -0.7]],
      legSpace: 'body', legR: [[-0.05, 0.15, 1], [-0.05, 0.15, 1], -10], legL: [[0.2, -0.7, 0.65], [0.1, -0.6, -0.8], 45] } },
  dashPunch: { limb: 'handR',
    wind: { ...POSES.dash, root: [0, 1, 0] },
    hit: { ...AIRL, hips: [25, 20, 0], spine: [10, 30, 0], head: [-30, -45, 0], armSpace: 'body', armR: PUNCH, armL: BACK_A } },
  counter: { limb: 'handR',
    wind: W({ hips: [0, -30, 0], spine: [10, -15, 15], head: [-5, 40, -10], armL: [[0.3, -0.1, 0.95], [-0.7, 0.7, 0.2]], armR: CHAMBER }),
    hit: S({ hips: [10, 25, 0], spine: [22, 35, 0], head: [-25, -55, 0], armSpace: 'body', armR: [[-0.12, -0.05, 1], [-0.15, 0.1, 1], [0, -1, 0], null, 70], armL: [[0.6, -0.5, -0.6], [0.3, 0.2, 0.9]], fist: [0.5, 0] }) },
  counterKick: { limb: 'footR',
    wind: { hips: [0, 60, 0], spine: [15, 30, 0], head: [0, -70, 0], armL: GUARD_A, armR: GUARD_B, legSpace: 'body', legR: [[0.3, -0.1, 0.95], [0.2, -0.9, -0.4], 30], legL: [[0.1, -1, 0], [0.1, -1, -0.15]] },
    hit: { hips: [-10, 70, 35], spine: [5, -20, -10], head: [0, -50, -20], armL: [[0.4, -0.5, 0.75], [-0.3, 0.6, 0.7]], armR: [[0.8, -0.5, -0.3], [0.7, -0.6, 0.2]],
      legSpace: 'body', legR: [[0, 0.45, 1], [-0.1, 0.5, 1], 40, [0, 1, 0]], legL: [[0.1, -1, -0.1], [0.1, -1, -0.15]] } },
  upper: { limb: 'handR',
    wind: W({ hips: [10, -30, 0], spine: [25, -20, 0], head: [-25, 45, 0], armR: [[0.3, -1, -0.1], [-0.1, 0.1, 1]], legs: [[0.35, -0.7, 0.6], [0.2, -1, -0.25]] }),
    hit: { hips: [-8, 25, 0], spine: [-15, 30, 0], head: [0, -50, 0], armSpace: 'body', armR: [[-0.15, 0.55, 0.85], [-0.1, 1, 0.2], [0, 0, -1]], armL: CHAMBER,
      legL: [[0.15, -1, 0.05], [0.1, -1, -0.1]], legR: [[0.15, -0.6, 0.8], [0.1, -1, -0.3], 40] } },
  flurry: { limb: 'handR', cycle: ['punch', 'punchL'], rate: 14, wind: punchR.wind, hit: punchR.hit },
  blast: { limb: 'handR', alt: true,
    wind: W({ hips: [0, -25, 0], spine: [5, -20, 0], head: [0, 40, 0], armR: [[0.3, -0.6, -0.7], [-0.1, 0.3, 1], [0, -1, 0], null, 60], fist: [0.8, 0] }),
    hit: W({ hips: [0, 15, 0], spine: [8, 25, 0], head: [-8, -38, 0], armSpace: 'body', armR: PALM, armL: CHAMBER, fist: [0.8, 0] }) },
  barrage: { limb: 'handR', cycle: ['blast', 'blastL'], rate: 10, wind: W({ spine: [10, 0, 0], arms: [[0.3, -0.6, -0.7], [-0.1, 0.3, 1]], fist: 0 }),
    hit: S({ spine: [12, 0, 0], head: [-10, 0, 0], arms: PALM, fist: 0 }) },
  beam: { limb: 'both',
    wind: { hips: [0, -55, 0], spine: [12, -30, 0], head: [-8, 70, 0],
      reachR: [-0.3, 0.1, -0.12], reachL: [-0.27, 0.2, -0.04], poleR: [-0.5, 0.2, -1], poleL: [0, -1, 0.5],
      armR: [null, null, [0, 1, 0], null, 50], armL: [null, null, [0, -1, 0], null, 50],
      legs: [[0.5, -0.75, 0.45], [0.25, -1, -0.2]], fist: 0.35 },
    hit: { hips: [5, 5, 0], spine: [12, 5, 0], head: [-15, -10, 0],
      reachR: [-0.03, 0.36, 0.58], reachL: [0.03, 0.42, 0.58], poleR: [-1, -0.5, 0], poleL: [1, -0.5, 0],
      armR: [null, null, [0, -1, 0], null, 75], armL: [null, null, [0, 1, 0], null, 75], ...LUNGE, fist: 0 } },
  fingerBeam: { limb: 'handR',
    wind: { hips: [0, -20, 0], spine: [0, -10, 0], head: [0, 30, 0], armR: [[0.3, -0.6, 0.75], [-0.1, 0.9, 0.4], [-1, 0, 0]], armL: DOWN_A, legs: [[0.2, -1, 0.1], [0.12, -1, -0.1]], point: 1 },
    hit: { hips: [0, 20, 0], spine: [3, 20, 0], head: [0, -40, 0], armSpace: 'body', armR: [[-0.1, 0.05, 1], [-0.12, 0.05, 1], [0, -1, 0]], armL: DOWN_A, legs: [[0.2, -1, 0.1], [0.12, -1, -0.1]], point: 1 } },
  burst: { limb: 'both', wind: POSES.gather, hit: POSES.burst },
  roar: { limb: 'head', wind: { ...POSES.roar, spine: [-25, 0, 0] }, hit: POSES.roarFwd },
  hex: { limb: 'both',
    wind: { spine: [-10, 0, 0], head: [-10, 0, 0], reachL: [0.14, 0.68, 0.12], reachR: [-0.14, 0.68, 0.12], poleL: [1, 0, 0.3], poleR: [-1, 0, 0.3], ...WIDE, fist: 0.3 },
    hit: { spine: [15, 0, 0], head: [-15, 0, 0], arms: [[0.3, 0.1, 1], [0.1, 0.1, 1], [0, -1, 0], null, 70], ...LUNGE, fist: 0 } },
  rush: { limb: 'handR', wind: { ...POSES.gather, hips: [20, -20, 0] }, hit: { ...POSES.dash, armR: [[-0.1, 0.9, 0.45], [-0.15, 1, 0.3]], armL: [[0.3, -1, -0.3], [0.2, -1, -0.2]] } },
  hurl: { limb: 'handR',
    wind: W({ hips: [-5, -40, 0], spine: [-15, -25, 0], head: [5, 60, 0], armR: [[0.4, 0.8, -0.45], [0.1, 0.9, -0.4], [0, 0, 1]], armL: [[0.1, 0.2, 1], [0, 0.3, 1]], fist: [0.5, 0.2] }),
    hit: S({ hips: [10, 25, 0], spine: [25, 30, 0], head: [-25, -50, 0], armSpace: 'body', armR: [[-0.2, 0.1, 1], [-0.25, -0.1, 1], [0, -1, 0]], armL: BACK_A, fist: [0.8, 0.1] }) },
  toss: { limb: 'both',
    wind: W({ hips: [0, -40, 0], spine: [15, -30, 0], head: [-10, 60, 0], arms: [[0.1, 0, 1], [-0.2, 0.1, 1]], fist: 0.8 }),
    hit: S({ hips: [5, 50, 0], spine: [15, 45, 0], head: [-15, -70, 0], armSpace: 'body', arms: [[0, 0.1, 1], [0, 0.1, 1]], fist: 0.3 }) },
  finisher: { limb: 'handR', cycle: ['punch', 'punchL', 'elbow', 'knee', 'punch', 'punchL'], rate: 9, wind: punchR.wind, hit: null, end: 'dashPunch' },
  finisher2: { limb: 'handR', cycle: ['upper', 'punchL', 'knee', 'elbow', 'punch', 'upper'], rate: 9, wind: punchR.wind, hit: null, end: 'hammer' },
};
MOVES.blastL = { limb: 'handL', wind: mirrorDef(MOVES.blast.wind), hit: mirrorDef(MOVES.blast.hit) };
for (const m of Object.values(MOVES)) if (!m.hit) m.hit = MOVES[m.end].hit;

// Names that resolve to motion capture when no keyed clip takes them, with alternates picked per swing.
export const CLIPS = {
  jab: ['jab', 'jabR'], cross: ['crossR', 'cross'], hook: ['hookR', 'hook'], bodyBlow: ['bodyBlow'], backfist: ['backfist', 'hookR'],
  uppercut: ['uppercut'], frontKick: ['frontKick', 'pushKick'], roundhouse: ['roundhouse', 'roundhouseR', 'lowRound'], sideKick: ['sideKick', 'sideKickR'],
  spinKick: ['spinKick', 'crescent'], throw: ['hurl'],
};
// In the air, plain punches read better as authored, fully extended blows.
export const AIR = { jab: 'straight', cross: 'punch', hook: 'punch', bodyBlow: 'punchL', uppercut: 'upper' };

/** Resolves animation names to samplers. */
export class MoveBook {
  constructor(lib, custom = {}, choreo) {
    this.lib = lib; this.poses = {}; this.moves = {}; this.defs = { ...POSES }; this.mdefs = { ...MOVES }; this.alias = { ...CLIPS }; this.custom = new Set();
    this.choreo = choreo ?? choreoFor(custom);
    for (const [k, v] of Object.entries(custom || {})) {
      if (isKeyed(v) || isStance(v)) { this.custom.add(k); delete this.alias[k]; }
      else if (Array.isArray(v) || typeof v === 'string') { if ([].concat(v).length) { this.alias[k] = [].concat(v); this.custom.add(k); } }
      else if (v && v.hit) this.mdefs[k] = { limb: 'handR', wind: 'ready', ...v };
      else if (v && typeof v === 'object') this.defs[k] = v;
    }
    this.tmp = new Pose();
  }
  resolve(d) { return typeof d === 'string' ? (this.defs[d] ?? POSES.ready) : d; }
  pose(name) {
    if (typeof name !== 'string') return makePose(name);
    return this.poses[name] ??= makePose(this.defs[name] ?? POSES.ready);
  }
  authored(name) { return !!this.mdefs[name] || !!this.defs[name]; }
  has(name) { return this.choreo.has(name) || this.authored(name) || !!this.alias[name] || this.lib.has(name); }
  /** The keyed clip for a swing, or null when an older-style animation should play. */
  keyed(name, n = 0) {
    if (this.choreo.has(name)) return this.choreo.get(name);
    const al = this.custom.has(name) && this.alias[name];
    return al ? this.choreo.get(al[n % al.length]) : null;
  }
  /** Pick the concrete animation for one swing. */
  pick(name, n = 0, air = false) {
    if (this.choreo.custom.has(name) && this.choreo.has(name)) return this.stand(this.choreo.get(name));
    if (air && AIR[name] && !this.mdefs[name] && !this.custom.has(name)) name = AIR[name];
    const al = this.alias[name];
    if (al && (!this.mdefs[name] || this.custom.has(name))) name = al[n % al.length];
    if (this.mdefs[name]) return this.move(name);
    if (this.lib.has(name)) { const c = this.lib.clips[name]; return { clip: name, hitT: c.hit ?? c.dur * 0.4, dur: c.dur, limb: c.limb ?? 'handR' }; }
    return this.move('punch');
  }
  /** An older-style stand-in for a keyed clip, for states that only need two poses. */
  stand(c) {
    const tr = c.pair ? c.a : c.tr, at = t => sample(tr, t, REF_RIG, new Pose());
    return this.moves['@' + c.name] ??= { name: c.name, limb: boneOf(c.limb), wind: at(tr[0].t), hit: at(c.pair ? c.dur : 0), follow: null, rate: 10, airborne: c.air };
  }
  move(name, depth = 0) {
    const d = this.mdefs[name] ?? MOVES.punch;
    if (depth > 0 && (d.cycle || d.end)) throw new Error(`animation "${name}" cannot nest inside another sequence`);
    let m = this.moves[name]; if (m) return m;
    const P = x => (typeof x === 'string' ? this.pose(x) : makePose(x));
    m = this.moves[name] = { name, limb: d.limb ?? 'handR', wind: P(d.wind ?? 'ready'), hit: P(d.hit), follow: d.follow ? P(d.follow) : null, rate: d.rate ?? 10, alt: d.alt, airborne: !!this.resolve(d.hit).air };
    if (d.cycle?.length) m.cycle = d.cycle.map(c => this.move(c, depth + 1));
    if (d.end) m.end = this.move(d.end, depth + 1);
    return m;
  }
  /** t < 0: anticipation (-1..0), t = 0: contact, t > 0: recovery (0..1). */
  sampleMove(m, t, out) {
    if (m.clip) { this.lib.sample(m.clip, t < 0 ? m.hitT * (1 + t) : m.hitT + (m.dur - m.hitT) * t, out); return out; }
    if (t < 0) { const k = 1 + t; return out.copy(m.wind).blend(m.hit, k * k); }
    out.copy(m.hit);
    if (m.follow) out.blend(m.follow, Math.min(1, t * 3));
    return out;
  }
  sample(name, t, out) { return this.defs[name] && !this.mdefs[name] ? out.copy(this.pose(name)) : this.sampleMove(this.pick(name), t, out); }
}
