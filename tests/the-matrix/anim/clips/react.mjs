// Defence, hit reactions, knockdowns and deaths.
import { def, variant, section, bridge, join, bearing, norm, CLIPS, sym, legs, at, rest, splice, hands, DEG, P, mir, STAND, GUARD, GUARD_ONE, DOWN, DOWNED, PRONE, KNEEL, O, W, H, Hd, Mv, Air, AirP, UP, DN, FW, BK, LF, RT, K, add, sub, mul, solve, mocap, cutOf, over, env, bump, smooth, clamp, lerp, CH, pos, sk, wp, wq, Q, B, lq, setL, Seq, concat, hold, gen, edit, take, pDown, pProne, pGuard, pStand } from './common.mjs';
import { G, g, fist, palmS, knife, chamber, chin, open, foot, sh, through, settle, arm, leg, arms, bothLegs, fly } from './moves.mjs';
import { BLOCK } from './fight.mjs';
section('react');

const NOLAG = { lag: { hip: 0, spine: 0, head: 0.03 } };
// The trunk takes the blow first and the arms are thrown after it.
const JOLT = { all: 'jolt', arm: 'out' };
// Snap into a pose, hold briefly, recover.
const react = (m, hit, o = {}) => {
  const base = o.base || G, t = o.t ?? 0.08, keys = [[0, o.start || base], [t, hit, o.e || JOLT]];
  const h = t + (o.hold ?? 0.08);
  keys.push([h, o.after || through(o.start || base, hit, 0.1), 'out']);
  if (o.mid) keys.push([o.midT ?? (t + m.dur) / 2 + 0.05, o.mid]);
  else if (m.dur - h > 0.2) keys.push([h + (m.dur - h) * 0.6, settle(hit, o.end || base, 0.75)]);
  keys.push([m.dur, o.end || base]);
  return K(m, keys, { ...NOLAG, ...(o.opt || {}) });
};
const R_ = (name, fn, o = {}) => def(name, fn, { face: 'pain', fade: 0.05, ...o });
const V_ = (name, like, fn, o = {}) => variant(name, fn, { dur: CLIPS[like].dur, face: 'pain', fade: 0.05, ...o });
// Arms knocked loose from the guard, carried in chest space so they swing with the torso.
const fling = (s, at, o = {}) => H([at[0] * (s === 'L' ? 1 : -1), at[1], at[2]], { f: 'open', pole: [s === 'L' ? 0.8 : -0.8, -1, -0.3], ...o });
const loose = { L: fling('L', [0.3, 1.25, 0.3]), R: fling('R', [0.28, 1.2, 0.22]) };
const RLAG = { lag: { hip: 0.01, spine: 0, head: 0, arm: 0.025 } };

// ---------------------------------------------------------------- hits
const HEAD_L = g({ hip: [0.04, 0.84, -0.08], rot: [0, -25, 4], spine: [-6, 35, 10], lookW: 0, head: [-12, 50, 18], ...loose, L: fling('L', [0.4, 1.25, 0.15]) });
R_('hit_head_l', m => react(m, HEAD_L, { mid: g({ spine: [4, 22, 4], lookW: 0.5, head: [6, 15, 5] }) }), { add: 1 });
R_('hit_head_r', m => react(m, g({ hip: [-0.04, 0.84, -0.08], rot: [0, -48, -4], spine: [-6, -20, -10], lookW: 0, head: [-12, -50, -18], ...loose, R: fling('R', [0.4, 1.22, 0.1]) }), { mid: g({ spine: [4, 0, -4], lookW: 0.5, head: [6, -15, -5] }) }), { add: 1 });
export const HIT_FACE = g({ hip: [0, 0.85, -0.12], rot: [-8, -30, 0], spine: [-18, 10, 0], lookW: 0, head: [-35, 8, 5], ...loose });
R_('hit_face', m => react(m, HIT_FACE, { mid: g({ hip: [0, 0.83, -0.06], spine: [10, 12, 0], head: [10, 0, 0] }) }), { add: 1 });
V_('hit_face2', 'hit_face', m => react(m, g({ hip: [0.02, 0.86, -0.1], rot: [-6, -22, 3], spine: [-16, 22, 6], lookW: 0, head: [-30, 22, 10], L: fling('L', [0.36, 1.35, 0.2]), R: fling('R', [0.22, 1.3, 0.3], { f: 'loose' }) }),
  { mid: g({ hip: [0, 0.82, -0.06], spine: [12, 16, 3], head: [12, 6, 0] }) }), { add: 1 });
export const HIT_BODY = g({ hip: [0, 0.8, -0.14], rot: [14, -25, 0], spine: [28, 5, 6], lookW: 0.3, head: [10, 0, 0], sh: [6, 12, 6, 12],
  L: fling('L', [0.16, 1.12, 0.32], { f: 'loose' }), R: fling('R', [0.14, 1.1, 0.26], { f: 'loose' }) });
R_('hit_body', m => react(m, HIT_BODY), { add: 1 });
// Rib shot: the struck side caves in and the torso twists around it.
V_('hit_body2', 'hit_body', m => react(m, g({ hip: [-0.05, 0.8, -0.1], rot: [10, -45, -5], spine: [20, -15, 16], lookW: 0.3, head: [8, 0, -8], sh: [0, 10, 8, 6],
  L: fling('L', [0.14, 1.1, 0.2], { f: 'loose', pole: [0.5, -1, -0.5] }), R: fling('R', [0.35, 1.3, 0.25]) })), { add: 1 });
// Chest shot: driven straight back, shoulders thrown open.
V_('hit_body3', 'hit_body', m => react(m, g({ hip: [0, 0.83, -0.14], rot: [-4, -30, 0], spine: [-14, 12, 0], lookW: 0.2, head: [18, 0, 0], sh: [8, -8, 8, -8],
  L: fling('L', [0.38, 1.3, 0.3]), R: fling('R', [0.36, 1.25, 0.25]) }), { mid: g({ hip: [0, 0.81, -0.08], spine: [14, 12, 0], head: [8, 0, 0] }) }), { add: 1 });
export const HIT_GUT = g({ hip: [0, 0.74, -0.2], rot: [28, -15, 0], spine: [40, 5, 0], lookW: 0, head: [-5, 0, 0], sh: [8, 15, 8, 15],
  L: H([0.05, 1.1, 0.2], { f: 'claw', pole: [1, -0.5, 0] }), R: H([-0.05, 1.15, 0.22], { f: 'claw', pole: [-1, -0.5, 0] }), fL: { at: [0.14, 0, 0.15] } });
R_('hit_gut', m => react(m, HIT_GUT, { t: 0.1, hold: 0.25, after: g({ spine: [44, 5, 4], hip: [0, 0.72, -0.2] }, HIT_GUT) }));
// A kick to the lead leg: the knee buckles inward.
V_('hit_leg', 'hit_gut', m => {
  const b = g({ hip: [0.02, 0.74, -0.04], rot: [12, -30, 8], spine: [16, 10, 10], lookW: 0.4, head: [12, 0, 0], ...loose, fL: { at: [0.06, 0, 0.25], yaw: -30, pitch: 25, pole: [-0.6, 0, 1] } });
  return react(m, b, { t: 0.1, hold: 0.15, after: g({ hip: [0.02, 0.72, -0.06] }, b), mid: g({ hip: [0, 0.78, -0.06], spine: [12, 12, 4], fL: { at: [0.12, 0, 0.22] } }) });
});
export const HIT_HEAVY = g({ hip: [0, 0.86, -0.25], rot: [-14, -20, 5], spine: [-25, 25, 8], lookW: 0, head: [-30, 25, 10],
  L: fling('L', [0.45, 1.5, 0.3]), R: fling('R', [0.45, 1.35, 0.15]), fL: Air([0.14, 0.2, 0.3], { pitch: -20 }), fR: { at: [-0.2, 0, -0.45] } });
R_('hit_heavy', m => K(m, [[0, G], [0.09, HIT_HEAVY, JOLT], [0.3, g({ hip: [0.02, 0.78, -0.25], rot: [8, -30, 0], spine: [15, 15, 0], head: [15, 10, 0], lookW: 0.3, ...loose, fL: { at: [0.15, 0, 0.05] }, fR: { at: [-0.2, 0, -0.5] } })],
  [0.55, g({ hip: [0, 0.82, -0.12], fL: { at: [0.14, 0, 0.2] }, fR: { at: [-0.2, 0, -0.4] } })], [m.dur, G]], RLAG));
// Wrenched round by a hooking blow.
V_('hit_heavy2', 'hit_heavy', m => K(m, [[0, G],
  [0.1, g({ hip: [-0.06, 0.85, -0.15], rot: [4, -70, -6], spine: [6, -35, -10], lookW: 0, head: [0, -50, -12], L: fling('L', [0.1, 1.35, 0.4]), R: fling('R', [0.45, 1.3, 0.0]), fL: { at: [0.05, 0, 0.15], yaw: -50, pitch: 20 }, fR: { at: [-0.25, 0, -0.4], yaw: -80 } }), JOLT],
  [0.32, g({ hip: [-0.05, 0.78, -0.2], rot: [14, -65, -4], spine: [18, -15, -4], lookW: 0.3, head: [12, -10, 0], ...loose, fL: { at: [0.05, 0, 0.05], yaw: -45 }, fR: { at: [-0.25, 0, -0.45], yaw: -80 } })],
  [0.55, g({ hip: [-0.02, 0.81, -0.1], rot: [6, -45, 0], fL: { at: [0.12, 0, 0.2] }, fR: { at: [-0.22, 0, -0.38] } })], [m.dur, G]], RLAG));
// Folded over a blow to the middle and shoved back.
V_('hit_heavy3', 'hit_heavy', m => K(m, [[0, G],
  [0.09, g({ hip: [0, 0.8, -0.25], rot: [25, -15, 0], spine: [35, 5, 0], lookW: 0, head: [5, 0, 0], L: fling('L', [0.25, 1.25, 0.45]), R: fling('R', [0.25, 1.2, 0.42]), fL: { at: [0.15, 0, 0.1] }, fR: { at: [-0.2, 0, -0.5] } }), JOLT],
  [0.32, g({ hip: [0, 0.76, -0.25], rot: [20, -25, 0], spine: [28, 10, 0], lookW: 0.4, L: fling('L', [0.12, 1.1, 0.25], { f: 'loose' }), R: fling('R', [0.2, 1.15, 0.3], { f: 'loose' }), fL: { at: [0.15, 0, 0.02] }, fR: { at: [-0.2, 0, -0.5] } })],
  [0.56, g({ hip: [0, 0.81, -0.12], spine: [14, 12, 0], fL: { at: [0.14, 0, 0.2] }, fR: { at: [-0.2, 0, -0.4] } })], [m.dur, G]], RLAG));
R_('hit_shot', m => react(m, g({ hip: [-0.02, 0.86, -0.08], rot: [-4, -50, -3], spine: [-12, -25, -6], lookW: 0.2, head: [-15, -20, -8], sh: [0, 0, 10, -15],
  L: fling('L', [0.3, 1.3, 0.3]), R: fling('R', [0.38, 1.15, -0.05], { pole: [-1, 0, -0.5] }) }), { t: 0.07 }), { add: 1 });
V_('hit_shot2', 'hit_shot', m => react(m, g({ hip: [0.02, 0.86, -0.08], rot: [-4, -25, 3], spine: [-10, 35, 6], lookW: 0.2, head: [-12, 22, 8], sh: [10, -15, 0, 0],
  L: fling('L', [0.38, 1.18, -0.02], { pole: [1, 0, -0.5] }), R: fling('R', [0.25, 1.3, 0.3]) }), { t: 0.07 }), { add: 1 });
V_('hit_shot3', 'hit_shot', m => react(m, g({ hip: [0, 0.82, -0.1], rot: [12, -30, 0], spine: [22, 10, 4], lookW: 0.2, head: [12, 0, 0], sh: [8, 10, 8, 10],
  L: fling('L', [0.15, 1.15, 0.28], { f: 'loose' }), R: fling('R', [0.15, 1.12, 0.25], { f: 'loose' }) }), { t: 0.07 }), { add: 1 });

// Reeling: the weight is thrown back, the feet chase it in uneven steps, then the guard comes up again.
const reel = (z, x, r, o) => g({ hip: [x, 0.86, z], rot: [-8, -20 + r * 12, r * 6], spine: [-12, r * 20, r * 10], lookW: 0, head: [-15, r * 25, r * 10],
  L: fling('L', [0.45, 1.4 + r * 0.12, 0.25]), R: fling('R', [0.45, 1.4 - r * 0.12, 0.2]), ...o });
const home = (t, d, z = -0.12) => [[t, g({ hip: [0, 0.8, z], rot: [10, -34, 0], spine: [12, 12, 0], head: [6, 0, 0], fL: { at: [0.14, 0, 0.3 + z * 0.6] }, fR: { at: [-0.2, 0, -0.3 + z] } })], [d, G]];
R_('stagger', m => K(m, [[0, G], [0.1, reel(-0.15, 0.03, 1, { fL: Air([0.15, 0.18, 0.25]), fR: { at: [-0.2, 0, -0.4] } }), JOLT],
  [0.3, reel(-0.3, -0.07, -1, { fL: { at: [0.15, 0, -0.05] }, fR: { at: [-0.22, 0, -0.6] } })],
  [0.52, reel(-0.32, 0.06, 0.7, { hip: [0.06, 0.79, -0.32], rot: [6, -25, 4], spine: [12, 10, 6], head: [10, 8, 0], lookW: 0.3, fL: { at: [0.2, 0, -0.15] }, fR: { at: [-0.22, 0, -0.6] } })],
  ...home(0.76, m.dur, -0.15)], RLAG));
// Spun half away and catching the fall with a wide step.
V_('stagger2', 'stagger', m => K(m, [[0, G],
  [0.1, reel(-0.12, -0.06, -1, { rot: [-4, -65, -6], spine: [-6, -30, -10], head: [-8, -45, -12], fL: Air([0.05, 0.16, 0.2], { yaw: -40 }) }), JOLT],
  [0.3, reel(-0.25, -0.12, -0.8, { rot: [6, -85, -4], spine: [6, -15, -6], head: [0, -20, 0], fL: { at: [-0.05, 0, 0.0], yaw: -70 }, fR: { at: [-0.25, 0, -0.55], yaw: -100 } })],
  [0.52, reel(-0.28, -0.08, 0.3, { hip: [-0.08, 0.78, -0.28], rot: [14, -60, 3], spine: [16, 15, 4], head: [8, 10, 0], lookW: 0.5, ...loose, fL: { at: [0.05, 0, -0.05], yaw: -40 }, fR: { at: [-0.25, 0, -0.55], yaw: -90 } })],
  ...home(0.76, m.dur, -0.14)], RLAG));
// Doubled over and driven back, one hand nearly touching down.
V_('stagger3', 'stagger', m => {
  const fold = (z, y, o) => g({ hip: [0, y, z], rot: [28, -20, 0], spine: [30, 8, 0], lookW: 0.2, head: [-5, 0, 0], L: fling('L', [0.2, 1.15, 0.4]), R: fling('R', [0.25, 1.1, 0.35]), ...o });
  return K(m, [[0, G], [0.1, fold(-0.2, 0.8, { fL: { at: [0.15, 0, 0.15] }, fR: { at: [-0.2, 0, -0.5] } }), JOLT],
    [0.32, fold(-0.35, 0.72, { rot: [32, -15, 5], fL: { at: [0.18, 0, -0.1] }, fR: { at: [-0.22, 0, -0.62] }, L: O([0.3, 0.45, 0.45], { f: 'open', pole: [1, 0, -0.5] }) })],
    [0.54, fold(-0.33, 0.74, { rot: [22, -25, 0], spine: [24, 10, 0], lookW: 0.6, ...loose, fL: { at: [0.18, 0, -0.1] }, fR: { at: [-0.22, 0, -0.6] } })],
    ...home(0.78, m.dur, -0.15)], RLAG);
});
R_('guard_break', m => react(m, g({ hip: [0, 0.86, -0.18], rot: [-10, -15, 0], spine: [-18, 5, 0], lookW: 0.4, head: [-15, 0, 0],
  L: fling('L', [0.55, 1.6, 0.15]), R: fling('R', [0.55, 1.55, 0.1]) }), { start: BLOCK, t: 0.1, hold: 0.25, mid: g({ hip: [0, 0.8, -0.12], spine: [15, 10, 0], ...loose }), midT: 0.6 }), { face: 'surprise' });

// ---------------------------------------------------------------- blocks and parries
// A block meets the blow and gives a little under it.
const give = (p, k = 1) => { const s = g({ hip: add(p.hip, [0, -0.025 * k, -0.04 * k]), spine: add(p.spine, [-5 * k, 0, 0]), head: add(p.head, [-5 * k, 0, 0]) }, p); s.L = { ...s.L, at: add(s.L.at, [0, 0, -0.05 * k]) }; return s; };
const blk = (name, pose, o = {}) => def(name, m => K(m, [[0, o.base || G], [o.t || 0.07, pose, 'jolt'], [0.16, o.after || give(pose, o.give), 'out'], [m.dur, o.base || G]], NOLAG), { fade: 0.05, face: 'focus', ...o.meta });
blk('block_high', g({ hip: [0, 0.84, -0.04], spine: [0, 25, 0], head: [8, 0, 0], L: O([0.02, 1.68, 0.32], { f: 'fist', dir: [-1, 0.3, 0.1], palm: [0, -0.3, 1], pole: [1, 0.2, 0.2] }), R: chin('R') }));
blk('block_mid', g({ hip: [0, 0.82, -0.05], spine: [8, 0, 0], L: O([-0.08, 1.38, 0.36], { f: 'knife', dir: [-0.3, 1, 0.2], palm: [-1, 0, 0.3], pole: [0.3, -1, 0.3] }), R: chin('R', { f: 'knife' }) }));
blk('block_low', g({ hip: [0, 0.78, -0.08], rot: [12, -30, 0], spine: [18, 5, 0], L: O([-0.02, 0.88, 0.42], { f: 'knife', dir: [-0.4, -0.8, 0.5], palm: [-0.8, 0.3, 0], pole: [1, 0, -0.3] }), R: chin('R') }), { t: 0.09 });
const parry = (s, g_) => {
  const o = s === 'L' ? 'R' : 'L';
  return m => K(m, [[0, G], [0.06, g({ [s]: O([-0.12 * g_, 1.42, 0.42], { f: 'knife', dir: [-0.5 * g_, 1, 0.3], palm: [g_, 0, 0.4], pole: [0.5 * g_, -1, 0] }) }), 'out'],
    [0.15, g({ hip: [-0.05 * g_, 0.83, 0], spine: [6, 14 + 22 * g_, 0], [s]: O([0.32 * g_, 1.4, 0.38], { f: 'knife', dir: [0.4 * g_, 1, 0.3], palm: [g_, 0, 0.2], pole: [0.5 * g_, -1, 0], via: [0, 0.06, 0.08] }), [o]: chin(o) }), 'jolt'],
    [0.24, g({ hip: [-0.05 * g_, 0.83, 0], spine: [6, 14 + 25 * g_, 0], [s]: O([0.36 * g_, 1.34, 0.34], { f: 'knife', dir: [0.5 * g_, 1, 0.3], palm: [g_, 0, 0] }) })], [m.dur, G]], NOLAG);
};
def('parry_l', parry('L', 1), { fade: 0.05, face: 'focus' });
def('parry_r', parry('R', -1), { fade: 0.05, face: 'focus' });
// Effortless one-handed deflections.
blk('block_one_a', g({ spine: [0, 18, 0], head: [0, 0, 4], L: O([0.3, 1.5, 0.42], { f: 'knife', dir: [0.5, 1, 0.3], palm: [0.1, -0.2, 1], pole: [0.4, -1, 0] }) }, GUARD_ONE), { base: GUARD_ONE, give: 0.3, meta: { face: 'neutral' } });
blk('block_one_b', g({ spine: [2, -5, 0], head: [2, 0, -3], L: O([-0.2, 1.3, 0.42], { f: 'knife', dir: [-0.6, 0.8, 0.3], palm: [-1, 0, 0.3], pole: [0.5, -1, 0.2] }) }, GUARD_ONE), { base: GUARD_ONE, give: 0.3, meta: { face: 'neutral' } });

// ---------------------------------------------------------------- dodges
const dodge = (g_) => m => {
  const s = K(m, [[0, G], [0.14, g({ hip: [0.1 * g_, 0.74, 0], rot: [10, -20, 14 * g_], spine: [14, 10, 14 * g_], ...chinBoth(),
    fL: Air([0.3 + 0.1 * g_, 0.16, 0.1], { pitch: 20 }), fR: Air([-0.3 + 0.1 * g_, 0.14, -0.1], { pitch: 20 }) }), 'out'],
    [0.3, g({ hip: [0.05 * g_, 0.72, 0], spine: [16, 10, 6 * g_], ...chinBoth(), fL: { at: [0.25, 0, 0.2] }, fR: { at: [-0.25, 0, -0.2] } })], [m.dur, G]], NOLAG);
  return s.setTravel([1.3 * g_, 0, 0], u => 1 - (1 - clamp(u / 0.7, 0, 1)) ** 2);
};
function chinBoth() { return { L: chin('L'), R: chin('R') }; }
def('dodge_l', dodge(1), { fade: 0.05, cancel: 0.32 });
def('dodge_r', dodge(-1), { fade: 0.05, cancel: 0.32 });
def('dodge_back', m => K(m, [[0, G], [0.14, g({ hip: [0, 0.86, -0.12], rot: [-6, -30, 0], spine: [-6, 12, 0], ...chinBoth(), fL: Air([0.13, 0.25, 0.3], { pitch: 10 }), fR: Air([-0.18, 0.16, -0.35], { pitch: 30 }) }), 'out'],
  [0.3, g({ hip: [0, 0.74, -0.1], spine: [16, 12, 0], ...chinBoth() })], [m.dur, G]], NOLAG).setTravel([0, 0, -1.3], u => 1 - (1 - clamp(u / 0.7, 0, 1)) ** 2), { fade: 0.05, cancel: 0.32 });
def('duck', m => react(m, g({ hip: [0, 0.56, -0.04], rot: [22, -30, 0], spine: [28, 12, 0], head: [10, 0, 0], ...chinBoth() }), { t: 0.12, hold: 0.15 }), { fade: 0.06 });
def('sway', m => K(m, [[0, G], [0.16, g({ hip: [0, 0.82, -0.2], rot: [-14, -40, 0], spine: [-26, 10, 6], head: [12, 0, 0], L: O([0.2, 1.2, 0.3], { f: 'knife' }), R: O([-0.25, 1.2, 0.05], { f: 'knife' }) }), 'out'],
  [0.32, g({ hip: [0.04, 0.8, -0.18], rot: [-10, -35, 4], spine: [-18, 15, 10], head: [10, 0, 0] })], [m.dur, G]], NOLAG), { fade: 0.06 });

// ---------------------------------------------------------------- knockdowns
const air = (o) => P(DOWN, { look: null, ch: { look: 0 }, ...o });
const flail = { L: H([0.55, 1.6, 0.3], { f: 'open', pole: [1, -0.5, 0] }), R: H([-0.55, 1.5, 0.35], { f: 'open', pole: [-1, -0.5, 0] }) };
const legsUp = (k = 1) => ({ fL: AirP([0.15, 0.3, 0.45 * k], { pitch: 20, pole: [0, 0.5, 1] }), fR: AirP([ -0.15, 0.2, 0.25 * k], { pitch: 30, pole: [0, 0.5, 1] }) });
export const LIE = DOWNED;
const bounce = (base, k = 1) => P(base, { hip: add(base.hip, [0, 0.06 * k, 0]), spine: add(base.spine, [10 * k, 0, 0]), head: add(base.head, [15 * k, 0, 0]) });

// A fall onto the back, from a captured knockback. h: extra height of the arc, land: when the back hits.
// spin: degrees turned in the air. from: first source moment (later starts already airborne).
export function knock(d, o = {}) {
  const land = o.land ?? 0.45 * d, h = o.h || 0, t0 = o.t0 ?? 0.05, hit = 0.28, end = o.end || LIE;
  const after = Math.min(0.83 - hit, (d - land) * 0.9), spin = (o.spin || 0) * DEG, roll = (o.roll || 0) * DEG;
  const z = end.q ? end : solve(end);
  const s = bridge('u2_Hit_Knockback', t0, hit + after, o.start ? solve(o.start) : null, z, {
    dur: d, fps: 60, heading: 0, headingAt: 0.6, turn: 0, mirror: o.mirror ?? 'auto', hands: 'open', smooth: 0.5,
    warp: [[0, t0], ...(o.apex ? [[o.apex / d, 0.15]] : []), [land / d, hit], [1, hit + after]],
    fin: o.fin ?? Math.min(0.1, land * 0.3), soft: o.soft, fout: Math.min(0.4, (d - land) * 0.8),
    edit: q => q.each((p, t) => {
      const u = clamp(t / land, 0, 1);
      p.p[1] += h * 4 * u * (1 - u) + (o.drop || 0) * (1 - u * u);
      if (spin) setL(p, 0, Q.mul(Q.y(spin * (1 - (1 - u) ** 1.5) - spin), lq(p, 0)));
      if (roll) setL(p, 0, Q.mul(lq(p, 0), Q.y(roll * Math.sin(Math.PI * u))));
      if (t > land) hands(p, 'loose');
    }),
  });
  return s;
}
export function fallBack(m, o = {}) {
  const d = m.dur, land = o.land ?? 0.45 * d;
  const s = knock(d, { start: G, ...o, land });
  if (o.travel) s.setTravel([0, 0, -o.travel], u => 1 - (1 - clamp((u * d) / (land + 0.15), 0, 1)) ** 2);
  return s;
}
R_('knockdown', m => fallBack(m, { h: 0.12, land: 0.45, travel: 1.2 }), { end: 'down', noik: 1, thud: 0.45 });
R_('launched', m => fallBack(m, { h: 0.85, land: 0.85, apex: 0.4, travel: 2.6 }), { end: 'down', noik: 1, thud: 0.85 });
// Turned over by a hooking kick. The runtime adds the turn itself (`whirl`, radians), so the body can come to rest askew.
variant('knockdown_spin', m => fallBack(m, { h: 0.18, land: 0.45, roll: -30, mirror: true }), { dur: 1.1, hold: true, face: 'pain', fade: 0.05, end: 'down', noik: 1, thud: 0.45, whirl: -1.3 });
// Hammered straight down: the knees give, the seat hits and the back follows.
{
  const body = o => fly({ ch: { look: 0 }, ...o });
  const hit = g({ hip: [0, 0.72, -0.04], rot: [18, -25, 6], spine: [26, 10, 10], lookW: 0, head: [30, 10, 12], ch: { look: 0 }, sh: [10, 5, 10, 5], ...loose });
  const buckle = body({ hip: [0, 0.48, -0.1], rot: [5, -12, 6], spine: [30, 8, 8], head: [25, 10, 10],
    L: fling('L', [0.35, 1.3, 0.35]), R: fling('R', [0.35, 1.2, 0.3]),
    fL: { at: [0.16, 0, 0.28], yaw: 10, pole: [0.2, 0.6, 1] }, fR: { at: [-0.2, 0, 0.05], yaw: -30, pitch: 30, pole: [-0.3, 0.6, 1] } });
  const seat = body({ hip: [0, 0.17, -0.08], rot: [-35, -5, 4], spine: [25, 5, 5], head: [25, 10, 5],
    L: fling('L', [0.4, 1.15, 0.25]), R: fling('R', [0.4, 1.1, 0.2]),
    fL: Air([0.18, 0.12, 0.5], { pitch: -10, pole: [0.2, 1, 0.3] }), fR: Air([-0.2, 0.12, 0.42], { pitch: 0, pole: [-0.3, 1, 0.3] }) });
  const flat_ = P(LIE, { rot: [-90, 0, 0], spine: [0, 0, 0], head: [5, 10, 0], fL: Air([0.18, 0.25, 0.7], { dir: [0.2, 0.8, 0.6], up: [0, 0.6, -0.8], pole: [0.2, 1, 0] }) });
  variant('knockdown_drop', m => rest(K(m, [[0, G], [0.07, hit, JOLT], [0.2, buckle, 'lin'], [0.32, seat, 'in'], [0.48, flat_, 'in'], [0.6, bounce(LIE, 0.6), 'out'], [0.85, LIE], [m.dur, LIE]],
    { lag: { hip: 0, spine: 0.01, head: 0.03, arm: 0.03 }, stagger: false })), { dur: 1.1, hold: true, face: 'pain', fade: 0.05, end: 'down', noik: 1, thud: 0.4 });
}
// Feet taken out from under: the legs fly up and the back slaps down where the body stood.
{
  const body = o => fly({ ch: { look: 0 }, ...o });
  const swept = body({ hip: [0, 0.78, 0], rot: [-30, -15, -8], spine: [15, 5, 0], head: [20, 0, 0],
    L: fling('L', [0.5, 1.45, 0.25]), R: fling('R', [0.45, 1.3, 0.1]),
    fL: Air([0.0, 0.6, 0.75], { ank: [10, 0, 0], pole: [0, 1, 0.3] }), fR: Air([-0.3, 0.35, 0.55], { ank: [20, 0, 0], pole: [-0.2, 1, 0.5] }) });
  const hung = body({ hip: [0, 0.6, -0.05], rot: [-65, -5, -6], spine: [15, 0, 0], head: [28, 0, 0],
    L: fling('L', [0.55, 1.35, 0.15]), R: fling('R', [0.55, 1.3, 0.1]),
    fL: Air([0.1, 1.05, 0.62], { ank: [10, 0, 0], pole: [0, 1, -0.5] }), fR: Air([-0.2, 0.9, 0.68], { ank: [20, 0, 0], pole: [-0.2, 1, -0.3] }) });
  const slap = P(LIE, { hip: [0, 0.14, 0], rot: [-92, 0, 0], spine: [6, 0, 0], head: [25, 0, 0],
    L: W([0.6, 0.06, -0.15], { pole: [1, 0.3, 0], dir: [1, 0, 0.5], palm: UP }), R: W([-0.6, 0.06, -0.2], { pole: [-1, 0.3, 0], dir: [-1, 0, 0.5], palm: UP }),
    fL: Air([0.16, 0.7, 0.62], { ank: [10, 0, 0], pole: [0.2, 1, -0.6] }), fR: Air([-0.2, 0.55, 0.7], { ank: [20, 0, 0], pole: [-0.2, 1, -0.4] }) });
  variant('knockdown_swept', m => rest(K(m, [[0, G], [0.1, swept, 'out'], [0.24, hung, 'lin'], [0.4, slap, 'in'], [0.52, P(bounce(slap, 0.7), { fL: Air([0.17, 0.35, 0.72], { ank: [20, 0, 0], pole: [0.2, 1, -0.2] }), fR: Air([-0.2, 0.25, 0.65], { ank: [30, 0, 0], pole: [-0.2, 1, 0] }) }), 'out'], [0.85, LIE], [m.dur, LIE]],
    { lag: { hip: 0, spine: 0.01, head: 0.03, arm: 0.03 }, stagger: false })), { dur: 1.1, hold: true, face: 'pain', fade: 0.05, end: 'down', noik: 1, thud: 0.4 });
}

// ---------------------------------------------------------------- deaths
export const DEAD_B = P(DOWN, { head: [-5, 35, 0], ch: { look: 0 }, L: W([0.5, 0.05, -0.45], { pole: [1, 0.2, 0.5], dir: [0.6, 0, -0.8], palm: UP }),
  R: W([-0.38, 0.05, 0.0], { pole: [-1, 0.2, 0], dir: [-0.2, 0, 1], palm: UP }), fR: Air([-0.22, 0.1, 0.8], { dir: [-0.5, 1, 0.4], up: [0, 0.4, -1], pole: [-0.4, 1, 0] }) });
export const DEAD_F = P(PRONE, { ch: { look: 0 } });
const D_ = (name, fn, end, thud) => def(name, fn, { face: 'pain', fade: 0.06, end, noik: 1, phys: 1, thud });
D_('death_back', m => bridge('u1_Death01', 0.05, 1.75, null, solve(DEAD_B), { dur: m.dur, anchor: 1, heading: 0, headingAt: 1.7, smooth: 0.5, warp: [[0, 0.05], [0.43, 1.05], [1, 1.75]], fout: 0.45 }), 'dead_back', 0.6);
// Other ways of going down, so a crowd does not fall in step. These are only chosen for bodies
// combat kills, which stay where they fell, so each may rest as it landed.
const DV = (name, fn, end, thud, o = {}) => variant(name, fn, { dur: 1.4, hold: true, face: 'pain', fade: 0.06, end, noik: 1, phys: 1, thud, ...o });
// The pose a captured fall comes to rest in, laid over the origin.
export function lying(src, t, o = {}) {
  let s = mocap(src); if (o.mirror) s = s.mirror();
  s = s.cut(t, t + 0.1); s.yaw((o.yaw || 0) - bearing(s.f[0])); s.center(0);
  rest(s, { settle: 1 });
  const p = s.f[0]; hands(p, 'relaxed');

  // let the limbs go slack on the floor
  edit(p, e => { for (const k of ['L', 'R']) { const h = e.saved[k].at, sh_ = e.get('upperArm' + k), out = norm([h[0] - sh_[0], 0, h[2] - sh_[2]]); e.reach(k, [sh_[0] + out[0] * 0.5, 0.05, sh_[2] + out[2] * 0.5], null, null, o.slack ?? 0.8); } }, {}); p.c[CH.look] = 0; p.c[CH.plantL] = p.c[CH.plantR] = 0;
  return p;
}
// Legs fold and the body sits down hard before tipping back.
DV('death_back2', m => bridge('c90_18', 0.6, 1.9, null, lying('c90_18', 1.9), { dur: m.dur, anchor: 1, heading: 0, warp: [[0, 0.6], [0.4, 1.07], [1, 1.9]], fout: 0.75, settle: t => smooth((t - 0.5) / 0.2) }), 'dead_back', 0.56);
// Hurled off the feet by a heavy blow.
DV('death_back3', m => knock(m.dur, { start: STAND, end: lying('u2_Hit_Knockback', 0.73, { mirror: true, slack: 0.3 }), land: 0.52, h: 0.05, roll: 20, mirror: true }), 'dead_back', 0.52);
DV('death_back4', m => bridge('u1_Death01', 0.05, 1.75, null, lying('u1_Death01', 1.75, { mirror: true, slack: 0.2 }), { dur: m.dur, anchor: 1, heading: 0, headingAt: 1.7, mirror: true, smooth: 0.5, warp: [[0, 0.05], [0.42, 1.05], [1, 1.75]], fout: 0.45 }), 'dead_back', 0.59);

const slump = (o) => P(STAND, { look: null, lookW: 0, ch: { look: 0 }, ...o });
const limp = (at_, o = {}) => H(at_, { f: 'relaxed', pole: [0.5 * Math.sign(at_[0] || 1), -0.4, -1], ...o });
const trail = (x, z, o = {}) => Air([x, 0.13, z], { pitch: 75, pole: [x, -1, 0.6], toe: -50, ...o });
// Kneeling on both knees, weight gone.
const KNEES = slump({ hip: [0, 0.54, -0.05], rot: [4, 0, 3], spine: [14, 4, 4], head: [28, 10, 8], fit: false, L: limp([0.25, 0.95, 0.12]), R: limp([-0.24, 0.96, 0.16]),
  fL: trail(0.15, -0.45), fR: trail(-0.15, -0.42) });
// Topple forward from the knees (or from standing) and settle face down.
export function topple(t, land, d, o = {}) {
  const span = land - t, rest_ = d - land, side = o.side ?? 1;
  const tip = fly({ hip: [0.03 * side, 0.4, 0.05], rot: [48, 6 * side, 6 * side], spine: [10, 6 * side, 4], head: [10, 25, 5],
    L: limp([0.3, 1.15, 0.35]), R: limp([-0.26, 1.05, 0.25]), fL: trail(0.15, -0.6, { pitch: 85 }), fR: trail(-0.17, -0.55, { pitch: 85 }) });
  const hit = P(DEAD_F, { hip: [0, 0.15, 0], rot: [86, 0, 0], spine: [-6, 0, 0], head: [-5, 45, 0],
    fL: Air([0.16, 0.3, -0.75], { dir: [0.2, -0.2, -1], up: [0, -1, 0.2], pole: [0.2, -1, 0] }), fR: Air([-0.2, 0.22, -0.72], { dir: [-0.4, -0.3, -1], up: [0, -1, 0.3], pole: [-0.6, -0.8, 0.2] }) });
  const give = P(DEAD_F, { hip: [0, 0.17, 0], spine: [-12, 0, 0], head: [-16, 60, 0], fL: Air([0.16, 0.16, -0.8], { dir: [0.3, -0.5, -1], up: [0, -1, 0.5], pole: [0.2, -1, 0] }) });
  return [[t + span * 0.55, tip, 'in'], [land, hit, 'lin'], [land + rest_ * 0.35, give, 'out'], [d, DEAD_F]];
}
export function fallFront(m, o = {}) {
  const d = m.dur, t0 = o.t0 ?? 0, land = o.land ?? d * 0.7, span = land - t0;
  // one knee buckles first, the torso folds over it, then the whole body pitches forward
  const buckle = slump({ hip: [0.03, 0.82, 0.02], rot: [12, 8, 6], spine: [20, 8, 6], head: [22, 12, 6], L: limp([0.28, 1.0, 0.15]), R: limp([-0.22, 1.0, 0.22]),
    fL: { at: [0.14, 0, 0.08] }, fR: { at: [-0.12, 0, -0.12], pitch: 35, pole: [0.4, 0, 1] } });
  const pitch = fly({ hip: [0.02, 0.6, 0.05], rot: [45, 8, 6], spine: [8, 6, 4], head: [5, 20, 5], L: limp([0.32, 1.15, 0.4]), R: limp([-0.28, 1.05, 0.3]),
    fL: Air([0.14, 0.13, -0.5], { pitch: 70, pole: [0.2, -0.8, 1] }), fR: Air([-0.15, 0.14, -0.6], { pitch: 75, pole: [-0.1, -0.8, 1] }) });
  return [[t0 + span * 0.3, buckle, 'out'], [t0 + span * 0.62, pitch, 'in'], ...topple(t0 + span * 0.4, land, d).slice(1)];
}
D_('death_front', m => rest(K(m, [[0, STAND], [0.08, slump({ hip: [0, 0.95, 0.03], rot: [4, -6, 0], spine: [-12, -12, 4], head: [-22, -10, 5], L: limp([0.36, 1.08, -0.05]), R: limp([-0.38, 1.12, -0.12]) }), JOLT], ...fallFront(m, { t0: 0.08, land: 0.8 })], { lag: { hip: 0, spine: 0.02, head: 0.05, arm: 0.04 } })), 'dead_front', 0.8);

// Spun round by the blow: the shoulders lead, the legs tangle, and the body goes down twisting.
{
  const whirl = (yaw, y, o = {}) => slump({ hip: [0, y, 0], rot: [0, yaw, 0], spine: [-6, -30, 0], head: [-10, -35, 0], fit: false,
    L: limp([0.55, 1.4, 0.25], { f: 'open', pole: [0.5, -1, 0] }), R: limp([-0.5, 1.3, 0.3], { f: 'open', pole: [-0.5, -1, 0] }),
    fL: { at: [0.14, 0, 0.05], sp: 'b', yaw: 30, pitch: 25, step: 0 }, fR: { at: [-0.14, 0, -0.05], sp: 'b', yaw: 10, pitch: 25, step: 0 }, ...o });
  D_('death_spin', m => {
    const k = K(m, [[0, STAND],
      [0.08, whirl(-45, 0.95, { rot: [-6, -45, 0], spine: [-12, -35, -6], head: [-15, -45, -10], fL: { at: [0.12, 0, 0], yaw: -10, pitch: 20, step: 0 }, fR: { at: [-0.12, 0, 0], yaw: -30, pitch: 30, step: 0 } }), JOLT],
      [0.28, whirl(-170, 0.9, { rot: [-8, -170, 8], fR: leg([-0.15, 0.22, 0.1]) }), 'lin'],
      [0.45, whirl(-270, 0.8, { rot: [-18, -270, 10], spine: [0, -20, 0], head: [5, -20, 0], fL: leg([0.15, 0.2, 0.15]) }), 'lin'],
      [m.dur, P(DEAD_B, { rot: [-88, -360, 0] })]], NOLAG);
    return splice(k, 0.42, knock(m.dur - 0.42, { start: whirl(-255, 0.82, { rot: [-16, -255, 10], spine: [0, -20, 0], head: [5, -20, 0], fL: leg([0.15, 0.2, 0.15]) }), end: DEAD_B, t0: 0.1, land: 0.42, h: -0.22, spin: -110, fin: 0.15, mirror: false }));
  }, 'dead_back', 0.84);
}
D_('death_knees', m => rest(K(m, [[0, STAND],
  [0.12, slump({ hip: [0, 0.93, -0.03], rot: [8, 0, 0], spine: [18, 5, 0], head: [15, 0, 0], L: H([0.05, 1.15, 0.18], { pole: [1, -0.5, 0] }), R: H([-0.05, 1.2, 0.18], { pole: [-1, -0.5, 0] }) }), JOLT],
  [0.35, slump({ hip: [0.02, 0.78, -0.05], rot: [10, 4, 5], spine: [20, 5, 5], head: [20, 5, 5], L: H([0.12, 1.08, 0.18], { pole: [1, -0.5, 0] }), R: H([-0.06, 1.18, 0.18], { pole: [-1, -0.5, 0] }), fL: { at: [0.14, 0, -0.1], pitch: 30 }, fR: { at: [-0.14, 0, -0.15], pitch: 40 } }), 'in'],
  [0.6, KNEES, 'lin'], [0.72, P(KNEES, { hip: [0, 0.5, -0.07], spine: [22, 4, 6], head: [34, 10, 8] }), 'out'],
  [1.15, P(KNEES, { hip: [0.02, 0.53, -0.02], rot: [14, 4, 5], spine: [18, 6, 6], head: [25, 15, 8] })], ...topple(1.15, 1.6, m.dur)], { lag: { hip: 0, spine: 0.03, head: 0.06, arm: 0.05 } })), 'dead_front', 1.6);

// ---------------------------------------------------------------- getting up
// Captured get-ups: sit up, gather the feet under, push off a hand and rise.
export const getUp = (m, end = STAND) => bridge('c140_09', 1.2, 4.75, solve(DOWNED), solve(end), { dur: m.dur, mirror: 'auto', settle: 1, warp: [[0, 1.2], [0.3, 2.6], [0.72, 4.1], [1, 4.75]], fin: 0.3, fout: 0.5 });
def('get_up', m => getUp(m), { start: 'down', noik: 1, dur: 1.6, alt: { fight: 'get_up_f' } });
// Quicker, straight back into guard.
variant('get_up_f', m => bridge('u2_LayToIdle', 0.15, 1.45, solve(DOWNED), solve(G), { dur: m.dur, mirror: 'auto', settle: 1, smooth: 0.5, hands: 'loose', warp: [[0, 0.15], [0.25, 0.55], [1, 1.45]], fin: 0.2, fout: 0.35 }), { start: 'down', noik: 1, dur: 1.0 });
def('get_up_front', m => bridge('c139_16', 1.65, 3.75, solve(DEAD_F), solve(STAND), { dur: m.dur, mirror: 'auto', settle: 1, warp: [[0, 1.65], [0.7, 3.2], [1, 3.75]], fin: 0.3, fout: 0.5 }), { start: 'dead_front', noik: 1 });
// Kip-up: rock back onto the shoulders, throw the legs out and up, arch through the air and land under the hips.
{
  const palms = z => sym(W([0.2, 0.05, z], { dir: [-0.1, 0, 1], palm: DN, pole: [0.4, 1, -0.4], f: 'flat' }));
  const body = o => fly({ ch: { look: 0 }, ...o });
  const rock = body({ hip: [0, 0.2, -0.1], rot: [-105, 0, 0], spine: [25, 0, 0], head: [25, 0, 0], ...bothLegs([0.14, 0.68, 0.4], { pole: [0.1, 0.8, 1], pitch: 40 }), ...arms([0.3, 1.5, 0.2], { pole: [1, 0, 0], f: 'open' }) });
  const coil = body({ hip: [0, 0.44, -0.25], rot: [-138, 0, 0], spine: [42, 0, 0], head: [30, 0, 0], ...bothLegs([0.15, 0.8, 0.5], { pole: [0.1, 1, 0.3], pitch: 50, via: [0, -0.2, 0.1] }), ...palms(-0.78) });
  const thrust = body({ hip: [0, 0.62, -0.2], rot: [-112, 0, 0], spine: [5, 0, 0], head: [30, 0, 0], ...bothLegs([0.17, 0.2, 0.32], { pole: [0.1, 0.3, 1], pitch: 60 }), ...palms(-0.78) });
  const arch = body({ hip: [0, 0.8, 0.0], rot: [-55, 0, 0], spine: [-25, 0, 0], head: [25, 0, 0], ...legs(Air([0.19, 0.3, 0.12], { pitch: 35, pole: [0.2, 0.4, 1] })), ...arms([0.32, 1.85, 0.25], { pole: [1, 0, 0], f: 'open' }) });
  const touch = g({ hip: [0, 0.8, 0], rot: [-12, -15, 0], spine: [0, 8, 0], lookW: 0.6, L: O([0.3, 1.5, 0.4], { f: 'open' }), R: O([-0.3, 1.45, 0.3], { f: 'open' }), fL: { at: [0.16, 0, 0.22], yaw: -5 }, fR: { at: [-0.2, 0, -0.22], yaw: -50 } });
  const absorb = g({ hip: [0, 0.64, -0.04], rot: [24, -25, 0], spine: [22, 10, 0], L: O([0.25, 1.0, 0.5], { f: 'knife' }), R: O([-0.25, 0.95, 0.35], { f: 'knife' }), fL: touch.fL, fR: touch.fR });
  def('kip_up', m => rest(K(m, [[0, DOWNED], [0.1, rock, 'in'], [0.22, coil, 'out'], [0.31, thrust, 'in'], [0.42, arch, 'lin'], [0.54, touch, 'lin'], [0.64, absorb, 'out'], [m.dur, G]], { lag: { hip: 0, spine: 0, head: 0.02 }, stagger: false })),
    { start: 'down', noik: 1, face: 'effort' });
}
