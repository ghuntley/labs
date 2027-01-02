// Defence, hit reactions, knockdowns and deaths.
import { def, section, P, mir, STAND, GUARD, GUARD_ONE, DOWN, DOWNED, PRONE, KNEEL, O, W, H, Hd, Mv, Air, AirP, UP, DN, FW, BK, LF, RT, K, add, sub, mul, solve, mocap, cutOf, over, env, bump, smooth, clamp, lerp, CH, pos, sk, wp, wq, Q, B, lq, setL, Seq, concat, hold, gen, edit, take, pDown, pProne, pGuard, pStand } from './common.mjs';
import { G, g, fist, palmS, knife, chamber, chin, open, foot, sh, through, settle } from './moves.mjs';
import { BLOCK } from './fight.mjs';
section('react');

const NOLAG = { lag: { hip: 0, spine: 0, head: 0.03 } };
// Snap into a pose, hold briefly, recover.
const react = (m, hit, o = {}) => {
  const base = o.base || G, t = o.t ?? 0.08, keys = [[0, o.start || base], [t, hit, 'snap']];
  const h = t + (o.hold ?? 0.08);
  keys.push([h, o.after || through(o.start || base, hit, 0.1), 'out']);
  if (o.mid) keys.push([o.midT ?? (t + m.dur) / 2 + 0.05, o.mid]);
  else if (m.dur - h > 0.2) keys.push([h + (m.dur - h) * 0.6, settle(hit, o.end || base, 0.75)]);
  keys.push([m.dur, o.end || base]);
  return K(m, keys, { ...NOLAG, ...(o.opt || {}) });
};
const R_ = (name, fn, o = {}) => def(name, fn, { face: 'pain', fade: 0.05, ...o });
const loose = { L: O([0.3, 1.2, 0.25], { f: 'open', pole: [1, -1, 0] }), R: O([-0.3, 1.15, 0.15], { f: 'open', pole: [-1, -1, 0] }) };

// ---------------------------------------------------------------- hits
const HEAD_L = g({ hip: [0.04, 0.84, -0.08], rot: [0, -25, 4], spine: [-6, 35, 10], lookW: 0, head: [-12, 50, 18], ...loose, L: O([0.4, 1.2, 0.1], { f: 'open' }) });
R_('hit_head_l', m => react(m, HEAD_L, { mid: g({ spine: [4, 22, 4], lookW: 0.5, head: [6, 15, 5] }) }), { add: 1 });
R_('hit_head_r', m => react(m, g({ hip: [-0.04, 0.84, -0.08], rot: [0, -48, -4], spine: [-6, -20, -10], lookW: 0, head: [-12, -50, -18], ...loose, R: O([-0.4, 1.2, 0.05], { f: 'open' }) }), { mid: g({ spine: [4, 0, -4], lookW: 0.5, head: [6, -15, -5] }) }), { add: 1 });
export const HIT_FACE = g({ hip: [0, 0.85, -0.12], rot: [-8, -30, 0], spine: [-18, 10, 0], lookW: 0, head: [-35, 8, 5], ...loose });
R_('hit_face', m => react(m, HIT_FACE, { mid: g({ hip: [0, 0.83, -0.06], spine: [10, 12, 0], head: [10, 0, 0] }) }), { add: 1 });
export const HIT_BODY = g({ hip: [0, 0.8, -0.14], rot: [14, -25, 0], spine: [28, 5, 6], lookW: 0.3, head: [10, 0, 0], sh: [6, 12, 6, 12],
  L: O([0.15, 1.05, 0.3], { f: 'loose', pole: [1, -0.5, 0] }), R: O([-0.12, 1.05, 0.25], { f: 'loose', pole: [-1, -0.5, 0] }) });
R_('hit_body', m => react(m, HIT_BODY), { add: 1 });
export const HIT_GUT = g({ hip: [0, 0.74, -0.2], rot: [28, -15, 0], spine: [40, 5, 0], lookW: 0, head: [-5, 0, 0], sh: [8, 15, 8, 15],
  L: H([0.05, 1.1, 0.2], { f: 'claw', pole: [1, -0.5, 0] }), R: H([-0.05, 1.15, 0.22], { f: 'claw', pole: [-1, -0.5, 0] }), fL: { at: [0.14, 0, 0.15] } });
R_('hit_gut', m => react(m, HIT_GUT, { t: 0.1, hold: 0.25, after: g({ spine: [44, 5, 4], hip: [0, 0.72, -0.2] }, HIT_GUT) }));
export const HIT_HEAVY = g({ hip: [0, 0.86, -0.25], rot: [-14, -20, 5], spine: [-25, 25, 8], lookW: 0, head: [-30, 25, 10],
  L: O([0.5, 1.45, 0.2], { f: 'open' }), R: O([-0.5, 1.3, -0.1], { f: 'open' }), fL: Air([0.14, 0.2, 0.3], { pitch: -20 }), fR: { at: [-0.2, 0, -0.45] } });
R_('hit_heavy', m => K(m, [[0, G], [0.09, HIT_HEAVY, 'snap'], [0.3, g({ hip: [0.02, 0.78, -0.25], rot: [8, -30, 0], spine: [15, 15, 0], head: [15, 10, 0], lookW: 0.3, ...loose, fL: { at: [0.15, 0, 0.05] }, fR: { at: [-0.2, 0, -0.5] } })],
  [0.55, g({ hip: [0, 0.82, -0.12], fL: { at: [0.14, 0, 0.2] }, fR: { at: [-0.2, 0, -0.4] } })], [m.dur, G]], NOLAG));
R_('hit_shot', m => react(m, g({ hip: [-0.02, 0.86, -0.08], rot: [-4, -50, -3], spine: [-12, -25, -6], lookW: 0.2, head: [-15, -20, -8], sh: [0, 0, 10, -15],
  L: O([0.3, 1.25, 0.3], { f: 'open' }), R: O([-0.35, 1.1, -0.25], { f: 'open', pole: [-1, 0, -0.5] }) }), { t: 0.06 }), { add: 1 });
R_('stagger', m => {
  const a = (z, x, r, o) => g({ hip: [x, 0.86, z], rot: [-8, -20 + r * 10, r * 6], spine: [-12, r * 20, r * 10], lookW: 0, head: [-15, r * 25, r * 10],
    L: O([0.55, 1.35 + r * 0.15, 0.15], { f: 'open' }), R: O([-0.55, 1.35 - r * 0.15, 0.1], { f: 'open' }), ...o });
  return K(m, [[0, G], [0.1, a(-0.15, 0.03, 1, { fL: Air([0.15, 0.18, 0.25]) }), 'snap'], [0.32, a(-0.3, -0.06, -1, { fL: { at: [0.15, 0, -0.1] }, fR: { at: [-0.2, 0, -0.6] } })],
    [0.55, a(-0.3, 0.05, 0.7, { hip: [0.05, 0.8, -0.3], spine: [12, 10, 6], head: [10, 0, 0], fL: { at: [0.2, 0, -0.2] }, fR: { at: [-0.2, 0, -0.55] } })],
    [0.78, g({ hip: [0, 0.82, -0.15], fL: { at: [0.14, 0, 0.15] }, fR: { at: [-0.2, 0, -0.45] } })], [m.dur, G]], NOLAG);
});
R_('guard_break', m => react(m, g({ hip: [0, 0.86, -0.18], rot: [-10, -15, 0], spine: [-18, 5, 0], lookW: 0.4, head: [-15, 0, 0],
  L: O([0.6, 1.6, 0.05], { f: 'open', pole: [0.5, -1, 0] }), R: O([-0.6, 1.55, 0.0], { f: 'open', pole: [-0.5, -1, 0] }) }), { start: BLOCK, t: 0.1, hold: 0.25, mid: g({ hip: [0, 0.8, -0.12], spine: [15, 10, 0], ...loose }), midT: 0.6 }), { face: 'surprise' });

// ---------------------------------------------------------------- blocks and parries
// A block meets the blow and gives a little under it.
const give = (p, k = 1) => { const s = g({ hip: add(p.hip, [0, -0.025 * k, -0.04 * k]), spine: add(p.spine, [-5 * k, 0, 0]), head: add(p.head, [-5 * k, 0, 0]) }, p); s.L = { ...s.L, at: add(s.L.at, [0, 0, -0.05 * k]) }; return s; };
const blk = (name, pose, o = {}) => def(name, m => K(m, [[0, o.base || G], [0.07, pose, 'snap'], [0.16, o.after || give(pose, o.give), 'out'], [m.dur, o.base || G]], NOLAG), { fade: 0.05, face: 'focus', ...o.meta });
blk('block_high', g({ hip: [0, 0.84, -0.04], spine: [0, 25, 0], head: [8, 0, 0], L: O([0.02, 1.68, 0.32], { f: 'fist', dir: [-1, 0.3, 0.1], palm: [0, -0.3, 1], pole: [1, 0.2, 0.2] }), R: chin('R') }));
blk('block_mid', g({ hip: [0, 0.82, -0.05], spine: [8, 0, 0], L: O([-0.08, 1.38, 0.36], { f: 'knife', dir: [-0.3, 1, 0.2], palm: [-1, 0, 0.3], pole: [0.3, -1, 0.3] }), R: chin('R', { f: 'knife' }) }));
blk('block_low', g({ hip: [0, 0.78, -0.08], rot: [12, -30, 0], spine: [18, 5, 0], L: O([-0.02, 0.82, 0.4], { f: 'knife', dir: [-0.3, -1, 0.3], palm: [-0.5, 0, 1], pole: [1, 0.3, 0] }), R: chin('R') }));
const parry = (s, g_) => {
  const o = s === 'L' ? 'R' : 'L';
  return m => K(m, [[0, G], [0.06, g({ [s]: O([-0.12 * g_, 1.42, 0.42], { f: 'knife', dir: [-0.5 * g_, 1, 0.3], palm: [g_, 0, 0.4], pole: [0.5 * g_, -1, 0] }) }), 'out'],
    [0.15, g({ hip: [-0.05 * g_, 0.83, 0], spine: [6, 14 + 22 * g_, 0], [s]: O([0.32 * g_, 1.4, 0.38], { f: 'knife', dir: [0.4 * g_, 1, 0.3], palm: [g_, 0, 0.2], pole: [0.5 * g_, -1, 0], via: [0, 0.06, 0.08] }), [o]: chin(o) }), 'snap'],
    [0.24, g({ hip: [-0.05 * g_, 0.83, 0], spine: [6, 14 + 25 * g_, 0], [s]: O([0.36 * g_, 1.34, 0.34], { f: 'knife', dir: [0.5 * g_, 1, 0.3], palm: [g_, 0, 0] }) })], [m.dur, G]], NOLAG);
};
def('parry_l', parry('L', 1), { fade: 0.05, face: 'focus' });
def('parry_r', parry('R', -1), { fade: 0.05, face: 'focus' });
// Effortless one-handed deflections.
blk('block_one_a', g({ spine: [0, 18, 0], head: [0, 0, 4], L: O([0.3, 1.5, 0.42], { f: 'knife', dir: [0.5, 1, 0.3], palm: [1, 0, 0.3], pole: [0.4, -1, 0] }) }, GUARD_ONE), { base: GUARD_ONE, give: 0.3, meta: { face: 'neutral' } });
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

// A fall onto the back. h: peak height, keys shaped by o.
export function fallBack(m, o = {}) {
  const d = m.dur, h = o.h ?? 1.0, land = o.land ?? 0.55 * d, end = o.end || LIE;
  const keys = [[0, o.start || G],
    [0.1 * d + 0.02, g({ hip: [0, 0.9, -0.1], rot: [-25, -15, 0], spine: [-15, 10, 0], lookW: 0, head: [10, 0, 0], ...flail, fL: Air([0.14, 0.3, 0.4], { pitch: -10 }), fR: { at: [-0.15, 0, -0.1], pitch: 20 }, ch: { look: 0 } }), 'snap'],
    [land * 0.55, air({ hip: [0, h, -0.1], rot: [-65, -10, 5], spine: [10, 5, 0], head: [20, 0, 0], ...flail, ...legsUp(1) }), 'out'],
    [land, P(end, { rot: [-92, 0, 0], spine: [0, 0, 0], head: [15, 0, 0], ...legsUp(0.8), L: W([0.5, 0.25, -0.3], { f: 'open' }), R: W([-0.5, 0.25, -0.3], { f: 'open' }) }), 'in'],
    [land + (d - land) * 0.35, bounce(end), 'out'], [d, end]];
  const s = K(m, keys, NOLAG);
  if (o.travel) s.setTravel([0, 0, -o.travel], u => 1 - (1 - clamp((u * d) / (land + 0.15), 0, 1)) ** 2);
  return s;
}
R_('knockdown', m => fallBack(m, { h: 0.85, land: 0.55, travel: 1.2 }), { end: 'down', noik: 1 });
R_('launched', m => fallBack(m, { h: 1.7, land: 0.85, travel: 2.6 }), { end: 'down', noik: 1 });

// ---------------------------------------------------------------- deaths
export const DEAD_B = P(DOWN, { head: [-5, 35, 0], ch: { look: 0 }, L: W([0.5, 0.05, -0.45], { pole: [1, 0.2, 0.5], dir: [0.6, 0, -0.8], palm: UP }),
  R: W([-0.38, 0.05, 0.0], { pole: [-1, 0.2, 0], dir: [-0.2, 0, 1], palm: UP }), fR: Air([-0.22, 0.1, 0.8], { dir: [-0.5, 1, 0.4], up: [0, 0.4, -1], pole: [-0.4, 1, 0] }) });
export const DEAD_F = P(PRONE, { ch: { look: 0 } });
const D_ = (name, fn, end) => def(name, fn, { face: 'pain', fade: 0.06, end, noik: 1, phys: 1 });
D_('death_back', m => take('u1_Death01', 0.05, 1.7, { face: false, dur: m.dur, undrift: 1, to: solve(DEAD_B), fout: 0.4, look: 0, hands: 'relaxed' }), 'dead_back');

const slump = (o) => P(STAND, { look: null, ch: { look: 0 }, ...o });
const hang = { L: H([0.25, 0.95, 0.1], { f: 'relaxed' }), R: H([-0.25, 0.95, 0.1], { f: 'relaxed' }) };
export function fallFront(m, o = {}) {
  const d = m.dur, t0 = o.t0 ?? 0, land = o.land ?? d * 0.7;
  const span = land - t0;
  return [[t0 + span * 0.25, slump({ hip: [0, 0.9, 0.02], rot: [8, 0, 4], spine: [15, 5, 5], head: [20, 10, 0], ...hang, fL: { at: [0.13, 0, 0.1] }, fR: { at: [-0.13, 0, -0.1], pitch: 20 } }), 'out'],
    [t0 + span * 0.6, slump({ hip: [0, 0.6, 0.1], rot: [40, 0, 5], spine: [15, 0, 0], head: [10, 20, 0], fit: false, L: H([0.3, 1.1, 0.35]), R: H([-0.3, 1.05, 0.3]), fL: Air([0.14, 0.12, -0.35], { pitch: 60 }), fR: Air([-0.14, 0.12, -0.45], { pitch: 60 }) }), 'in'],
    [land, P(DEAD_F, { rot: [84, 0, 0], spine: [-8, 0, 0] }), 'in'], [land + (d - land) * 0.4, P(DEAD_F, { hip: [0, 0.17, 0], spine: [-12, 0, 0] }), 'out'], [d, DEAD_F]];
}
D_('death_front', m => K(m, [[0, STAND], [0.1, slump({ hip: [0, 0.95, 0.05], rot: [6, 0, 0], spine: [-10, 10, 0], head: [-20, 0, 0], L: H([0.4, 1.1, -0.1]), R: H([-0.4, 1.1, -0.1]) }), 'snap'], ...fallFront(m, { t0: 0.1, land: 0.95 })], NOLAG), 'dead_front');
D_('death_spin', m => K(m, [[0, STAND],
  [0.12, slump({ hip: [0, 0.95, -0.05], rot: [-5, -60, 0], spine: [-10, -30, 0], head: [-15, -30, 0], L: H([0.6, 1.5, 0.2], { f: 'open' }), R: H([-0.5, 1.3, -0.2], { f: 'open' }), fL: Air([0.15, 0.15, 0.1]), fR: { at: [-0.12, 0, 0], yaw: -60, pitch: 30 } }), 'snap'],
  [0.45, slump({ hip: [0, 0.8, -0.1], rot: [-15, -200, 10], spine: [-5, -20, 0], head: [10, -20, 0], fit: false, L: H([0.55, 1.3, 0.2]), R: H([-0.55, 1.3, 0.1]), fL: AirP([0.15, 0.25, 0.1], { pitch: 30 }), fR: AirP([-0.15, 0.2, -0.1], { pitch: 30 }) }), 'lin'],
  [0.75, slump({ hip: [0, 0.5, -0.05], rot: [-55, -330, 10], spine: [10, 0, 0], head: [20, 0, 0], fit: false, ...flail, ...legsUp(0.6) }), 'lin'],
  [0.98, P(DEAD_B, { rot: [-90, -360, 0], ...legsUp(0.5) }), 'in'], [1.15, P(bounce(DEAD_B), { rot: [-88, -360, 0] }), 'out'], [m.dur, P(DEAD_B, { rot: [-88, -360, 0] })]], NOLAG), 'dead_back');
const KNEES = slump({ hip: [0, 0.55, 0], rot: [0, 0, 0], spine: [10, 0, 0], head: [25, 0, 8], ...hang, fit: false,
  fL: Air([0.14, 0.1, -0.4], { pitch: 80, pole: [0, -0.3, 1] }), fR: Air([-0.14, 0.1, -0.4], { pitch: 80, pole: [0, -0.3, 1] }) });
D_('death_knees', m => K(m, [[0, STAND], [0.15, slump({ hip: [0, 0.93, 0], spine: [15, 0, 0], head: [15, 0, 0], L: H([0.05, 1.15, 0.18], { pole: [1, -0.5, 0] }), R: H([-0.05, 1.2, 0.18], { pole: [-1, -0.5, 0] }) }), 'snap'],
  [0.6, KNEES, 'in'], [0.75, P(KNEES, { hip: [0, 0.52, 0], spine: [18, 0, 0] }), 'out'], [1.15, P(KNEES, { hip: [0, 0.55, 0.02], rot: [10, 0, 3], spine: [20, 0, 5], head: [30, 10, 8] })],
  [1.6, P(DEAD_F, { rot: [84, 0, 0], spine: [-8, 0, 0] }), 'in'], [1.75, P(DEAD_F, { hip: [0, 0.16, 0], spine: [-10, 0, 0] }), 'out'], [m.dur, DEAD_F]], NOLAG), 'dead_front');

// ---------------------------------------------------------------- getting up
const SITUP = P(DOWNED, { hip: [0, 0.16, -0.05], rot: [-20, 0, 0], spine: [30, 0, 0], head: [0, 0, 0], L: W([0.25, 0.06, -0.3], { pole: [0.5, 0, -1], dir: FW, palm: DN }), R: W([-0.25, 0.06, -0.3], { pole: [-0.5, 0, -1], dir: FW, palm: DN }),
  fL: { at: [0.15, 0, 0.4] }, fR: { at: [-0.15, 0, 0.35] } });
const RISE = P(STAND, { hip: [0, 0.5, 0.05], rot: [30, -15, 0], spine: [20, 10, 0], look: [0, 1, 3], L: W([0.2, 0.5, 0.35]), R: W([-0.25, 0.3, 0.2]), fL: { at: [0.16, 0, 0.3] }, fR: { at: [-0.16, 0, -0.15], pitch: 40 } });
export const getUp = (m, end = STAND) => K(m, [[0, DOWNED], [m.dur * 0.3, SITUP], [m.dur * 0.62, RISE], [m.dur, end]]);
def('get_up', m => getUp(m), { start: 'down', noik: 1, dur: 1.6 });
const FOURS = P(PRONE, { hip: [0, 0.5, -0.1], rot: [75, 0, 0], spine: [5, 0, 0], head: [-30, 0, 0], L: W([0.22, 0.06, 0.4], { dir: FW, palm: DN, pole: [0.5, 0, -1], f: 'flat' }), R: W([-0.22, 0.06, 0.4], { dir: FW, palm: DN, pole: [-0.5, 0, -1], f: 'flat' }),
  fL: Air([0.14, 0.1, -0.5], { pitch: 80, pole: [0, -1, 0.5] }), fR: Air([-0.14, 0.1, -0.5], { pitch: 80, pole: [0, -1, 0.5] }) });
def('get_up_front', m => K(m, [[0, DEAD_F], [0.5, FOURS], [1.0, P(RISE, { hip: [0, 0.52, -0.05], fL: { at: [0.16, 0, 0.25] }, fR: { at: [-0.16, 0, -0.3], pitch: 50 } })], [m.dur, STAND]]), { start: 'dead_front', noik: 1 });
// Kip-up: rock back, throw the legs and spring to the feet.
const KIP0 = P(DOWN, { hip: [0, 0.3, -0.2], rot: [-125, 0, 0], spine: [30, 0, 0], head: [20, 0, 0], ch: { look: 0 },
  L: W([0.22, 0.08, -0.5], { dir: [0, 0, 1], palm: DN, pole: [0.3, 1, 0], f: 'flat' }), R: W([-0.22, 0.08, -0.5], { dir: [0, 0, 1], palm: DN, pole: [-0.3, 1, 0], f: 'flat' }),
  fL: Air([0.15, 0.75, -0.45], { pitch: -60, pole: [0, 1, 0.5] }), fR: Air([-0.15, 0.75, -0.45], { pitch: -60, pole: [0, 1, 0.5] }) });
def('kip_up', m => K(m, [[0, DOWNED], [0.25, KIP0, 'out'],
  [0.42, P(KIP0, { hip: [0, 0.75, -0.05], rot: [-70, 0, 0], spine: [-25, 0, 0], head: [-10, 0, 0], L: H([0.3, 1.8, 0.1], { f: 'open' }), R: H([-0.3, 1.8, 0.1], { f: 'open' }), fL: Air([0.18, 0.6, 0.6], { pole: [0, 1, 0] }), fR: Air([-0.18, 0.6, 0.6], { pole: [0, 1, 0] }) }), 'hit'],
  [0.62, g({ hip: [0, 0.68, 0], rot: [20, -20, 0], spine: [20, 10, 0] }), 'in'], [m.dur, G]], NOLAG), { start: 'down', noik: 1, face: 'effort' });
