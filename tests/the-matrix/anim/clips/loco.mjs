// Locomotion cycles and standing idles.
import { def, variant, section, cycle, sideways, finishGait, stride, posture, procGait, auto, loopOf, live, planted, breathe, nudge, S, P, STAND, CROUCH, H, W, O, Mv, Air, AirP, UP, DN, FW, BK, LF, RT, B, UPPER, add, mul, mocap, texture, over, upper, solve, gauss, CH, smooth, clamp, lerp } from './common.mjs';
section('loco');

const ARMS = [B.upperArmL, B.upperArmR, B.foreArmL, B.foreArmR];
const gait = (name, src, o = {}) => (o.hidden ? variant : def)(name, m => {
  let s = cycle(src, o);
  if (o.stride) stride(s, o.stride, o.drop || 0);
  if (o.arms) s.amp(o.arms, ARMS);
  if (o.amp) s.amp(o.amp);
  if (o.post) posture(s, o.post);
  if (o.hands) s.hands(o.hands);
  if (o.fn) o.fn(s);
  return finishGait(m, s, { keepDur: !!(o.hidden || o.keep) });
}, o.hidden ? { loop: true, dur: 1 } : {});

// ---- forward gaits. Durations follow core/vocab.js; ground speed is recorded per clip.
gait('walk', 'rm_walk_fast_01', { post: { head: [-5, 0, 0] } });
gait('jog', 'rm_run_neutral', { hands: 'loose' });
gait('run', 'rm_run_fast_01', { hands: 'loose', post: { head: [-8, 0, 0] } });
gait('sprint', 'rm_run_fast_02', { stride: 1.18, drop: 0.03, hands: 'loose', arms: 1.15, post: { head: [-14, 0, 0], bend: [-4, 0, 0] } });
gait('walk_slow', 'rm_walk_neutral_01', { hidden: 1, post: { head: [-4, 0, 0] } });
gait('jog_slow', 'rm_run_slow_01', { hidden: 1, hands: 'loose' });
gait('walk_cool', 'rm_walk_cool_02', { hidden: 1 });
gait('walk_f', 'rf_walk_fast_01', { hidden: 1, post: { bend: [-5, 0, 0] } });
gait('walk_f_slow', 'rf_walk_neutral', { hidden: 1, post: { bend: [-4, 0, 0] } });
gait('walk_f_cool', 'rf_walk_self-assured', { hidden: 1 });
gait('walk_model', 'rf_walk_extremefemale', { hidden: 1 });
gait('jog_f', 'rf_run_neutral', { hidden: 1, hands: 'loose', post: { bend: [-8, 0, 0] } });
gait('run_f', 'rf_run_fast_01', { hidden: 1, hands: 'loose', post: { bend: [-8, 0, 0] } });
gait('limp', 'rf_walk_injured', { hands: 'loose', post: { bend: [-12, 0, 0], head: [-6, 0, 0] } });
gait('run_hurt', 'rm_run_injured', { hidden: 1, post: { head: [-15, 0, 0] } });
gait('walk_back', 'am2_B5_WalkBackwards', { dir: Math.PI, range: [1, 5.5], find: { min: 0.8, max: 1.5 } });
gait('run_back', 'am2_C7_RunBackwards', { hidden: 1, dir: Math.PI, range: [0.4, 2.3], find: { min: 0.5, max: 0.9 }, hands: 'loose' });

// ---- strafes
const READY = P(STAND, { hip: [0, 0.92, 0], rot: [6, 0, 0], spine: [4, 0, 0], L: H([0.27, 1.0, 0.1], { f: 'loose' }), R: H([-0.27, 1.0, 0.1], { f: 'loose' }) });
const strafe = (m, g, v = 1.7, base = READY) => {
  const s = procGait({ dur: m.dur, v, dir: g * Math.PI / 2, base, duty: 0.42, lift: 0.09, feet: [[0.2, 0.03], [-0.2, -0.03]], offs: g > 0 ? [0, 0.62] : [0.62, 0], bob: 0.025, sway: 0.02, twist: 5,
    mod: (sp, u, st, c) => { sp.rot[2] += 4 * g; sp.spine[2] -= 2 * g; nudge(sp.L, [0.03 * c, 0.02 * c, 0.04 * c]); nudge(sp.R, [0.03 * c, -0.02 * c, -0.04 * c]); } });
  texture(s, mocap('rm_run_slow_01'), 0.6);
  m.info.v = v; m.info.dir = +(g * Math.PI / 2).toFixed(3); return s;
};
def('strafe_l', m => strafe(m, 1));
def('strafe_r', m => strafe(m, -1));
// Faster strafing: the hips turn into the run and the shoulders stay square.
for (const [n, g] of [['strafe_run_l', 1], ['strafe_run_r', -1]]) variant(n, m => {
  const s = cycle('rm_run_neutral'); s.hands('loose');
  return finishGait(m, sideways(s, g * Math.PI / 2, 0.7), { keepDur: true });
}, { loop: true, dur: 1 });

// ---- crouch and sneak
def('crouch_idle', m => live(m.dur, CROUCH, (s, u) => { breathe(s, u, 1.5); s.hip[1] += 0.008 * S(u); s.head = [0, 10 * S(u), 0]; }, { tex: 'rm_idle_breathe_03', texK: 1.5 }));
def('crouch_walk', m => {
  const base = P(CROUCH, { hip: [0, 0.64, -0.05], rot: [24, 0, 0], spine: [14, 0, 0], fL: { yaw: 6 }, fR: { yaw: -6, pitch: 0 } });
  const s = procGait({ dur: m.dur, v: 1.5, base, duty: 0.55, lift: 0.1, feet: [[0.14, 0.02], [-0.14, 0.02]], bob: 0.02, sway: 0.03, twist: 8, heel: 20,
    mod: (sp, u, st, c) => { nudge(sp.L, [0, 0, -0.1 * c]); nudge(sp.R, [0, 0, 0.1 * c]); } });
  texture(s, mocap('rm_walk_neutral'), 0.7);
  m.info.v = 1.5; return s;
});
def('sneak', m => {
  const base = P(STAND, { hip: [0, 0.8, -0.03], rot: [14, 0, 0], spine: [12, 0, 0], look: [0, 1.4, 4], lookW: 0.9, sh: [5, 5, 5, 5],
    L: H([0.24, 1.12, 0.28], { pole: [0.8, -1, -0.4], f: 'claw', dir: [-0.2, -0.2, 1], palm: [0, -1, 0] }), R: H([-0.24, 1.1, 0.26], { pole: [-0.8, -1, -0.4], f: 'claw', dir: [0.2, -0.2, 1], palm: [0, -1, 0] }) });
  const s = procGait({ dur: m.dur, v: 1.0, base, duty: 0.62, lift: 0.14, feet: [[0.12, 0.03], [-0.12, 0.03]], bob: 0.025, sway: 0.04, twist: 7, heel: 25,
    mod: (sp, u, st, c) => { nudge(sp.L, [0, 0.02 * c, -0.07 * c]); nudge(sp.R, [0, -0.02 * c, 0.07 * c]); sp.head = [0, 14 * S(u), 0]; } });
  texture(s, mocap('rm_walk_slow_01'), 0.8);
  m.info.v = 1.0; return s;
});
def('balance', m => {
  const base = P(STAND, { hip: [0, 0.93, 0], rot: [4, -20, 0], spine: [4, 15, 0], look: [0, 0.6, 2], lookW: 0.7,
    L: H([0.68, 1.36, 0.08], { pole: [0, -1, -0.5], f: 'open' }), R: H([-0.68, 1.36, 0.08], { pole: [0, -1, -0.5], f: 'open' }) });
  const s = procGait({ dur: m.dur, v: 0.6, base, duty: 0.7, lift: 0.07, feet: [[0.03, 0], [-0.03, 0]], bob: 0.012, sway: 0.03, twist: 4, heel: 10,
    mod: (sp, u, st, c) => { const w = S(u, 1, 0.1); sp.spine[2] += 6 * w; nudge(sp.L, [0, 0.12 * w, 0]); nudge(sp.R, [0, -0.12 * w, 0]); } });
  m.info.v = 0.6; return s;
});

// ---- idles
const idle = (name, src, o = {}) => (o.hidden ? variant : def)(name, m => {
  const len_ = o.len || 8;
  const s = auto(src, len_, { calm: o.calm ?? true, gapW: 3, fps: 15, ...o });
  if (o.post) posture(s, o.post);
  if (o.fn) o.fn(s);
  return planted(s);
}, { dur: o.len || 8, loop: true });
idle('idle', 'rm_idle_neutral_01', { at: 2 });
idle('idle_2', 'rm_idle_neutral_03', { hidden: 1, at: 3 });
idle('idle_3', 'rm_idle_neutral_04', { hidden: 1, at: 4 });
idle('idle_f', 'rf_idle_neutral_01', { hidden: 1, at: 2 });
idle('idle_f2', 'rf_idle_neutral_02', { hidden: 1, at: 2 });
idle('idle_tense', 'rm_idle_nervous_03', { len: 6, calm: false, post: { shrug: 5, fwd: 5, bend: [5, 0, 0], head: [-4, 0, 0] }, hands: 'loose' });
idle('idle_cool', 'rm_gestic_listen_relaxed_01', { len: 8, post: { bend: [-4, 0, 0], head: [-5, 0, 0], wide: 0.03 } });

// Character attitudes: an authored posture carrying mocap micro-motion.
const TEX = [B.spine, B.chest, B.upperChest, B.neck, B.head, B.shoulderL, B.shoulderR];
const TEXA = [...TEX, ...ARMS];
const attitude = (name, spec, o = {}) => variant(name, m => planted(live(m.dur, spec, (s, u) => { breathe(s, u, o.br ?? 1, 2); const w = S(u); s.hip = add(s.hip, [(o.sway ?? 0.012) * w, 0, 0.005 * S(u, 2)]); s.rot = add(s.rot, [0, 0, -1.2 * w * (o.sway ?? 0.012) / 0.012]); o.mod?.(s, u); },
  { tex: o.tex || 'rm_idle_neutral_02', texAt: o.texAt ?? 3, texK: o.k ?? 1, texBones: o.free ? TEXA : TEX, rootK: o.rootK ?? 0.5, fps: 12 })), { dur: 8, loop: true });

// Agent Smith: rigid, square, hands clasped low in front.
attitude('idle_agent', P(STAND, { hip: [0, 0.972, 0], rot: [-1, 0, 0], spine: [-3, 0, 0], head: [4, 0, 0], sh: [0, -3, 0, -3],
  L: W([0.03, 0.98, 0.17], { pole: [1, -0.3, -0.6], dir: [-0.8, -0.6, 0.1], palm: [0, 0.2, -1], f: 'relaxed' }),
  R: W([-0.04, 1.0, 0.2], { pole: [-1, -0.3, -0.6], dir: [0.8, -0.6, 0.1], palm: [0, 0.2, -1], f: 'cup' }),
  fL: { at: [0.15, 0, 0], yaw: 10 }, fR: { at: [-0.15, 0, 0], yaw: -10 } }), { k: 0.35, sway: 0.003, br: 0.6, rootK: 0.1 });
attitude('idle_agent2', P(STAND, { hip: [0, 0.972, 0], spine: [-3, 0, 0], head: [3, 0, 0], sh: [0, -4, 0, -4],
  L: H([0.25, 0.93, 0.0], { f: 'loose' }), R: H([-0.25, 0.93, 0.0], { f: 'loose' }),
  fL: { at: [0.16, 0, 0], yaw: 10 }, fR: { at: [-0.16, 0, 0], yaw: -10 } }), { k: 0.4, sway: 0.004, br: 0.6, rootK: 0.1, free: 1 });
// Morpheus: poised, chest open, hands clasped behind the back.
attitude('idle_poised', P(STAND, { hip: [0, 0.97, 0], rot: [-2, 0, 0], spine: [-6, 0, 0], head: [-2, 0, 0], sh: [0, -6, 0, -6],
  L: W([0.04, 1.0, -0.17], { pole: [1, -0.2, -0.5], dir: [-1, -0.3, 0], palm: [0, 0, -1], f: 'loose' }),
  R: W([-0.05, 1.01, -0.2], { pole: [-1, -0.2, -0.5], dir: [1, -0.3, 0], palm: [0, 0, 1], f: 'cup' }),
  fL: { at: [0.17, 0, 0.02], yaw: 12 }, fR: { at: [-0.17, 0, -0.02], yaw: -12 } }), { k: 0.6, sway: 0.006, rootK: 0.3 });
// Cypher: loose slouch, weight on one leg, thumbs in pockets.
attitude('idle_loose', P(STAND, { hip: [-0.05, 0.95, 0.02], rot: [-5, 8, -5], spine: [12, -6, 7], head: [2, 0, 6], sh: [-3, 8, 2, 6],
  L: Pv_([0.2, 0.98, 0.1], { pole: [1, -0.2, -0.6], dir: [-0.3, -1, 0.2], palm: [-1, 0, 0], f: 'loose' }),
  R: H([-0.25, 0.93, 0.05], { f: 'relaxed' }),
  fL: { at: [0.2, 0, 0.14], yaw: 22 }, fR: { at: [-0.12, 0, -0.04], yaw: -8 } }), { k: 1.4, sway: 0.02, rootK: 1, tex: 'rm_gestic_listen_relaxed_01' });
// Oracle: homely, hands folded at the waist, soft shoulders.
attitude('idle_homely', P(STAND, { hip: [0.02, 0.955, 0], rot: [3, 0, 2], spine: [8, 0, -2], head: [0, 0, 5], sh: [-2, 6, -2, 6],
  L: W([0.05, 1.06, 0.2], { pole: [1, -0.6, -0.4], dir: [-1, -0.1, 0.2], palm: [0, 0.3, -1], f: 'cup' }),
  R: W([-0.05, 1.08, 0.22], { pole: [-1, -0.6, -0.4], dir: [1, -0.1, 0.2], palm: [0, 0.3, -1], f: 'cup' }),
  fL: { at: [0.12, 0, 0.03], yaw: 14 }, fR: { at: [-0.12, 0, -0.02], yaw: -12 } }), { k: 1.1, sway: 0.015, tex: 'rf_idle_neutral_02', mod: (s, u) => { s.spine[0] += 1.5 * S(u, 2); } });
// Neo: guarded, slightly closed.
attitude('idle_guarded', P(STAND, { hip: [0.01, 0.965, 0], rot: [1, -6, 0], spine: [5, 3, 0], head: [5, 0, 0], sh: [1, 5, 1, 5],
  L: H([0.23, 0.93, 0.06], { f: 'relaxed' }), R: H([-0.23, 0.93, 0.05], { f: 'relaxed' }),
  fL: { at: [0.13, 0, 0.06], yaw: 6 }, fR: { at: [-0.13, 0, -0.05], yaw: -14 } }), { k: 0.9, free: 1 });
// Trinity: alert, weight cocked, one hand near the hip.
attitude('idle_alert', P(STAND, { hip: [0.035, 0.96, 0], rot: [0, -10, 4], spine: [0, 6, -5], head: [3, 0, -2],
  L: Pv_([0.21, 1.04, 0.02], { pole: [1, 0, -0.8], dir: [-0.2, -0.6, 0.8], palm: [-1, 0, 0], f: 'relaxed' }),
  R: H([-0.23, 0.94, 0.04], { f: 'relaxed' }),
  fL: { at: [0.1, 0, -0.04], yaw: 8 }, fR: { at: [-0.15, 0, 0.1], yaw: -22 } }), { k: 0.8, tex: 'rf_idle_neutral_01' });
// Eager (Mouse, Tank): bouncy.
attitude('idle_eager', P(STAND, { hip: [0, 0.95, 0], rot: [3, 0, 0], spine: [5, 0, 0], head: [-3, 0, 0],
  L: H([0.16, 1.08, 0.24], { pole: [0.8, -1, -0.3], f: 'loose' }), R: H([-0.14, 1.1, 0.26], { pole: [-0.8, -1, -0.3], f: 'loose' }),
  fL: { at: [0.16, 0, 0.05], yaw: 12 }, fR: { at: [-0.16, 0, -0.05], yaw: -12 } }), { k: 1.5, sway: 0.025, rootK: 1.2, tex: 'rm_idle_nervous_01', mod: (s, u) => { s.hip[1] += 0.008 * S(u, 6); } });
// Heavy build: wide and planted.
attitude('idle_heavy', P(STAND, { hip: [0, 0.96, 0], spine: [-2, 0, 0], sh: [2, 0, 2, 0],
  L: H([0.32, 0.96, 0.05], { pole: [1, 0, -1], f: 'loose' }), R: H([-0.32, 0.96, 0.05], { pole: [-1, 0, -1], f: 'loose' }),
  fL: { at: [0.2, 0, 0], yaw: 14 }, fR: { at: [-0.2, 0, 0], yaw: -14 } }), { k: 0.8, free: 1 });
// Elderly.
attitude('idle_old', P(STAND, { hip: [0, 0.93, -0.02], rot: [8, 0, 0], spine: [16, 0, 0], head: [4, 0, 0], sh: [0, 8, 0, 8],
  L: H([0.22, 0.95, 0.12]), R: H([-0.22, 0.95, 0.12]), fL: { at: [0.13, 0, 0.02], yaw: 12 }, fR: { at: [-0.13, 0, 0], yaw: -12 } }), { k: 0.8, free: 1 });
function Pv_(at, o) { return { at, sp: 'p', ...o }; }

// Occasional fidgets layered over idles by the runtime.
const fidget = (name, src, a, b) => variant(name, m => { const s = mocap(src).cut(a, b).center(0).ground(); m.dur = s.dur; return planted(s.retime(s.dur, 15)); }, { dur: b - a, upper: true });
fidget('fid_look', 'rm_idle_look_around_01', 0.3, 4.4);
fidget('fid_neck', 'rm_idle_roll_head_01', 0.8, 6.5);
fidget('fid_head', 'rm_idle_scratch_head_01', 0.4, 4.6);
fidget('fid_face', 'rm_idle_touch_face_01', 0.5, 5.5);
fidget('fid_arms', 'rm_idle_shake_arms_01', 0.2, 3.5);
fidget('fid_hair', 'rf_idle_touch_hair_01', 0.4, 4.5);
fidget('fid_look_f', 'rf_idle_look_around_01', 0.3, 4.2);
