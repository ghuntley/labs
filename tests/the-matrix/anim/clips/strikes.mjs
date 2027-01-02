// Strikes. Every strike starts and ends in the guard and lands exactly on its contact time.
import { def, section, P, mir, GUARD, GUARD_B, O, W, H, Mv, Bd, Air, AirP, UP, DN, FW, BK, LF, RT, K, add, solve, live, S } from './common.mjs';
import { G, g, fist, palmS, knife, chamber, chin, open, kickF, pushF, foot, shin, strike, sh, whipArm, spinArms } from './moves.mjs';
section('strikes');
const st = (name, limb, fn, o = {}) => def(name, fn, { limb, face: 'effort', ...o });

// ---------------------------------------------------------------- hands
export const JAB = g({ hip: [0.01, 0.83, 0.12], rot: [8, -50, 0], spine: [8, -8, -4], fL: { at: [0.13, 0, 0.42] }, fR: { pitch: 25 },
  L: fist('L', [0.03, 1.5, 0.86], { palm: [-1, -0.3, 0] }), R: chin('R') });
st('jab', 'handL', m => strike(m, { hit: JAB, hold: 0.05 }));

export const JAB2 = g({ hip: [0, 0.83, 0.12], rot: [8, -5, 0], spine: [8, 18, 4], fL: { at: [0.13, 0, 0.4] }, fR: { at: [-0.18, 0, -0.22], yaw: -30, pitch: 30 },
  R: fist('R', [-0.02, 1.48, 0.84], { palm: [1, -0.2, 0] }), L: chin('L') });
st('jab2', 'handR', m => strike(m, { hit: JAB2, hold: 0.05 }));

export const CROSS = g({ hip: [0.02, 0.8, 0.16], rot: [10, 15, 0], spine: [10, 28, 6], fL: { at: [0.14, 0, 0.44], yaw: 0 }, fR: { at: [-0.16, 0, -0.26], yaw: -15, pitch: 40 },
  R: fist('R', [0, 1.48, 0.9], { palm: DN }), L: chamber('L') });
st('cross', 'handR', m => strike(m, { hit: CROSS, after: g({ spine: [12, 32, 6], R: { at: [0.02, 1.47, 0.92], keep: 1 } }, CROSS) }));

export const HOOK = g({ hip: [-0.02, 0.82, 0.12], rot: [8, -62, -4], spine: [8, -25, -8], fL: { at: [0.14, 0, 0.4], yaw: -45, pitch: 20 },
  L: fist('L', [-0.04, 1.5, 0.62], { dir: [-1, 0, 0.3], palm: [-0.2, -0.3, -1], pole: [1, 0.3, 0.2] }), R: chin('R') });
st('hook', 'handL', m => strike(m, {
  wind: g({ rot: [6, -25, 0], spine: [6, 25, 4], hip: [0.02, 0.82, 0.06], L: fist('L', [0.42, 1.42, 0.4], { dir: [-0.2, 0, 1], palm: [-1, 0, 0], pole: [1, 0.2, -0.3] }) }), windT: 0.07,
  hit: g({ L: { via: [0.12, 0, 0.1], keep: 1 } }, HOOK), after: g({ spine: [8, -32, -8], L: { at: [-0.14, 1.48, 0.56], keep: 1 } }, HOOK) }));

export const UPPER = g({ hip: [0.02, 0.9, 0.14], rot: [0, 15, 4], spine: [-4, 25, 10], fL: { at: [0.14, 0, 0.4] }, fR: { at: [-0.15, 0, -0.2], yaw: -10, pitch: 40 },
  R: fist('R', [0, 1.55, 0.6], { dir: [0, 1, 0.3], palm: BK, pole: [-0.3, -1, 0.3] }), L: chin('L') });
st('uppercut', 'handR', m => strike(m, {
  wind: g({ hip: [-0.03, 0.74, 0.08], rot: [14, -30, -6], spine: [14, 0, -10], R: fist('R', [-0.18, 1.05, 0.32], { dir: [0, 0.4, 1], palm: [0.4, 1, -0.3], pole: [-0.4, -1, -0.4] }) }), windT: 0.1,
  hit: g({ R: { via: [0, -0.1, 0.12], keep: 1 } }, UPPER), hitE: 'drive', after: g({ hip: [0.02, 0.93, 0.14], R: { at: [0.02, 1.68, 0.56], keep: 1 } }, UPPER), hold: 0.08 }));

export const PALM = g({ hip: [0.02, 0.78, 0.18], rot: [10, 12, 0], spine: [8, 26, 4], fL: { at: [0.14, 0, 0.48], yaw: 0 }, fR: { at: [-0.18, 0, -0.3], yaw: -30, pitch: 20 },
  R: palmS('R', [0, 1.36, 0.86]), L: O([0.12, 1.3, 0.3], { f: 'knife', dir: [-0.3, 1, 0.3], palm: [-0.5, 0, 1], pole: [0.6, -1, 0] }) });
st('palm', 'handR', m => strike(m, { hit: PALM, hold: 0.08 }));

export const ELBOW = g({ hip: [0.02, 0.84, 0.26], rot: [8, 25, 0], spine: [6, 35, 8], fL: { at: [0.14, 0, 0.52], yaw: 10 }, fR: { at: [-0.14, 0, -0.1], yaw: -10, pitch: 40 },
  R: fist('R', [0.06, 1.5, 0.5], { dir: [1, 0, -0.4], palm: DN, pole: [-0.3, 0.15, 1] }), L: chin('L') });
st('elbow', 'foreArmR', m => strike(m, { hit: ELBOW, after: g({ spine: [6, 42, 8] }, ELBOW) }), { reach: 0.85 });

export const BACKF = g({ hip: [0.02, 0.84, 0.12], rot: [6, -30, 0], spine: [6, 22, 0], fL: { at: [0.13, 0, 0.42] },
  L: fist('L', [0.06, 1.52, 0.84], { dir: [0.1, 0.4, 1], palm: [-0.9, 0.4, -0.1], pole: [0.5, -1, 0] }), R: chin('R') });
st('backfist', 'handL', m => strike(m, {
  wind: g({ hip: [0, 0.83, 0.06], spine: [6, 4, 0], L: fist('L', [0.0, 1.42, 0.44], { dir: [-0.2, 1, 0.4], palm: [-0.9, 0, 0.2], pole: [0.5, -1, 0.1] }) }), windT: 0.07, windE: 'io', hitE: 'drive',
  hit: BACKF, after: g({ L: { at: [0.16, 1.48, 0.82], keep: 1 } }, BACKF) }));

export const KNIFE = g({ hip: [0.02, 0.8, 0.16], rot: [10, 10, 0], spine: [10, 25, 6], fL: { at: [0.14, 0, 0.44] }, fR: { pitch: 30, yaw: -25 },
  R: knife('R', [0.04, 1.46, 0.84], [0.5, 0.1, 1], [0.3, -1, 0], { pole: [-1, -0.3, 0] }), L: O([0.15, 1.15, 0.15], { f: 'knife', dir: FW, palm: [-1, 0.3, 0], pole: [0.5, -0.6, -1] }) });
st('knifehand', 'handR', m => strike(m, {
  wind: g({ hip: [0, 0.83, 0.06], spine: [4, -5, -4], R: knife('R', [-0.42, 1.62, 0.15], [-0.3, 0.6, 0.6], [0.3, -0.5, 0.5], { pole: [-1, 0, -0.4] }) }), windT: 0.06,
  hit: g({ R: { via: [-0.15, 0.05, 0.1], keep: 1 } }, KNIFE), after: g({ R: { at: [0.16, 1.38, 0.78], keep: 1 } }, KNIFE) }));

export const HAMMER = g({ hip: [0, 0.74, 0.18], rot: [18, 10, 0], spine: [20, 22, 4], fL: { at: [0.15, 0, 0.48] }, fR: { pitch: 35, yaw: -25 },
  R: fist('R', [0, 1.3, 0.82], { dir: [0, 0.3, 1], palm: LF, pole: [-0.5, -1, 0] }), L: chamber('L') });
st('hammer', 'handR', m => strike(m, {
  wind: g({ hip: [0, 0.9, 0.06], rot: [-4, -30, 0], spine: [-8, -5, -6], R: fist('R', [-0.15, 1.95, 0.05], { dir: [0, 0.6, -0.8], palm: LF, pole: [-0.4, 0.5, 1] }) }), windT: 0.14,
  hit: g({ R: { via: [0, 0.1, 0.2], keep: 1 } }, HAMMER), after: g({ R: { at: [0, 1.15, 0.8], keep: 1 }, spine: [24, 22, 4] }, HAMMER), hold: 0.09 }));

// ---------------------------------------------------------------- kicks
const supL = (o = {}) => ({ at: [0.1, 0, 0.12], yaw: 10, ...o });
const guardArms = { L: O([0.12, 1.42, 0.4], { f: 'fist', pole: [0.5, -1, 0] }), R: O([-0.14, 1.4, 0.22], { f: 'fist', pole: [-0.5, -1, 0] }) };

const FK_CH = g({ hip: [0.04, 0.92, 0.1], rot: [-4, -15, 0], spine: [8, 8, 0], fL: supL(), fR: kickF([-0.06, 0.62, 0.35], { dir: [0, -0.2, 1], up: [0, 1, 0.2], pole: [0, 1, 0.6] }), ...guardArms });
export const FK = g({ hip: [0.04, 0.93, 0.16], rot: [-14, -10, 0], spine: [12, 6, 0], fL: supL(), fR: pushF([-0.02, 1.12, 1.0]),
  L: O([0.2, 1.35, 0.3], { f: 'fist' }), R: O([-0.3, 1.15, -0.15], { f: 'fist', pole: [-0.5, -0.5, -1] }) });
st('kick_front', 'footR', m => strike(m, { wind: FK_CH, windT: 0.1, hit: FK, hold: 0.07, mid: FK_CH }));

// Side kick off the lead leg, as in the dojo exchange.
const SK_CH = g({ hip: [-0.04, 0.92, -0.02], rot: [0, -80, -12], spine: [4, 30, 10], fR: { at: [-0.1, 0, -0.08], yaw: -100 }, fL: shin([0.0, 0.72, 0.22], [0.3, 1, 0.6], 10), ...guardArms });
export const SK = g({ hip: [-0.02, 0.95, 0.08], rot: [0, -92, -38], spine: [6, 40, 22], fR: { at: [-0.08, 0, 0.0], yaw: -130 },
  fL: shin([0, 1.3, 0.98], [1, 0.15, 0], -15, { tilt: 15 }),
  L: O([0.12, 1.2, 0.35], { f: 'knife', pole: [0.5, -1, 0] }), R: O([-0.1, 1.45, 0.05], { f: 'fist', pole: [-0.5, -1, -0.3] }) });
st('kick_side', 'footL', m => strike(m, { wind: SK_CH, windT: 0.12, hit: SK, hold: 0.09, mid: SK_CH }));

// Roundhouse with the rear leg.
const round = (h, o = {}) => {
  const ch = g({ hip: [0.05, 0.92, 0.1], rot: [0, 30, 15], spine: [6, -20, -6], fL: supL({ yaw: 70 }), fR: shin([-0.42, h * 0.62, 0.08], [0.6, 0.5, 1], 55), ...guardArms });
  const hit = g({ hip: [0.06, 0.94, 0.16], rot: [0, 85, 30 + (h - 1.2) * 25], spine: [8, -40, -18], fL: supL({ yaw: 120 }),
    fR: shin([0.02, h, 1.0], [1, 0.35, 0], 60),
    L: H([0.0, 1.4, 0.32], { f: 'fist', pole: [0.6, -1, 0] }), R: whipArm(), ...o });
  const after = g({ rot: [0, 100, hit.rot[2]], fR: { at: [0.2, h - 0.03, 0.95] } }, hit);
  return { ch, hit, after };
};
const RK = round(1.2), HK = round(1.6), LK = round(0.5, { hip: [0.06, 0.88, 0.22], rot: [5, 60, 14], spine: [10, -30, -6], fR: shin([0.02, 0.5, 0.98], [1, 0.5, 0], 55) });
export const ROUND = RK.hit, HIGH = HK.hit;
st('kick_round', 'footR', m => strike(m, { wind: RK.ch, windT: 0.13, hit: RK.hit, after: RK.after, hold: 0.07, mid: RK.ch }));
st('kick_high', 'footR', m => strike(m, { wind: HK.ch, windT: 0.14, hit: HK.hit, after: HK.after, hold: 0.09, mid: HK.ch }));
st('kick_low', 'footR', m => strike(m, { wind: LK.ch, windT: 0.08, hit: LK.hit, after: LK.after, hold: 0.06 }));

// Spinning hook kick: turn away over the right shoulder, whip the right heel through.
const tuck = { L: H([0.15, 1.4, 0.25], { f: 'fist' }), R: H([-0.15, 1.4, 0.25], { f: 'fist' }) };
const spinAt = (yaw, o) => g({ hip: [0.03, 0.92, 0.1], rot: [10, yaw, 0], spine: [5, -20, 0], lookW: 0, ...tuck, fL: supL({ yaw: yaw + 20, step: 0 }), fR: AirP([-0.15, 0.35, 0.1], { pitch: 40, pole: [0, 0, 1] }), ...o });
export const SPIN = spinAt(-270, { hip: [0.03, 0.95, 0.14], rot: [20, -265, -20], spine: [10, 30, 10], lookW: 1, fL: supL({ yaw: -230, step: 0 }),
  fR: shin([0.05, 1.45, 1.0], [1, 0.4, 0], 0, { turn: 10 }), ...spinArms });
st('kick_spin', 'footR', m => K(m, [
  [0, G], [0.14, spinAt(-130, { head: [0, -30, 0], fR: { at: [-0.1, 0, -0.05], yaw: -150 } }), { all: 'in', head: 'lin' }],
  [0.28, spinAt(-215, { rot: [25, -215, 0], lookW: 0.6, fR: shin([0.2, 0.8, 0.4], [0.6, 0.6, 0.5], 20) }), 'lin'],
  [m.hit, SPIN, 'lin'], [m.hit + 0.08, g({ rot: [18, -290, -18], fR: { at: [-0.3, 1.38, 0.9] }, fL: { yaw: -260, step: 0 } }, SPIN), 'out'],
  [0.66, spinAt(-360, { lookW: 1, R: H([-0.25, 1.3, 0.2], { f: 'fist' }), fR: { at: [-0.2, 0, -0.2], yaw: -400 } })],
  [m.dur, g({ rot: [4, -398, 0], fL: { yaw: -372 }, fR: { yaw: -422 } })],
]));

// Axe kick.
const AX_UP = g({ hip: [0.05, 0.96, 0.12], rot: [-18, -10, 8], spine: [14, 5, 0], fL: supL({ pitch: 10 }), fR: shin([-0.2, 1.85, 0.5], [0, 0.5, -1], -10),
  L: O([0.4, 1.3, 0.1], { f: 'knife' }), R: O([-0.4, 1.2, -0.1], { f: 'knife' }) });
export const AXE = g({ hip: [0.05, 0.92, 0.16], rot: [-8, -10, 0], spine: [18, 5, 0], fL: supL(), fR: pushF([0, 1.3, 0.95]), L: O([0.3, 1.35, 0.2], { f: 'fist' }), R: O([-0.3, 1.3, 0.1], { f: 'fist' }) });
st('kick_axe', 'footR', m => strike(m, { pre: [[0.12, g({ fR: kickF([-0.4, 0.8, 0.5]) }, FK_CH), 'out'], [0.27, AX_UP, 'out']], hit: AXE, hold: 0.06,
  after: g({ fR: { at: [0, 1.0, 0.92] } }, AXE), mid: g({ hip: [0.03, 0.86, 0.14], fR: { at: [-0.1, 0, 0.5], yaw: -10 } }) }));

export const KNEE = g({ hip: [0.03, 0.96, 0.24], rot: [-14, -5, 0], spine: [16, 5, 0], fL: { at: [0.12, 0, 0.2], pitch: 25 }, fR: kickF([-0.05, 0.72, 0.55], { dir: [0, -0.8, 0.6], up: [0, 0.6, 0.8], pole: [0, 1, 1] }),
  L: W([0.12, 1.4, 0.62], { f: 'grip', dir: [-0.5, 0, 1], palm: DN, pole: [1, -0.6, 0] }), R: W([-0.12, 1.4, 0.62], { f: 'grip', dir: [0.5, 0, 1], palm: DN, pole: [-1, -0.6, 0] }) });
st('knee', 'shinR', m => strike(m, { wind: g({ hip: [0, 0.86, 0.12], spine: [14, 10, 0], L: W([0.14, 1.6, 0.7], { f: 'open' }), R: W([-0.14, 1.6, 0.7], { f: 'open' }) }), windT: 0.08, hit: KNEE, hold: 0.08 }), { reach: 0.8 });

// Low spinning sweep.
const SW0 = g({ hip: [0, 0.45, 0.05], rot: [30, -60, 0], spine: [20, 10, 0], fL: { at: [0.15, 0, 0.2], yaw: -40 }, fR: { at: [-0.3, 0, -0.2], yaw: -80, pitch: 40 },
  L: W([0.3, 0.12, 0.4], { f: 'flat', dir: FW, palm: DN, pole: [1, 0.5, 0] }), R: W([-0.1, 0.15, 0.45], { f: 'flat', dir: FW, palm: DN, pole: [-1, 0.5, 0] }) });
const swAt = (a, o = {}) => { const r = a * Math.PI / 180, c = Math.cos(r), n = Math.sin(r); return g({ hip: [0.08, 0.4, 0.12], rot: [25, a * 0.8 - 20, 12], spine: [15, 10, -8], lookW: 1, fL: { at: [0.15, 0, 0.1], yaw: 20 + a * 0.5, pitch: 30, step: 0 },
  fR: shin([0.08 + n * 0.86, 0.14, 0.12 + c * 0.86], [c * 0.7, 1, -n * 0.7], 30),
  L: W([0.42, 0.1, 0.25], { f: 'flat', dir: FW, palm: DN, pole: [1, 0.5, -0.3] }), R: H([-0.5, 1.3, 0.1], { f: 'knife', pole: [-0.5, -1, -0.3] }), ...o }, SW0); };
// Drop onto the lead leg and scythe the rear leg across the front.
st('sweep', 'footR', m => K(m, [[0, G], [0.16, swAt(-100, { hip: [0.05, 0.52, 0.05] }), 'io'], [0.25, swAt(-60), 'in'], [m.hit, swAt(0), 'lin'], [m.hit + 0.09, swAt(45), 'out'],
  [0.55, g({ hip: [0.03, 0.55, 0.08], rot: [20, 0, 5], spine: [15, 5, 0], fL: { at: [0.15, 0, 0.15], yaw: 20 }, fR: shin([-0.3, 0.25, 0.2], [-0.3, 0.6, 1], 30), L: O([0.3, 0.7, 0.4], { f: 'knife' }), R: O([-0.35, 0.8, 0.2], { f: 'knife' }) })],
  [0.65, g({ hip: [0, 0.68, 0.05], rot: [15, -20, 0] })], [m.dur, G]]));
