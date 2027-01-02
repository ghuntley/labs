// One-shot acting: conversational gestures, handling objects, transitions and physical beats.
import { def, variant, section, P, mir, STAND, GUARD, GUARD_B, DOWN, DOWNED, PRONE, CROUCH, O, W, H, Hd, Mv, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  K, anim, add, sub, mul, mix, solve, mocap, take, live, S, env, bump, smooth, clamp, lerp, gen, concat, hold, sym, legs, mx, xf, fwd, at, jit, over, life, texture, built, Q, B, CH,
  nudge, breathe, planted, gest, keep, moved, hand, pairH, grab, specFrom, spaceAt, add4, HAND_POSES, cutOf, busiest, pos, Seq, CLIPS, bridge, rest, join } from './common.mjs';
import { G, g, fist, palmS, chin, pushF, kickF, strike, NOLAG, RIGID, arm, leg, arms, bothLegs, fly } from './moves.mjs';
import { topple } from './react.mjs';
import { convulse } from './stunts.mjs';
import * as Bd from './body.mjs';
const { st, cR, cL, c2, hR, hL, h2, wR, wL, w2, gR, gL, g2, feet, NOLOOK, seat: sit, SEAT, BED } = Bd;
section('gesture');

const SOFT = { lag: { hip: -0.05, spine: -0.03, head: -0.04, arm: 0 } };
const ONE = { mask: 'sideR', flip: 1 };          // right-arm gesture, mirrored when the prop is in the left hand
const ADD = { add: 2, mask: 'upperFull' };
const TEXS = [B.spine, B.chest, B.upperChest, B.neck, B.head];
const tex = (s, k = 0.6, src = 'rm_idle_neutral_02', bones = TEXS) => texture(s, mocap(src).cut(3, 3 + s.dur + 0.1), k, bones);
// Gesture out and back, with a hold point for callers that pass hold:true.
function G1(name, pose, o = {}) {
  const d = o.meta?.dur || CLIPS[name].dur, tin = o.in ?? d * 0.3, tout = o.out ?? d * 0.7;
  (o.hidden ? variant : def)(name, m => {
    const s = gest(m, o.base || STAND, typeof pose === 'function' ? pose(m) : pose, { ...o, in: tin, out: tout, e: o.e || 'io', opt: { ...SOFT, ...(o.opt || {}) } });
    o.fn?.(s, m); return s;
  }, { holdAt: +tout.toFixed(2), fade: 0.2, ...(o.meta || {}) });
}
const G2 = (name, keys, meta = {}, o = {}) => (o.hidden ? variant : def)(name, m => { const s = K(m, typeof keys === 'function' ? keys(m) : keys, { ...SOFT, ...(o.opt || {}) }); o.fn?.(s, m); return s; }, { fade: 0.2, ...meta });
// Procedural one-shot over a base spec.
const proc = (m, base, fn, fps = 30) => gen(m.dur, (t, u) => { const s = structuredClone(base); fn(s, t, u); return solve(s); }, fps);
const chew = (s, a, b, k = 0.25, f = 12) => s.each((p, t) => { if (t > a && t < b) p.c[CH.mouth] = Math.max(p.c[CH.mouth], k * Math.max(0, Math.sin((t - a) * f)) * env(t, a, a + 0.1, b - 0.15, b)); });

// ================================================================ head and torso
const NB0 = st({ look: null, lookW: 0 });
def('nod', m => proc(m, NB0, (s, t, u) => {
  const a = bump(t, 0.02, 0.42) + 0.6 * bump(t, 0.36, 0.74);
  s.head = [20 * a - 2 * bump(t, 0, 0.1), 0, 0]; s.spine = [3 * a, 0, 0];
}), ADD);
def('shake_head', m => proc(m, NB0, (s, t, u) => {
  const e = env(t, 0, 0.15, 0.6, 1.0), a = Math.sin(t * Math.PI * 2 * 2.2) * e;
  s.head = [5 * e, 26 * a, 3 * a]; s.spine = [0, 4 * a, 0];
}), ADD);
def('sigh', m => proc(m, NB0, (s, t, u) => {
  const inn = env(t, 0, 0.45, 0.5, 0.9), out = env(t, 0.6, 1.0, 1.1, 1.5);
  s.spine = [-6 * inn + 8 * out, 0, 0]; s.head = [-8 * inn + 14 * out, 0, 3 * out]; s.sh = [10 * inn - 5 * out, -4 * inn + 6 * out, 10 * inn - 5 * out, -4 * inn + 6 * out];
  s.ch = { mouth: 0.3 * env(t, 0.55, 0.7, 0.9, 1.1), face: 0.6 * env(t, 0.4, 0.8, 1.1, 1.5) };
}), { ...ADD, face: 'sad' });
def('gasp', m => proc(m, NB0, (s, t, u) => {
  const e = (1 - (1 - clamp(t / 0.15, 0, 1)) ** 3) * (1 - smooth((t - 0.5) / 0.5));
  s.spine = [-9 * e, 0, 0]; s.head = [-10 * e, 0, 0]; s.sh = [12 * e, -5 * e, 12 * e, -5 * e];
  nudge(s.L, [0.05 * e, 0.04 * e, 0.04 * e]); nudge(s.R, [-0.05 * e, 0.04 * e, 0.04 * e]);
  s.ch = { mouth: 0.7 * e, face: e };
}), { ...ADD, face: 'surprise' });
def('laugh', m => proc(m, NB0, (s, t, u) => {
  const e = env(t, 0, 0.2, 1.2, 1.8), back = env(t, 0, 0.3, 0.6, 1.1), ha = Math.max(0, Math.sin(t * Math.PI * 2 * 4.5)) * e;
  s.spine = [-10 * back + 10 * env(t, 0.7, 1.1, 1.3, 1.8) + 3 * ha, 0, 2 * e]; s.head = [-16 * back + 8 * env(t, 0.8, 1.2, 1.3, 1.8) + 4 * ha, 4 * e, 4 * e];
  s.sh = [8 * ha, 0, 8 * ha, 0];
  s.ch = { mouth: 0.25 * e + 0.4 * ha, face: e };
}), { ...ADD, face: 'smile' });
def('look_around', m => {
  const L = (yaw, p = 0) => st({ spine: [p * 0.2, yaw * 0.35, 0], head: [p, yaw * 0.65, 0], sh: [0, 0, 0, 0] }, NB0);
  return K(m, [[0, NB0], [0.5, L(70)], [0.85, L(75, 6)], [1.5, L(-70, -4)], [1.9, L(-72, 4)], [m.dur, NB0]], { lag: { spine: 0.06, head: 0, hip: 0 } });
}, ADD);

// ================================================================ conversational
G1('shrug', st({ spine: [-3, 0, 2], head: [-3, 0, 12], sh: [16, 0, 16, 0], ...c2([-0.4, 1.12, 0.26], { dir: [-0.5, 0.1, 1], palm: [0.2, 1, 0], f: 'open', pole: [-0.4, -1, -0.5] }) }),
  { in: 0.3, out: 0.75, e: 'back', meta: { face: 'smirk' } });
G1('point', st({ spine: [2, 10, 0], R: cR([-0.16, 1.44, 0.52], { dir: [0.1, 0.05, 1], palm: [0.8, -0.6, 0], f: 'point', pole: [-0.6, -1, 0] }) }),
  { in: 0.28, out: 0.85, e: 'out', meta: { ...ONE, aimArm: 1 } });
{
  const w = (x, o = {}) => st({ spine: [0, 4, -2], R: cR([-0.42 + x, 1.72, 0.12], { dir: [x * 3, 1, 0.1], palm: FW, f: 'open', pole: [-1, -0.7, 0] }), ...o });
  G2('wave', [[0, STAND], [0.3, w(0), 'out'], [0.48, w(0.08)], [0.66, w(-0.08)], [0.84, w(0.08)], [1.02, w(-0.04)], [1.4, STAND]], { ...ONE, face: 'smile', holdAt: 0.3 });
}
{
  const b = (curl, o = {}) => st({ spine: [2, 6, 0], head: [-4, 0, 4], R: cR([-0.2, 1.28 + curl * 0.04, 0.42 - curl * 0.08], { dir: [0.1, 0.3 + curl * 0.9, 1 - curl * 0.6], palm: [0, 1 - curl * 0.6, -0.3 - curl * 0.9], f: curl ? 'beckon' : 'flat', pole: [-0.5, -1, -0.2] }), ...o });
  G2('beckon', [[0, STAND], [0.28, b(0), 'out'], [0.45, b(1)], [0.62, b(0)], [0.8, b(1)], [0.92, b(0.6)], [1.2, STAND]], { ...ONE, holdAt: 0.8 });
}
// The kung fu beckon: right arm out, palm up, four fingers curl twice.
{
  const mk = (base, { y = 1.3, ...o } = {}) => (curl, x = {}) => P(base, { rot: [2, 10, 0], spine: [2, 18, 0], look: [0, 1.6, 4], lookW: 1, head: [4, 0, 0], ...o,
    R: O([-0.12, y + curl * 0.02, 0.5 - curl * 0.03], { dir: [0.15, 0.25 + curl * 0.55, 1], palm: [0, 1, -0.25 - curl * 0.55], f: curl ? 'beckon' : 'flat', pole: [-0.5, -1, 0] }), ...x });
  const keys = (base, c) => [[0, base], [0.3, c(0), 'out'], [0.45, c(0)], [0.6, c(1), 'in'], [0.78, c(0)], [0.93, c(1), 'in'], [1.1, c(1)], [1.4, base]];
  const stand = mk(STAND, { y: 1.34, L: cL([-0.24, 1.0, 0.08], { f: 'loose' }) });
  G2('come_on', keys(STAND, stand), { face: 'smirk', holdAt: 1.1, alt: { fight: 'come_on_f' } });
  const fight = mk(G, { rot: [2, -10, 0], spine: [4, 35, 0], hip: [0, 0.87, 0.04], L: cL([-0.22, 1.08, 0.1], { f: 'fist', dir: FW, palm: UP, pole: [-0.5, -0.5, -1] }) });
  G2('come_on_f', keys(G, fight), { dur: 1.4, upper: true, face: 'smirk', holdAt: 1.1 }, { hidden: 1 });
  // Urging someone on.
  const ch = (k) => st({ spine: [8 - 10 * k, 0, 0], head: [-6 * k, 0, 0], R: cR([-0.25, 1.3 + 0.3 * k, 0.3 - 0.1 * k], { dir: [0.1, 1, 0.2], palm: LF, f: 'fist', pole: [-0.5, -1, 0] }), ch: { mouth: 0.5 * k } });
  G2('cheer', [[0, STAND], [0.25, ch(0), 'out'], [0.45, ch(1), 'back'], [0.65, ch(0.3)], [0.85, ch(1), 'back'], [1.4, STAND]], { dur: 1.4, upper: true, ...ONE, face: 'smile' });
}
G1('facepalm', st({ spine: [10, 0, 0], ...NOLOOK, head: [22, 0, 4], R: hR([-0.04, 1.6, 0.17], { dir: [0.3, 1, -0.15], palm: [0.1, -0.1, -1], f: 'cup', pole: [-0.4, -1, 0.4] }) }),
  { in: 0.4, out: 1.1, mid: [[0.75, st({ spine: [12, 0, 0], ...NOLOOK, head: [24, -8, 4], R: hR([-0.04, 1.6, 0.17], { dir: [0.3, 1, -0.15], palm: [0.1, -0.1, -1], f: 'cup', pole: [-0.4, -1, 0.4] }) })]], meta: { ...ONE, face: 'disgust' } });
{
  const lk = (palm, o = {}) => st({ spine: [8, 0, 0], look: [0, 1.2, 0.4], lookW: 1, ch: { look: 0 }, ...c2([-0.15, 1.24, 0.36], { dir: [0.2, 0.7, 0.7], palm, f: 'open', pole: [-0.6, -1, -0.3] }), ...o });
  G2('look_hands', [[0, STAND], [0.5, lk([0.3, 0.6, -0.7])], [1.0, lk([0.4, 0.6, -0.7], { head: [0, 0, 6] })], [1.5, lk([-0.2, -0.6, 0.7], { head: [0, 0, -5] })], [2.0, lk([-0.3, -0.6, 0.7], { head: [4, 0, -3] })], [2.5, STAND]], { face: 'awe', holdAt: 2.0 });
}

// ================================================================ to the mouth and face
{
  // A glass stands along the thumb side. The runtime fits the rim of whatever is held to the lips (anim/props.js).
  const low = Bd.vessel([-0.16, 1.18, 0.3], UP, [0.4, 0, 1], { sp: 'c', f: 'glass' });
  const d = (R, o = {}) => st({ R, ...o });
  const sip = (tilt, pole) => {
    const a = tilt * Math.PI / 180, u = [0.22, Math.cos(a), -Math.sin(a)].map(v => v / Math.hypot(0.22, 1));
    const at = [0, 1, 2].map(i => Bd.MOUTH[i] - u[i] * 0.05 + [-0.015, Math.sin(a) * 0.036 - 0.006, 0.008 + Math.cos(a) * 0.036][i]);
    return Bd.vessel(at, u, [0.5, 0.85, 0.3], { sp: 'h', psp: 'c', pole, f: 'glass' });
  };
  const back = k => ({ head: [-16 * k, 0, 0], spine: [-4 * k, 0, 0], lookW: 0.3, ch: { look: 0 } });
  G2('drink', [[0, d(low)], [0.12, d(low)], [0.6, d(sip(39, [-0.6, -1, 0.1]), { head: [0, 0, 0], ch: { look: 0.2 } })], [0.95, d(sip(53, [-0.75, -0.8, 0.1]), back(0.8))],
    [1.3, d(sip(66, [-0.85, -0.7, 0.1]), back(1.15))], [1.75, d(low, { head: [4, 0, 0] })], [2.0, d(low)]], { ...ONE, events: [[1.0, 'gulp']], holdAt: 1.3, sip: [0.3, 0.6, 1.3, 1.65] });
}
{
  const low = gR([-0.12, 1.2, 0.3], { sp: 'c', dir: [0.5, 0.2, 0.8], palm: [0.6, 0.6, -0.4], f: 'pinch' });
  const bite = hR([-0.03, 1.6, 0.2], { grip: 1, dir: [0.4, 0.5, -0.75], palm: [0.5, 0.5, 0.6], f: 'pinch', pole: [-0.6, -1, 0.1] });
  G2('eat', [[0, st({ R: low })], [0.15, st({ R: low })], [0.55, st({ R: bite, head: [8, 0, 0], spine: [5, 0, 0], ch: { mouth: 0.6, look: 0.3 } })], [0.7, st({ R: bite, head: [6, 0, 0], spine: [5, 0, 0], ch: { mouth: 0, look: 0.3 } })],
    [1.1, st({ R: low })], [1.8, st({ R: low })]], { ...ONE, events: [[0.65, 'bite']] }, { fn: s => chew(s, 0.75, 1.75) });
}
{
  const pill = hR([-0.03, 1.6, 0.2], { grip: 1, dir: [0.4, 0.5, -0.75], palm: [0.6, 0.4, 0.6], f: 'pinch', pole: [-0.6, -1, 0.1] });
  G2('swallow', [[0, STAND], [0.32, st({ R: pill, head: [-6, 0, 0], ch: { mouth: 0.6, look: 0.2 } })], [0.42, st({ R: moved(pill, [0, 0, -0.02]), head: [-10, 0, 0], ch: { mouth: 0.3, look: 0.2 } })],
    [0.65, st({ R: cR([-0.2, 1.25, 0.25], { f: 'relaxed' }), head: [-16, 0, 0], lookW: 0.3, spine: [-3, 0, 0], ch: { look: 0.2 } })], [0.8, st({ R: cR([-0.22, 1.15, 0.2]), head: [6, 0, 0], sh: [4, 0, 4, 0] })], [1.2, STAND]],
  { ...ONE, keepHands: 1, events: [[0.4, 'take'], [0.65, 'gulp']] });
}
{
  // Both hands at the temples.
  const gl = (dz = 0, dy = 0) => h2([-0.1, 1.66 + dy, 0.14 + dz], { grip: 1, dir: [0.3, 0.6, -0.7], palm: [1, 0, 0.3], f: 'pinch', pole: [-0.7, -1, 0.2] });
  const low = c2([-0.1, 1.25, 0.28], { grip: 1, dir: [0.4, 0.5, 0.7], palm: [1, 0, 0], f: 'pinch', pole: [-0.6, -1, -0.2] });
  G2('glasses_on', [[0, STAND], [0.22, st({ ...low, head: [8, 0, 0] })], [0.48, st({ ...gl(0.06, 0.02), head: [6, 0, 0], ch: { look: 0.3 } })], [0.6, st({ ...gl(0, 0), head: [4, 0, 0], ch: { look: 0.3 } })], [0.7, st({ ...gl(0, 0), ch: { look: 0.5 } })], [1.0, STAND]],
    { keepHands: 1, events: [[0.6, 'on']] });
  G2('glasses_off', [[0, STAND], [0.38, st({ ...gl(0, 0), head: [4, 0, 0], ch: { look: 0.4 } })], [0.55, st({ ...gl(0, 0), head: [6, 0, 0], ch: { look: 0.4 } })], [0.68, st({ ...gl(0.1, -0.02), head: [2, 0, 0], ch: { look: 0.6 } })], [0.85, st(low)], [1.0, STAND]],
    { keepHands: 1, events: [[0.6, 'off']] });
}
{
  const ear = (k = 0) => st({ head: [6, -6, -8], spine: [0, 0, -2], R: hR([-0.11 + 0.01 * k, 1.66, 0.04], { grip: 1, dir: [0.3, 0.8, -0.5], palm: [1, 0, 0.3], f: 'two', pole: [-0.6, -1, 0.3] }), ch: { look: 0.5 } });
  G1('earpiece', ear(0), { in: 0.3, out: 0.9, mid: [[0.45, ear(1)]], meta: { ...ONE, face: 'focus', events: [[0.4, 'touch']] } });
}
{
  // Back of the right hand drawn across the mouth.
  const w = (x, o = {}) => st({ head: [8, -8, 0], spine: [5, 0, 0], R: hR([x, 1.6, 0.17], { grip: 1, dir: [1, 0.25, -0.1], palm: [0, -0.2, 1], f: 'loose', pole: [-1, -0.3, 0.5] }), ch: { look: 0.3 }, ...o });
  G2('wipe_blood', [[0, STAND], [0.3, w(0.06)], [0.65, w(-0.1, { head: [10, 6, 0] })], [0.9, st({ head: [18, -10, 0], R: cR([-0.14, 1.3, 0.3], { dir: [0.5, 0.5, 0.6], palm: [0.3, -0.6, 0.6], f: 'loose' }), ch: { look: 0 } })], [1.2, STAND]], { ...ONE, face: 'angry' });
}
// Fist in palm, then a bow.
{
  const sal = (bow, o = {}) => st({ hip: [0, 0.96, -0.04 * bow], rot: [18 * bow, 0, 0], spine: [22 * bow, 0, 0], lookW: 0.8 - 0.5 * bow, head: [8 * bow, 0, 0], ch: { look: 1 - 0.8 * bow },
    R: cR([-0.08, 1.36, 0.3], { dir: LF, palm: DN, f: 'fist', pole: [-1, -0.4, 0] }), L: cL([-0.02, 1.3, 0.31], { dir: [0.1, 1, 0], palm: LF, f: 'knife', pole: [-1, -0.5, 0] }), ...o });
  G2('salute_bow', [[0, STAND], [0.35, sal(0), 'out'], [0.5, sal(0)], [0.85, sal(1)], [1.05, sal(1)], [1.35, sal(0)], [1.6, STAND]], { face: 'focus', holdAt: 1.0, mask: 'upperFull' });
}

// ================================================================ handling
{
  const reachP = (z, f, o = {}) => st({ spine: [10, 10, 0], rot: [4, 4, 0], look: [-0.1, 1.05, 0.6], lookW: 0.8, ch: { look: 0.3 }, R: gR([-0.1, 1.08, z], { dir: [0.15, -0.2, 1], palm: [0.5, -0.8, 0], f }), ...o });
  G2('interact', [[0, STAND], [0.35, reachP(0.5, 'open'), 'out'], [0.45, reachP(0.52, 'grip')], [0.62, reachP(0.5, 'grip', { R: gR([-0.1, 1.1, 0.5], { dir: [0.15, -0.2, 1], palm: [1, -0.2, 0] }) })], [1.0, STAND]],
    { ...ONE, upper: true, events: [[0.45, 'touch']], holdAt: 0.6 });
}
{
  const low = (f, y = 0.1) => st({ hip: [0, 0.46, -0.1], rot: [44, 10, 0], spine: [32, 12, -8], look: [-0.15, 0, 0.5], lookW: 1, ch: { look: 0 },
    R: gR([-0.15, y, 0.45], { dir: [0.1, -1, 0.4], palm: [0.6, -0.3, -0.6], f, pole: [-1, 0.2, -0.5] }), L: wL([-0.2, 0.55, 0.25], { dir: [0, -0.5, 1], palm: DN }),
    fL: { at: [0.18, 0, 0.15], yaw: 15, pole: [0.5, 0.2, 1] }, fR: { at: [-0.18, 0, -0.12], yaw: -20, pitch: 35, pole: [-0.5, 0.2, 1] } });
  G2('pickup', [[0, STAND], [0.5, low('open', 0.12)], [0.6, low('grip', 0.1)], [0.95, st({ spine: [8, 0, 0], R: gR([-0.2, 1.0, 0.25], { sp: 'c', dir: [0.2, -0.3, 1] }) })], [1.2, STAND]],
    { events: [[0.6, 'take']], upper: false }, { opt: NOLAG });
}
{
  const r = (z, f = 'open') => st({ spine: [6, 14, 0], rot: [3, 6, 0], R: wR([-0.14, 1.4, z], { dir: [0.1, 0.1, 1], palm: [0.7, -0.7, 0], f, pole: [-0.6, -1, 0] }) });
  G1('reach', r(0.56), { in: 0.5, out: 0.8, e: 'out', mid: [[0.65, r(0.6, 'flat')]], meta: { ...ONE, upper: true, events: [[0.6, 'touch']] } });
}
{
  const p = (z, f = 'point') => st({ spine: [5, 10, 0], R: wR([-0.14, 1.25, z], { dir: [0.1, 0.1, 1], palm: [0.6, -0.8, 0], f, pole: [-0.6, -1, 0] }) });
  G2('press', [[0, STAND], [0.25, p(0.42), 'out'], [0.33, p(0.5), 'in'], [0.42, p(0.46)], [0.7, STAND]], { ...ONE, upper: true, events: [[0.33, 'press']], fade: 0.12 });
}
{
  const d = (x, z, tw, o = {}) => st({ spine: [8, 10, 0], rot: [4, 5, 0], R: gR([x, 1.02, z], { dir: [0.2, -0.1, 1], palm: [tw, -1, 0], pole: [-0.8, -0.8, -0.3] }), ...o });
  G2('open_door', [[0, STAND], [0.35, d(-0.15, 0.5, 0.2), 'out'], [0.5, d(-0.15, 0.5, 1.2)],
    [0.85, d(-0.25, 0.62, 1.2, { hip: [0, 0.94, 0.1], rot: [8, 8, 0], spine: [10, 14, 0], fR: { at: [-0.13, 0, 0.3] } })], [1.2, STAND]], { events: [[0.45, 'grab'], [0.6, 'open']] });
}
{
  const wind = st({ hip: [0, 0.95, 0.0], rot: [-6, 0, 0], spine: [10, 0, 0], fR: kickF([-0.1, 0.62, 0.25], { dir: [0, 0.3, 1], up: [0, 1, -0.3] }), fL: { at: [0.13, 0, 0.05] }, ...c2([-0.3, 1.2, 0.2], { f: 'fist' }) });
  const hit = st({ hip: [0, 0.93, 0.12], rot: [-16, 0, 0], spine: [14, 0, 0], fR: pushF([-0.05, 0.95, 0.95]), fL: { at: [0.13, 0, 0.05] }, L: cL([-0.3, 1.3, 0.25], { f: 'fist' }), R: cR([-0.4, 1.1, -0.1], { f: 'fist' }) });
  def('kick_door', m => strike(m, { base: STAND, wind, windT: 0.2, hit, hold: 0.08, mid: wind, midT: 0.6 }), { limb: 'footR', face: 'effort' });
}
// Phone.
{
  const pocket = gR([-0.2, 1.0, 0.12], { sp: 'c', dir: [0.2, -0.6, 0.8], f: 'phone' });
  const glance = st({ R: gR([-0.12, 1.25, 0.32], { sp: 'c', dir: [0.3, 0.6, 0.7], palm: [0.3, 0.6, -0.7], f: 'phone' }), look: [-0.1, 1.25, 0.4], lookW: 1, ch: { look: 0 } });
  G2('phone_answer', [[0, st({ R: pocket })], [0.4, glance, 'out'], [0.55, glance], [0.95, Bd.PHONE], [1.2, Bd.PHONE]], { ...ONE, upper: true, end: 'phone_talk', events: [[0.9, 'answer']] });
  G2('phone_hangup', [[0, Bd.PHONE], [0.4, glance], [0.55, st({ head: [4, 0, 0] }, glance)], [1.0, st({ R: pocket })]], { ...ONE, upper: true, events: [[0.55, 'hangup']] });
}
// Handshake, 1.0 m apart. Both partners play the same clip.
{
  const D = 1.0, hs = (dy = 0, o = {}) => st({ spine: [6, 12, 0], rot: [3, 6, 0], R: gR([-0.02, 1.1 + dy, D / 2], { dir: [0.25, -0.1, 1], palm: [1, 0, -0.25], f: 'grip', pole: [-0.6, -1, -0.3] }), ...o });
  G2('handshake', [[0, STAND], [0.4, hs(0, { R: gR([-0.03, 1.1, D / 2 - 0.02], { dir: [0.25, -0.1, 1], palm: [1, 0, -0.25], f: 'flat' }) }), 'out'], [0.5, hs(0)], [0.68, hs(0.05)], [0.86, hs(-0.03)], [1.04, hs(0.04)], [1.2, hs(0)], [1.6, STAND]],
    { mask: 'sideR', upper: true, pair: { clip: 'handshake', dist: D, yaw: 3.1416 }, meet: [D, 0.25, 0.5, 1.2, 1.45, 1.1], events: [[0.5, 'clasp']], holdAt: 1.2 });
}
{
  const D = 1.1, o = { dir: [0.2, 0, 1], palm: [0.6, 0.8, 0], pole: [-0.6, -1, -0.3] };
  const near = f => st({ R: gR([-0.15, 1.15, 0.28], { ...o, f }) }), far = f => st({ spine: [6, 12, 0], rot: [3, 6, 0], R: gR([-0.03, 1.18, D / 2], { ...o, f }) });
  G2('give', [[0, near('pinch')], [0.45, far('pinch'), 'out'], [0.6, far('pinch')], [0.7, far('open')], [1.2, STAND]], { ...ONE, upper: true, events: [[0.6, 'give']], meet: [D, 0.2, 0.45, 0.7, 1.0, 1.18], holdAt: 0.6 });
  G2('take', [[0, STAND], [0.45, far('open'), 'out'], [0.6, far('pinch')], [1.0, near('pinch')]], { ...ONE, upper: true, events: [[0.6, 'take']], meet: [D, 0.2, 0.45, 0.65, 0.9, 1.18], holdAt: 0.6 });
}

// ================================================================ transitions
const SITM = { seat: 0.45, kind: 'sit', noik: 1, full: 1 };
const LIEM = { seat: BED, kind: 'lie', noik: 1, full: 1 }, CHM = { seat: 0.6, kind: 'chair', noik: 1, full: 1 };
{
  // In place: the feet step forward as the body lowers onto the seat.
  const sitEnd = () => specFrom('sit');
  const half = sit({ hip: [0, 0.76, -0.06], rot: [22, 0, 0], spine: [18, 0, 0], ...w2([-0.2, 0.72, 0.25], { dir: [0.1, -0.4, 1], palm: DN }), ...feet(0.14, 0.28, 10) });
  const pre = st({ hip: [0, 0.93, 0], rot: [6, 0, 0], spine: [6, 0, 0], fL: { at: [0.14, 0, 0.28], yaw: 10 }, fR: { at: [-0.13, 0, 0.05] } });
  def('sit_down', m => { const e = sitEnd(); return K(m, [[0, STAND], [0.3, pre], [0.65, half], [0.95, sit({ spine: [24, 0, 0], hip: [0, 0.57, 0] })], [m.dur, e]], NOLAG).to(built('sit').f[0], 0.3); }, { ...SITM, end: 'sit' });
  def('stand_up', m => {
    const e = sitEnd();
    const lean = sit({ hip: [0, 0.6, 0.04], rot: [25, 0, 0], spine: [25, 0, 0], ...w2([-0.17, 0.64, 0.3], { dir: [0.1, -0.3, 1], palm: DN }), ...feet(0.14, 0.3, 10) });
    const up = st({ hip: [0, 0.82, 0.08], rot: [18, 0, 0], spine: [12, 0, 0], ...feet(0.14, 0.3, 10), ...c2([-0.24, 0.98, 0.15]) });
    return K(m, [[0, e], [0.35, lean], [0.7, up], [0.95, st({ hip: [0, 0.95, 0.04], fL: { at: [0.13, 0, 0.1] }, fR: { at: [-0.14, 0, 0.25] } })], [m.dur, STAND]], NOLAG).from(built('sit').f[0], 0.25);
  }, { ...SITM, start: 'sit' });
  def('kneel_down', m => K(m, [[0, STAND], [0.3, st({ hip: [0, 0.85, 0], rot: [10, 0, 0], spine: [8, 0, 0], fL: { at: [0.15, 0, 0.3], yaw: 5 }, fR: { at: [-0.13, 0, -0.2], pitch: 30 } })], [0.65, P(Bd.KNEEL1, { hip: [0, 0.54, -0.02], spine: [12, 0, 0] }), 'out'], [m.dur, Bd.KNEEL1]], NOLAG), { end: 'kneel', noik: 1, full: 1 });
  variant('kneel_up', m => K(m, [[0, Bd.KNEEL1], [0.35, P(Bd.KNEEL1, { hip: [0, 0.6, 0.05], rot: [20, 0, 0], spine: [15, 0, 0] })], [0.8, st({ hip: [0, 0.88, 0.05], rot: [8, 0, 0], fL: { at: [0.14, 0, 0.2] }, fR: { at: [-0.13, 0, -0.1] } })], [m.dur, STAND]], NOLAG), { dur: 1.2, start: 'kneel', noik: 1, full: 1 });
  variant('floor_up', m => bridge('c140_09', 2.5, 4.75, solve(Bd.FLOOR), solve(STAND), { dur: m.dur, mirror: 'auto', settle: 1, warp: [[0, 2.5], [0.7, 4.15], [1, 4.75]], fin: 0.3, fout: 0.4 }), { dur: 1.2, start: 'sit_floor', noik: 1, full: 1 });
}
{
  // Bed: sit on the edge, swing the legs up, lie back.
  const edge = xf(sit({ hip: [0, BED + 0.12, 0], fL: { at: [0.14, 0, 0.45] }, fR: { at: [-0.14, 0, 0.45] } }), [0.25, 0, -0.1], 90);
  const standE = xf(STAND, [0.6, 0, -0.1], 90);
  const swing = P(Bd.LIE, { hip: [0.1, BED + 0.14, -0.1], rot: [-40, 45, 0], spine: [25, 0, 0], head: [5, 0, 0],
    L: wL([-0.4, BED + 0.06, -0.2], { dir: FW, palm: DN }), R: wR([0.3, BED + 0.06, -0.4], { dir: FW, palm: DN }),
    fL: Air([0.4, BED + 0.3, 0.55], { pole: [0, 1, 0.3] }), fR: Air([0.2, BED + 0.25, 0.65], { pole: [0, 1, 0.3] }) });

  const down = m => [[0, standE], [0.55, edge], [1.1, swing], [1.6, Bd.LIE], [m.dur, Bd.LIE]];
  def('lie_down', m => K(m, down(m), NOLAG), { ...LIEM, end: 'lie', alt: { chair: 'lie_down_chair' }, fade: 0.35 });
  // Wake: jolt upright.
  const bolt = P(Bd.LIE, { hip: [0, BED + 0.14, -0.1], rot: [-12, 0, 0], spine: [14, 0, 0], look: [0, 1.3, 4], lookW: 1, head: [0, 0, 0], ch: { look: 1, mouth: 0.5 }, sh: [8, 0, 8, 0],
    ...w2([-0.25, BED + 0.06, -0.15], { dir: [0, 0, 1], palm: DN, pole: [-0.6, 0, -1] }), fL: Air([0.15, BED + 0.1, 0.7], { dir: [0.3, 1, 0.45], up: [0, 0.45, -1], pole: [0.2, 1, 0] }) });
  const settle = P(bolt, { rot: [-8, 0, 0], spine: [18, 0, 0], sh: [0, 0, 0, 0], ch: { mouth: 0.1 }, ...w2([-0.16, BED + 0.2, 0.2], { dir: [0.2, -0.2, 1], palm: DN }) });
  const wakeKeys = [[0, Bd.LIE], [0.25, P(Bd.LIE, { head: [20, 0, 0] })], [0.6, bolt, 'out3'], [1.1, P(settle, { look: [1.5, 1.3, 3] })], [1.6, P(settle, { look: [-1, 1.3, 3] })]];
  def('wake', m => K(m, [...wakeKeys, [m.dur, settle]], NOLAG).ch('face', t => env(t, 0.2, 0.4, 1.2, 2) + 0.01), { ...LIEM, start: 'lie', face: 'surprise', alt: { chair: 'wake_chair', sit: 'wake_sit', down: 'wake_down' } });
  variant('wake_down', m => K(m, [...wakeKeys, [m.dur, settle]], NOLAG).shift(0, -BED, 0).from(solve(DOWNED), 0.3), { dur: 2, noik: 1, full: 1, kind: 'down', start: 'down', face: 'surprise' });

  // Jack chair.
  const C = Bd.CHAIR;
  const cEdge = xf(sit({ hip: [0, 0.72, 0], ...w2([-0.16, 0.78, 0.22], { dir: [0.15, -0.15, 1], palm: DN }), fL: Air([0.14, 0.2, 0.45], { pitch: 20 }), fR: Air([-0.14, 0.2, 0.45], { pitch: 20 }) }), [0.15, 0, 0], 90);
  const cStand = xf(STAND, [0.6, 0, 0], 90);
  const cSwing = P(C, { hip: [0.05, 0.74, 0], rot: [-30, 40, 0], spine: [20, 0, 0], head: [5, 0, 0], ...c2([-0.3, 1.05, 0.2]), fL: Air([0.35, 0.75, 0.6], { pole: [0, 1, 0.3] }), fR: Air([0.15, 0.7, 0.7], { pole: [0, 1, 0.3] }) });
  def('lie_down_chair', m => K(m, [[0, cStand], [0.55, cEdge], [1.1, cSwing], [1.6, C], [m.dur, C]], NOLAG), { dur: 1.8, hold: true, ...CHM, end: 'lie_chair', fade: 0.35 });
  variant('bed_up', m => built('lie_down').reverse().retime(m.dur), { dur: 1.6, ...LIEM, start: 'lie' });
  variant('chair_up', m => built('lie_down_chair').reverse().retime(m.dur), { dur: 1.6, ...CHM, start: 'lie_chair' });
  const cUp = P(C, { rot: [-35, 0, 0], spine: [25, 0, 0], look: [0, 1.4, 4], lookW: 1, head: [0, 0, 0], ch: { look: 1, mouth: 0.6 }, L: keep(C.L, { f: 'grip' }), R: keep(C.R, { f: 'grip' }) });
  variant('wake_chair', m => K(m, [[0, C], [0.25, P(C, { head: [0, 0, 0] })], [0.6, cUp, 'out3'], [1.2, P(cUp, { rot: [-45, 0, 0], spine: [20, 0, 0], ch: { mouth: 0.2 } })], [m.dur, P(cUp, { rot: [-50, 0, 0], spine: [18, 0, 0], ch: { mouth: 0.1 } })]], NOLAG), { dur: 2, ...CHM, start: 'lie_chair', face: 'surprise' });
  variant('wake_sit', m => K(m, [[0, Bd.SLUMP], [0.3, Bd.SLUMP], [0.7, sit({ spine: [5, 0, 0], rot: [-14, 0, 0], sh: [8, 0, 8, 0], ch: { mouth: 0.4 } }), 'out3'], [1.3, sit({ look: [1.5, 1.25, 3] })], [m.dur, specFrom('sit')]], NOLAG).to(built('sit').f[0], 0.4), { dur: 2, ...SITM, start: 'sit_slump', end: 'sit', face: 'surprise' });
}

// ================================================================ reactions
{
  const s0 = st({ hip: [0, 0.93, -0.1], rot: [-6, 0, 0], spine: [-10, 0, 0], head: [-8, 0, 0], sh: [12, 5, 12, 5], ch: { mouth: 0.5 }, ...c2([-0.25, 1.35, 0.3], { dir: [0.2, 1, 0.2], palm: FW, f: 'open', pole: [-0.6, -1, 0] }), fR: { at: [-0.14, 0, -0.25], yaw: -15 } });
  G2('startle', [[0, STAND], [0.14, s0, { all: 'jolt', arm: 'out' }], [0.4, st({ spine: [-6, 0, 0], ch: { mouth: 0.2 } }, s0)], [0.9, STAND]], { face: 'surprise', fade: 0.05 }, { opt: NOLAG });
  const r0 = st({ hip: [0, 0.9, -0.15], rot: [-4, -20, 0], spine: [-8, -20, -8], lookW: 0, head: [15, -40, -8], sh: [12, 8, 12, 8], ch: { look: 0 },
    L: cL([-0.05, 1.55, 0.32], { dir: [0.6, 0.8, 0], palm: FW, f: 'open', pole: [-0.6, -1, 0.2] }), R: cR([-0.15, 1.4, 0.3], { dir: [0.5, 0.8, 0], palm: FW, f: 'open', pole: [-0.6, -1, 0.2] }), fR: { at: [-0.16, 0, -0.3], yaw: -30 } });
  G2('recoil', [[0, STAND], [0.15, r0, { all: 'jolt', arm: 'drive' }], [0.4, st({ spine: [-4, -18, -6] }, r0)], [0.8, STAND]], { face: 'fear', fade: 0.05 }, { opt: NOLAG });
}

// ================================================================ closeness
{
  // Embrace, 0.32 m apart. Right arm over the partner's shoulder, left under.
  const D = 0.34;
  const open_ = st({ ...c2([-0.4, 1.3, 0.35], { dir: [-0.3, 0.2, 1], palm: [1, 0, 0.3], f: 'open' }) });
  const hug = (k = 0) => st({ hip: [0, 0.96, -0.02], rot: [4, 0, 0], spine: [4 + 2 * k, -8, -9], look: null, lookW: 0, head: [12, -25, -10], ch: { look: 0 },
    R: wR([0.06, 1.42, D + 0.15], { dir: [1, -0.2, 0.1], palm: BK, f: 'flat', pole: [-1, 0.3, 0.3] }),
    L: wL([0.06, 1.2, D + 0.15], { dir: [1, 0.2, 0.1], palm: BK, f: 'flat', pole: [-1, -0.5, 0.3] }),
    fL: { at: [0.14, 0, 0.02] }, fR: { at: [-0.14, 0, -0.06] } });
  G2('embrace', [[0, STAND], [0.4, open_], [0.85, hug(0)], [1.5, hug(1)], [2.0, hug(0.5)], [2.5, STAND]], { pair: { clip: 'embrace', dist: D, yaw: 3.1416 }, meet: [D, 0.1, 0.8, 2.0, 2.5, 0], holdAt: 2.0, face: 'smile' });
}
{
  const D = 0.42;
  const kiss = (k = 0) => st({ hip: [0, 0.96, -0.03], rot: [2, 0, 0], spine: [5 + 2 * k, 0, -3], look: null, lookW: 0, head: [6, 0, -18], ch: { look: 0 },
    ...w2([-0.11, 1.6, D - 0.06], { dir: [0.1, 0.8, 0.6], palm: LF, f: 'cup', pole: [-0.6, -1, 0] }) });
  const near = st({ spine: [4, 0, 0], head: [4, 0, -6], ...w2([-0.16, 1.35, D - 0.08], { dir: [0.2, 0.6, 0.8], palm: [1, 0, 0.3], f: 'flat' }) });
  G2('kiss', [[0, STAND], [0.45, near], [0.9, kiss(0)], [1.6, kiss(1)], [1.95, kiss(0.5)], [2.5, STAND]], { pair: { clip: 'kiss', dist: D, yaw: 3.1416 }, meet: [D, 0.1, 0.8, 2.0, 2.5, 0], holdAt: 1.95, alt: { over: 'kiss_over' } });
  // Leaning over someone lying in a jack chair, their face 0.55 m ahead and 1.08 m up.
  const over_ = (k = 0) => st({ hip: [0, 0.9, -0.1], rot: [36 + 3 * k, 0, 0], spine: [26 + 3 * k, 0, 0], look: null, lookW: 0, head: [-18, 0, -12], ch: { look: 0 },
    R: wR([-0.13, 1.1, 0.52], { dir: [0.3, -0.3, 1], palm: [1, -0.3, 0], f: 'cup', pole: [-1, -0.3, 0] }), L: wL([-0.25, 0.98, 0.45], { dir: [0.2, -0.3, 1], palm: DN, f: 'flat', pole: [-1, 0, -0.3] }),
    fL: { at: [0.15, 0, 0.05] }, fR: { at: [-0.15, 0, -0.15] } });
  const pre = st({ hip: [0, 0.9, -0.08], rot: [30, 0, 0], spine: [20, 0, 0], look: [0, 1.0, 0.7], lookW: 1, L: wL([-0.25, 0.98, 0.42], { dir: FW, palm: DN, f: 'flat' }) });
  G2('kiss_over', [[0, STAND], [0.5, pre], [1.0, over_(0)], [1.6, over_(1)], [1.95, over_(0.5)], [2.5, STAND]], { dur: 2.5, holdAt: 1.95, meet: [0.55, 0.1, 0.9, 2.0, 2.5, 0] });
}

// ================================================================ blows
{
  const wind = st({ hip: [0, 0.9, -0.05], rot: [0, 0, 0], spine: [0, 0, 0], ...c2([-0.18, 1.3, 0.22], { dir: [0.1, 1, 0.3], palm: FW, f: 'open' }), fL: { at: [0.14, 0, 0.15] }, fR: { at: [-0.15, 0, -0.2], yaw: -25 } });
  const hit = st({ hip: [0, 0.86, 0.2], rot: [14, 0, 0], spine: [10, 0, 0], ...w2([-0.15, 1.3, 0.82], { dir: [0.1, 1, 0.3], palm: FW, f: 'open' }), fL: { at: [0.15, 0, 0.5] }, fR: { at: [-0.15, 0, -0.2], yaw: -25, pitch: 30 } });
  def('shove', m => strike(m, { base: STAND, wind, windT: 0.13, hit, hold: 0.1 }), { limb: 'handR', face: 'angry' });
}
{
  const wind = st({ hip: [0, 0.92, -0.08], rot: [-4, -50, 0], spine: [-8, -25, -6], R: O([-0.4, 1.65, -0.35], { dir: [0, 1, -0.4], palm: [0.3, 0.3, 1], f: 'grip', pole: [-1, -0.5, 0] }), L: O([0.15, 1.45, 0.45], { f: 'open' }),
    fL: { at: [0.15, 0, 0.25], yaw: -10 }, fR: { at: [-0.18, 0, -0.25], yaw: -60 } });
  const hit = st({ hip: [0, 0.88, 0.15], rot: [14, 15, 0], spine: [14, 25, 8], R: wR([-0.15, 1.62, 0.6], { dir: [0.1, 0.3, 1], palm: [0.2, -1, 0.3], f: 'open', pole: [-1, -0.3, 0], via: [0, 0.15, 0] }), L: cL([-0.25, 1.1, 0.1], { f: 'loose' }),
    fL: { at: [0.15, 0, 0.4], yaw: 0 }, fR: { at: [-0.16, 0, -0.25], yaw: -20, pitch: 35 } });
  const fol = st({ R: wR([0.05, 1.1, 0.55], { f: 'open', pole: [-1, -0.6, 0] }), spine: [22, 30, 8] }, hit);
  def('throw', m => strike(m, { base: STAND, wind, windT: 0.24, hit, hold: 0.03, mid: fol, midT: 0.58, midE: 'out' }), { limb: 'handR', face: 'effort', events: [[0.4, 'release']] });
}
{
  const hold2 = z => g2([-0.14, 1.42, z], { dir: [0.2, 0.3, 1], palm: [1, -0.3, 0], pole: [-1, -0.6, 0] });
  const wind = st({ hip: [0, 0.92, 0.05], rot: [-8, 0, 0], spine: [-22, 0, 0], lookW: 0.3, head: [-10, 0, 0], ...hold2(0.5), fL: { at: [0.15, 0, 0.25] }, fR: { at: [-0.16, 0, -0.2], yaw: -25 } });
  const hit = st({ hip: [0, 0.93, 0.22], rot: [12, 0, 0], spine: [12, 0, 0], lookW: 0, head: [22, 0, 0], ch: { look: 0 }, ...hold2(0.62) }, wind);
  def('headbutt', m => strike(m, { base: STAND, wind, windT: 0.22, hit, hold: 0.1, mid: st({ hip: [0, 0.95, 0.08], rot: [4, 0, 0], spine: [4, 0, 0], ...c2([-0.24, 1.15, 0.3], { pole: [-0.8, -0.6, -0.5] }), fL: hit.fL }, hit), midT: 0.62 }), { limb: 'head', face: 'rage' });
}

// ================================================================ collapse, sickness, emergence
{
  // Knees give one after the other, then the body folds forward.
  const sag = st({ hip: [0.02, 0.9, 0], rot: [5, 4, 5], spine: [15, 5, 6], ...NOLOOK, head: [25, 10, 8], ...c2([-0.24, 0.96, 0.1]), fR: { at: [-0.12, 0, -0.05], pitch: 20, pole: [0.3, 0, 1] } });
  const give = st({ hip: [0.02, 0.72, -0.04], rot: [8, 4, 8], spine: [22, 5, 8], fL: { at: [0.14, 0, -0.08], pitch: 30 }, fR: { at: [-0.13, 0, -0.18], pitch: 45 } }, sag);
  const knees = P(Bd.KNEEL2, { hip: [0, 0.52, -0.05], rot: [8, 0, 6], spine: [25, 5, 8], ...NOLOOK, head: [30, 10, 8], ...c2([-0.25, 0.98, 0.15]),
    fL: Air([0.15, 0.13, -0.45], { pitch: 75, pole: [0.1, -1, 0.6], toe: -50 }), fR: Air([-0.15, 0.13, -0.42], { pitch: 75, pole: [-0.1, -1, 0.6], toe: -50 }) });
  def('collapse', m => rest(K(m, [[0, STAND], [0.25, sag], [0.48, give, 'in'], [0.68, knees, 'lin'], [0.82, P(knees, { hip: [0.02, 0.49, -0.05], rot: [14, 4, 6], spine: [28, 5, 10] }), 'out'],
    ...topple(0.82, 1.25, m.dur)], { lag: { hip: 0, spine: 0.03, head: 0.06, arm: 0.05 } })), { end: 'dead_front', noik: 1, full: 1, face: 'pain' });
}
{
  const F = Bd.FOURS;
  const heave = (k) => P(F, { hip: [0, 0.52 - 0.03 * k, -0.15 + 0.04 * k], spine: [10 + 18 * k, 0, 0], head: [-10 + 25 * k, 0, 0], sh: [8 * k, 5 * k, 8 * k, 5 * k], ch: { look: 0, mouth: 0.3 + 0.7 * k } });
  const mid = st({ hip: [0, 0.75, -0.1], rot: [30, 0, 0], spine: [30, 0, 0], ...NOLOOK, head: [10, 0, 0], ...c2([-0.08, 1.15, 0.2], { f: 'claw' }) });
  def('vomit', m => rest(K(m, [[0, STAND], [0.3, mid], [0.65, heave(0), 'out'], [0.85, heave(1), 'snap'], [1.1, heave(0.2)], [1.3, heave(1), 'snap'], [1.6, heave(0.3)], [m.dur, heave(0.1)]], NOLAG)),
    { noik: 1, full: 1, face: 'pain', events: [[0.85, 'retch'], [1.3, 'retch']] });
}
{
  // Spasm. A looping twin serves callers that loop it.
  const SP = st({ hip: [0, 0.95, 0], rot: [-4, 0, 0], spine: [-14, 0, 0], ...NOLOOK, head: [-22, 0, 0], sh: [8, 0, 8, 0], ...c2([-0.42, 1.2, 0.2], { f: 'claw', dir: [-0.4, 0.3, 1], palm: [0.5, 0.5, 0.5] }), ...feet(0.17, 0, 12) });
  const M = { face: 'pain', fade: 0.06, noik: 1 };
  const mk = (name, base, meta, o = {}) => {
    const k = o.k ?? 1.2;
    (o.hidden ? variant : def)(name, m => { const s = convulse(m, base, { k, w: t => env(t, 0, 0.1, m.dur - 0.4, m.dur) }); const b = solve(o.from || base); return s.from(b, 0.1).to(b, 0.35); }, { dur: 1.5, full: 1, ...M, ...meta });
    variant(name + '_loop', m => convulse(m, base, { k, loop: 1, w: () => 1 }), { dur: 1.5, loop: true, full: 1, ...M, ...meta, alt: undefined });
  };
  mk('spasm', SP, { alt: { sit: 'spasm_sit', sitbound: 'spasm_sitb', lie: 'spasm_lie', down: 'spasm_down', chair: 'spasm_chair' } }, { from: STAND });
  mk('spasm_sit', sit({ rot: [-14, 0, 0], spine: [-10, 0, 0], ...NOLOOK, head: [-25, 0, 0], ...w2([-0.3, 0.75, 0.2], { f: 'claw', dir: [0.1, 0, 1], palm: DN }) }), SITM, { hidden: 1, from: SEAT, k: 1 });
  mk('spasm_sitb', sit({ rot: [-10, 0, 0], spine: [-8, 0, 0], ...NOLOOK, head: [-25, 0, 0] }, Bd.SBOUND), SITM, { hidden: 1, from: Bd.SBOUND, k: 0.8 });
  mk('spasm_lie', P(Bd.LIE, { hip: [0, BED + 0.17, -0.08], rot: [-92, 0, 0], spine: [-8, 0, 0], head: [-10, 0, 0], ch: { look: 0 }, ...w2([-0.36, BED + 0.14, -0.12], { f: 'claw', dir: FW, palm: DN, pole: [-1, 0.6, 0] }) }), LIEM, { hidden: 1, from: Bd.LIE, k: 0.8 });
  mk('spasm_down', xf(P(Bd.LIE, { hip: [0, BED + 0.17, -0.08], rot: [-92, 0, 0], spine: [-8, 0, 0], head: [-10, 0, 0], ch: { look: 0 }, ...w2([-0.36, BED + 0.14, -0.12], { f: 'claw', dir: FW, palm: DN, pole: [-1, 0.6, 0] }) }), [0, -BED, 0]), { kind: 'down' }, { hidden: 1, from: DOWNED, k: 0.8 });
  mk('spasm_chair', P(Bd.CHAIR, { hip: [0, 0.75, -0.06], rot: [-72, 0, 0], spine: [-12, 0, 0], head: [-15, 0, 0], ch: { look: 0 }, L: keep(Bd.CHAIR.L, { f: 'grip' }), R: keep(Bd.CHAIR.R, { f: 'grip' }) }), CHM, { hidden: 1, from: Bd.CHAIR, k: 0.8 });
}
{
  // Emerge from the pod: lying under the surface, break through and sit up gasping.
  const under = P(Bd.LIE, { hip: [0, 0.15, -0.1], head: [5, 0, 0], ch: { look: 0 }, ...w2([-0.25, 0.1, -0.1], { dir: FW, palm: DN }),
    fL: Air([0.14, 0.12, 0.78], { dir: [0.3, 1, 0.45], up: [0, 0.45, -1], pole: [0.2, 1, 0] }), fR: Air([-0.14, 0.12, 0.77], { dir: [-0.3, 1, 0.45], up: [0, 0.45, -1], pole: [-0.2, 1, 0] }) });
  const push = P(under, { hip: [0, 0.2, -0.1], rot: [-60, 0, 0], spine: [20, 0, 0], head: [-10, 0, 0], ...w2([-0.25, 0.75, -0.35], { dir: [0, 1, 0.2], palm: UP, f: 'claw', pole: [-1, 0, 0.3] }) });
  const up = P(under, { hip: [0, 0.2, -0.1], rot: [-15, 0, 0], spine: [0, 0, 0], head: [-25, 0, 0], ch: { look: 0, mouth: 1 }, sh: [10, 0, 10, 0], ...w2([-0.35, 0.45, 0.1], { dir: [-0.3, 0, 1], palm: DN, f: 'claw', pole: [-1, 0.3, -0.5] }) });
  const end = P(up, { rot: [-10, 0, 0], spine: [20, 0, 0], look: [0, 0.9, 4], lookW: 0.9, head: [0, 0, 0], ch: { look: 0.8, mouth: 0.3 }, sh: [4, 0, 4, 0] });
  def('emerge', m => {
    const s = K(m, [[0, under], [0.5, P(under, { head: [10, 15, 0] })], [1.1, push], [1.5, up, 'out3'], [2.1, P(up, { head: [-15, 0, 0], spine: [8, 0, 0] })], [2.6, P(end, { look: [1.5, 0.9, 3] })], [m.dur, end]], NOLAG);
    return over(s, t => env(t, 1.5, 1.7, 2.6, 3), (e, k, t) => e.bend([4 * Math.sin(t * 9) * k, 0, 0]), { L: 1, R: 1, fL: 1, fR: 1 });
  }, { noik: 1, full: 1, face: 'fear', events: [[1.4, 'surface']], kind: 'floor', seat: 0, alt: { kneel: 'emerge_kneel' } });
  // Same burst, finishing on one knee.
  variant('emerge_kneel', m => {
    const gather = P(Bd.KNEEL1, { hip: [0, 0.42, -0.08], rot: [20, 0, 0], spine: [22, 0, 0], ...w2([-0.3, 0.3, 0.2], { dir: [-0.2, -0.5, 1], palm: DN, f: 'claw' }) });
    // draw the feet in, roll over onto the right hip and tuck that leg under
    const tuck = P(up, { hip: [-0.03, 0.2, -0.1], rot: [0, -15, -10], spine: [25, 0, 0], head: [0, 0, 0], ch: { look: 0, mouth: 0.4 },
      fL: { at: [0.16, 0, 0.4], yaw: 5, pole: [0.2, 1, 0.3] }, fR: Air([-0.2, 0.1, 0.3], { ank: [30, 0, 0], pole: [-1, 0.5, 0.5] }) });
    const s = K(m, [[0, under], [0.5, P(under, { head: [10, 15, 0] })], [1.1, push], [1.5, up, 'out3'], [1.85, P(up, { head: [-15, 0, 0], spine: [8, 0, 0] })], [2.15, tuck],
      [2.5, P(gather, { fR: { ...gather.fR, via: [-0.3, 0.05, 0] } })], [m.dur, Bd.KNEEL1]], NOLAG);
    return rest(over(s, t => env(t, 1.5, 1.7, 2.6, 3), (e, k, t) => e.bend([4 * Math.sin(t * 9) * k, 0, 0]), { L: 1, R: 1, fL: 1, fR: 1 }));
  }, { dur: 3, noik: 1, full: 1, face: 'fear', end: 'kneel' });
}
// Reach behind a reclining head, grip the plug and draw it out.
{
  const base = { hip: [0, 0.9, -0.05], rot: [18, 10, 0], spine: [18, 15, 0], look: [0, 1.0, 0.65], lookW: 1, ch: { look: 0 }, L: wL([-0.25, 0.98, 0.4], { dir: [0.2, -0.2, 1], palm: DN, f: 'flat' }) };
  const pl = (d, f = 'grip') => st({ ...base, R: gR([-0.05 - 0.1 * d, 0.98 + 0.12 * d, 0.68 - 0.25 * d], { dir: [0.4, -0.3, 1], palm: [1, -0.3, -0.4], f, pole: [-1, -0.3, -0.3] }) });
  G2('pull_plug', [[0, STAND], [0.4, pl(0, 'open'), 'out'], [0.55, pl(0)], [0.75, pl(0.1)], [0.9, pl(1), 'out3'], [1.2, st({ R: gR([-0.2, 1.15, 0.3], { sp: 'c' }) })]], { events: [[0.5, 'grip'], [0.85, 'pull']], holdAt: 0.9, alt: { sit: 'pull_plug_self', kneel: 'pull_plug_self' } });
  // Pulling a line out of one's own forearm.
  const own = (d, f = 'pinch') => st({ spine: [12, 6, 0], ...NOLOOK, head: [30, 12, 0],
    L: cL([-0.06, 1.12, 0.36], { dir: [0.8, 0.1, 0.6], palm: UP, f: 'loose', pole: [-0.8, -1, -0.2] }),
    R: gR([0.13 - 0.3 * d, 1.17 + 0.12 * d, 0.3 + 0.05 * d], { sp: 'c', dir: [1, -0.4, 0.2], palm: [0.2, -1, 0], f, pole: [-1, -0.5, -0.2] }) });
  G2('pull_plug_self', [[0, STAND], [0.4, own(0, 'open'), 'out'], [0.55, own(0)], [0.75, own(0.1)], [0.9, own(1), 'out3'], [1.2, STAND]], { dur: 1.2, upper: true, mask: 'upperFull', holdAt: 0.9, events: [[0.5, 'grip'], [0.85, 'pull']] });
}
// Take both lapels and sweep the coat open.
{
  const lap = st({ ...g2([-0.12, 1.3, 0.16], { sp: 'c', dir: [0.6, 0.6, -0.3], palm: [0.5, 0, -1], pole: [-1, -0.6, 0] }) });
  const open_ = (k = 0) => st({ spine: [-6, 0, 0], sh: [0, -8, 0, -8], head: [4, 0, 0], ...g2([-0.48 - 0.03 * k, 1.22, 0.12 - 0.04 * k], { sp: 'c', dir: [-0.3, 0.8, 0.5], palm: [0.5, 0, 1], pole: [-1, -0.5, -0.5] }) });
  G2('coat_open', [[0, STAND], [0.35, lap], [0.5, lap], [0.8, open_(1), 'out3'], [1.15, open_(0)], [1.5, STAND]], { holdAt: 1.15, events: [[0.7, 'open']], face: 'focus' });
}
