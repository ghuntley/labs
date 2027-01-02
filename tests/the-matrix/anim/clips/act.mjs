// Acting loops: conversation, sitting, lying and other held states.
import { def, variant, section, auto, loopOf, busiest, live, planted, breathe, nudge, S, P, mir, STAND, SIT, KNEEL, DOWN, PRONE, CROUCH, H, W, Hd, O, Mv, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  add, sub, mul, mix, mocap, texture, over, upper, posture, solve, edit, hq, B, CH, UPPER, ARMS_MASK, maskOf, hold, gen, take, env, clamp, lerp, smooth, lq, setL, Q, sk, wp, wq, pos, setHand } from './common.mjs';
import { DEAD_B, DEAD_F, lying } from './react.mjs';
section('act');

const TEX = [B.spine, B.chest, B.upperChest, B.neck, B.head, B.shoulderL, B.shoulderR];
const both = (f) => ({ L: f(1, 'L'), R: f(-1, 'R') });

// ---------------------------------------------------------------- conversation
const talk = (name, src, o = {}) => (o.hidden ? variant : def)(name, m => {
  const len_ = o.len || 8;
  const s = auto(src, len_, { fps: 20, gapW: 1.5, ...o });
  if (o.post) posture(s, o.post);
  return planted(s);
}, { dur: o.len || 8, loop: true, upper: true, kind: 'talk' });
talk('talk', 'rm_gestic_talk_neutral_01');
talk('talk_2', 'rm_gestic_talk_neutral_02', { hidden: 1 });
talk('talk_calm', 'rm_gestic_talk_relaxed_01');
talk('talk_intense', 'rm_gestic_talk_excited_01', { len: 6 });
talk('talk_angry', 'rm_gestic_talk_angry_01', { len: 6, damp: 0.5 });
talk('talk_explain', 'rm_gestic_presentation_right_01');
talk('talk_cool', 'rm_gestic_talk_cool', { hidden: 1 });
talk('talk_nervous', 'rm_gestic_talk_nervous_01', { hidden: 1, len: 6 });
talk('talk_sad', 'rm_gestic_talk_sad_01', { hidden: 1, len: 6 });
talk('talk_sure', 'rm_gestic_talk_self_assured_02', { hidden: 1, damp: 0.5 });
talk('talk_f', 'rf_gestic_talk_neutral_01', { hidden: 1 });
talk('talk_f_calm', 'rf_gestic_talk_relaxed_01', { hidden: 1 });
talk('talk_f_angry', 'rf_gestic_talk_angry_01', { hidden: 1, len: 6 });
talk('talk_f_intense', 'rf_gestic_talk_excited_01', { hidden: 1, len: 6 });
talk('talk_f_sure', 'rf_gestic_talk_self-assured_02', { hidden: 1 });
talk('talk_f_cool', 'rf_gestic_talk_cool', { hidden: 1 });
talk('talk_f_nervous', 'rf_gestic_talk_nervous_01', { hidden: 1, len: 6 });
talk('talk_f_sad', 'rf_gestic_talk_sad_01', { hidden: 1, len: 6 });
talk('talk_calm2', 'rm_gestic_talk_relaxed_02', { hidden: 1 });
talk('talk_angry2', 'rm_gestic_talk_angry_02', { hidden: 1, len: 6, damp: 0.5 });
talk('listen', 'rm_gestic_listen_neutral_01', { calm: true });
talk('listen_f', 'rf_gestic_listen_neutral_01', { hidden: 1, calm: true });

// ---------------------------------------------------------------- standing holds
const idleBase = (src = 'rm_idle_neutral_01', len_ = 6, at = 2) => loopOf(src, at, len_, { fps: 15 });
const CROSSED = P(STAND, { spine: [-3, 0, 0],
  L: H([-0.1, 1.27, 0.17], { pole: [0.6, -1, 0.6], dir: [-1, 0.15, -0.5], palm: [0, 0, -1], f: 'relaxed' }),
  R: H([0.12, 1.25, 0.2], { pole: [-0.6, -1, 0.6], dir: [1, 0.2, -0.5], palm: [0, 0.3, -1], f: 'cup' }),
  fL: { at: [0.16, 0, 0.03], yaw: 10 }, fR: { at: [-0.16, 0, -0.03], yaw: -10 } });
const held = (name, spec, o = {}) => def(name, m => { const s = live(m.dur, spec, (sp, u, t) => { breathe(sp, u, o.br ?? 1.2, Math.max(1, Math.round(m.dur / 3.5))); if (o.sway !== 0) { sp.hip = add(sp.hip, [(o.sway ?? 0.01) * S(u), 0, 0]); } o.mod?.(sp, u, t); },
  { fps: o.fps || 15, tex: o.tex === null ? null : o.tex || 'rm_idle_neutral_02', texK: o.k ?? 0.8, texBones: o.bones || TEX, life: o.life }); return o.noPlant ? s : planted(s); },
  { dur: o.dur || 6, ...(o.meta || {}) });
// Weight drifts from one leg to the other and the head wanders now and then.
const drift = (s, u, k = 1) => {
  const w = Math.tanh(2.5 * S(u)) * k;
  s.hip = add(s.hip, [0.025 * w, -0.006 * Math.abs(w), 0]); s.rot = add(s.rot, [0, 3 * w, -2.5 * w]); s.spine = add(s.spine, [0, -2 * w, 3.5 * w]);
  s.head = add(s.head || [0, 0, 0], [2 * wob(u, 2, 3) * k, 10 * env(u, 0.55, 0.62, 0.75, 0.83) * k - 6 * env(u, 0.15, 0.22, 0.3, 0.38) * k, 2 * w]);
};
held('arms_crossed', CROSSED, { dur: 12, fps: 12, sway: 0, mod: (s, u) => drift(s, u), meta: { upper: true } });
held('hands_hips', P(STAND, { spine: [-4, 0, 0], ...both(g => Pv([0.19 * g, 1.08, 0.0], { pole: [g, 0.1, -0.5], dir: [-0.3 * g, -0.6, 0.8], palm: [-g, 0, 0], f: 'relaxed' })),
  fL: { at: [0.18, 0, 0], yaw: 12 }, fR: { at: [-0.18, 0, 0], yaw: -12 } }), { dur: 12, fps: 12, sway: 0, mod: (s, u) => drift(s, u), meta: { upper: true } });

// ---------------------------------------------------------------- sitting
const SEAT = 0.45;
// Lower Rocketbox's tall seat to 0.45 m, keeping feet planted.
function seat(s, o = {}) {
  const y0 = s.f[0].p[1], dy = (o.y ?? 0.585) - y0;
  return over(s, 1, (e, k, t, p) => { e.move([0, dy, o.z || 0]); o.fn?.(e, t, p); }, o.pinHands ? { fL: 1, fR: 1, L: 1, R: 1 } : { fL: 1, fR: 1 });
}
const sitDef = (name, fn, o = {}) => (o.hidden ? variant : def)(name, m => planted(fn(m)), { dur: 8, loop: true, seat: SEAT, kind: 'sit', ...o });
sitDef('sit', m => seat(loopOf('rm_sit_chair_idle_neutral_01', 2, m.dur, { fps: 15, ground: false })));
sitDef('sit_2', m => seat(loopOf('rm_sit_chair_idle_relaxed_01', 3, m.dur, { fps: 15, ground: false })), { hidden: true });
sitDef('sit_f', m => seat(loopOf('rf_sit_chair_idle_neutral_01', 2, m.dur, { fps: 15, ground: false })), { hidden: true });
sitDef('sit_3', m => seat(loopOf('rm_sit_chair_idle_neutral_02', 2, m.dur, { fps: 15, ground: false })), { hidden: true });
sitDef('sit_4', m => seat(loopOf('rm_sit_chair_idle_waiting_01', 2, m.dur, { fps: 15, ground: false })), { hidden: true });
sitDef('sit_f2', m => seat(loopOf('rf_sit_chair_idle_neutral_01', 5, m.dur, { fps: 15, ground: false, mirror: true })), { hidden: true });
// Small things seated people do while they wait.
const sitFid = (name, src, a, b) => variant(name, m => planted(seat(mocap(src).cut(a, b).center(0).retime(b - a, 15))), { dur: b - a, upper: true, seat: SEAT, kind: 'sit' });
sitFid('fid_sit_look', 'rm_sit_chair_idle_look_around', 0.5, 7.5);
sitFid('fid_sit_head', 'rm_sit_chair_idle_scratch_head', 1.0, 6.0);
sitFid('fid_sit_face', 'rm_sit_chair_idle_touch_face', 0.6, 6.8);
sitFid('fid_sit_think', 'rm_sit_chair_gestic_thoughtful', 0.5, 8.5);
sitFid('fid_sit_neck', 'rm_sit_chair_idle_roll_head', 0.8, 7.5);
sitFid('fid_sit_look_f', 'rf_sit_chair_idle_look_around', 0.3, 6.8);
sitFid('fid_sit_face_f', 'rf_sit_chair_idle_touch_face', 0.4, 4.2);
sitFid('fid_sit_think_f', 'rf_sit_chair_gestic_thoughtful', 0.8, 8.5);
sitDef('sit_table', m => seat(loopOf('rm_sit_table_idle_neutral_02', 2, m.dur, { fps: 15, ground: false }), { pinHands: 1 }), {});
// Seated conversation: standing gestures carried onto a seated body.
function sitTalk(src, base = 'rm_sit_chair_breathe_01') {
  return m => {
    const s = seat(loopOf(base, 1, m.dur, { fps: 20, ground: false }));
    const t = auto(src, m.dur, { fps: 20 });
    const mask = maskOf('chest', 'upperChest', 'neck', 'head', 'shoulder*', 'upperArm*', 'foreArm*', 'hand*'); mask[B.chest] = 0.5;
    // keep the hands above the lap
    s.each((p, tt, i) => { const o = t.f[Math.min(i, t.n - 1)]; const keep = p.clone(); p.blend(o, 0.85, mask, false);
      edit(p, e => { for (const k of ['L', 'R']) { const a = e.saved[k].at; if (a[1] < 0.85) e.reach(k, [a[0] * 0.9, 0.85 + (a[1] - 0.85) * 0.3 - 0.12, Math.max(a[2], 0.2) + 0.08]); } }, {}); });
    return s.closeLoop(0.3);
  };
}
sitDef('sit_talk', sitTalk('rm_gestic_talk_neutral_01'), { dur: 6 });
sitDef('sit_talk_f', sitTalk('rf_gestic_talk_neutral_01', 'rf_sit_chair_idle_neutral_01'), { dur: 6, hidden: true });
for (const [fam, src] of [['calm', 'relaxed_01'], ['sure', 'self_assured_02'], ['angry', 'angry_01'], ['intense', 'excited_01'], ['sad', 'sad_01'], ['nervous', 'nervous_01'], ['cool', 'cool']])
  sitDef('sit_talk_' + fam, sitTalk('rm_gestic_talk_' + src), { dur: 6, hidden: true });
for (const [fam, src] of [['calm', 'relaxed_01'], ['sure', 'self-assured_02'], ['angry', 'angry_01'], ['intense', 'excited_01'], ['sad', 'sad_01']])
  sitDef('sit_talk_f_' + fam, sitTalk('rf_gestic_talk_' + src, 'rf_sit_chair_idle_neutral_01'), { dur: 6, hidden: true });

// ================================================================ authored loops
import { KL, anim, K, wob, keep, moved, hand, pairH, grab, findLoop, built, jit, bump, add4, HAND_POSES, specFrom, spaceAt, legs, xf } from './common.mjs';
import * as Bd from './body.mjs';
const { st, cR, cL, c2, hR, hL, h2, wR, wL, w2, gR, gL, g2, feet, NOLOOK, seat: sit, SEAT: SITP } = Bd;
const TEXH = [B.spine, B.chest, B.upperChest, B.neck, B.head];
const TEXS = [B.spine, B.chest, B.upperChest];
const SITM = { seat: SEAT, kind: 'sit' };
const loop = (name, dur, fn, meta = {}) => (meta.hidden ? variant : def)(name, fn, { dur, loop: true, ...meta });
// Breathing loop with mocap micro-motion on the torso.
const still = (name, dur, spec, o = {}) => loop(name, dur, m => {
  const s = live(m.dur, spec, (sp, u, t) => { breathe(sp, u, o.br ?? 1.3, Math.max(1, Math.round(m.dur / 3.5))); o.mod?.(sp, u, t); },
    o.tex === null ? { fps: o.fps || 15, life: o.life ?? 0 } : { fps: o.fps || 15, tex: o.tex || 'rm_sit_chair_breathe_01', texAt: o.texAt ?? 1, texK: o.k ?? 0.8, texBones: o.bones || TEXH });
  return o.plant === false ? s : planted(s);
}, o.meta || {});
const keyed = (name, dur, keys, o = {}) => loop(name, dur, m => {
  const s = KL(m, typeof keys === 'function' ? keys(m) : keys, { fps: o.fps || 20, ...(o.opt || {}) });
  if (o.tex !== null) texture(s, mocap(o.tex || 'rm_idle_neutral_02').cut(2, 2 + m.dur), o.k ?? 0.6, o.bones || TEXS);
  o.post?.(s);
  return o.plant === false ? s : planted(s);
}, o.meta || {});
// Finger chatter for typing.
const tap = (u, n, seed) => { const f = [...HAND_POSES.type]; for (let i = 1; i < 5; i++) f[i] = 0.3 + 0.3 * Math.max(0, S(u, n + i * 2, seed + i * 0.23)) ** 2; return f; };
const typing = (sp, u, n = 8) => {
  sp.L.f = tap(u, n, 0.1); sp.R.f = tap(u, n + 1, 0.6);
  nudge(sp.L, [0.015 * S(u, 2), 0.006 * S(u, n), 0.012 * S(u, 3, 0.2)]); nudge(sp.R, [0.015 * S(u, 3, 0.4), 0.006 * S(u, n + 1, 0.3), 0.012 * S(u, 2, 0.7)]);
};

// ---------------------------------------------------------------- seated
still('sit_slump', 6, Bd.SLUMP, { br: 2.5, tex: null, meta: SITM });
// Typing comes in bursts, with pauses to read the screen.
const burst = u => 1 - Math.max(env(u, 0.3, 0.34, 0.44, 0.48), env(u, 0.78, 0.81, 0.86, 0.89));
const typeWork = (s, u, n) => {
  const k = burst(u), rest_ = 1 - k;
  typing(s, u, n);
  if (rest_ > 0) for (const h of ['L', 'R']) { s[h].f = s[h].f.map((v, i) => lerp(v, HAND_POSES.type[i], rest_)); nudge(s[h], [0, 0.012 * rest_, -0.02 * rest_]); }
  s.head = [3 * S(u, 4) * k - 6 * rest_, 6 * wob(u, 2, 2) + 8 * S(u, 3) * rest_, 0];
  s.spine = add(s.spine, [1 - 4 * rest_, 2 * S(u, 2), 0]);
};
still('sit_type', 10, sit({ ch: { look: 0.4 } }, Bd.DESK), { fps: 24, tex: null, mod: (s, u) => typeWork(s, u, 25), meta: SITM });

// Eating: scoop, lift, chew.
{
  const base = sit({ look: [0, 0.8, 0.6], lookW: 0.8, ch: { look: 0.3 }, L: wL([-0.2, 0.8, 0.38], { dir: [0.4, 0, 1], palm: DN, f: 'relaxed' }) }, Bd.DESK);
  const plate = (dx = 0, dz = 0) => gR([-0.06 + dx, 0.82, 0.46 + dz], { dir: [0.7, -0.3, 0.7], palm: [0.3, -1, 0], f: 'grip', pole: [-1, -0.6, -0.3] });
  const mouth = hR([-0.05, 1.6, 0.2], { grip: 1, dir: [0.8, 0.3, -0.4], palm: [0, 0.6, -0.8], f: 'grip', pole: [-0.8, -1, 0] });
  const e = (o) => sit(o, base);
  const k0 = e({ R: plate() });
  const up = (x = 0, o = {}) => e({ R: plate(0.01, 0), look: [x, 1.2, 3], lookW: 0.8, ch: { look: 0.9 }, ...o });
  const bite = (t, o = {}) => [[t, e({ R: mouth, spine: [20, 0, 0], head: [6, 0, 0], ch: { mouth: 0.6 }, ...o })], [t + 0.25, e({ R: moved(mouth, [0, 0, 0.05]), spine: [18, 0, 0], ch: { mouth: 0 }, ...o })]];
  const chew = spans => s => s.each((p, t) => { for (const [a, z] of spans) if (t > a && t < z) p.c[CH.mouth] = 0.12 * Math.max(0, Math.sin(t * 11)) * Math.min(1, (z - t) / 0.5); });
  keyed('sit_eat', 14, [[0, k0], [0.5, e({ R: plate(0.03, 0.04) })], [0.9, e({ R: plate(-0.02, -0.02) })], ...bite(1.6),
    [2.5, up()], [3.6, up(0.6)], [4.6, e({ R: plate(0.01, 0.03) })], [5.1, e({ R: plate(-0.03, 0.02) })], [5.5, e({ R: plate(0.02, -0.01) })], ...bite(6.1),
    [7.1, up(-0.5, { spine: [10, 0, 0] })], [8.6, up(-0.2, { spine: [10, 0, 0], head: [6, 0, 0] })], [9.0, up(-0.2, { spine: [10, 0, 0] })], [10.4, up(0.4, { spine: [12, 0, 0] })],
    [11.3, e({ R: plate(0.0, 0.02) })], [12.0, e({ R: plate(0.04, 0.0) })], [12.8, e({ R: plate(-0.02, 0.03) })]],
  { meta: SITM, fps: 15, post: chew([[1.9, 4.4], [6.4, 8.8]]) });
  // A slower eater who sits back between bites and talks with the free hand.
  const wave = (y = 0) => wL([-0.2, 0.95 + y, 0.36], { dir: [0.3, 0.3, 1], palm: [0.5, 1, 0], f: 'open' });
  keyed('sit_eat2', 12, [[0, up(0.3)], [1.2, up(0.4, { L: wave() })], [1.7, up(0.4, { L: wave(0.05) })], [2.3, up(0.3, { L: wave(-0.02) })], [3.0, up(0.2)],
    [3.8, k0], [4.3, e({ R: plate(0.03, 0.03) })], [4.7, e({ R: plate(-0.02, 0) })], ...bite(5.4), [6.4, up(-0.3)], [8.0, up(-0.4, { head: [8, 0, 0] })], [8.4, up(-0.4)],
    [9.2, e({ R: plate(0.02, 0.02) })], ...bite(9.9), [10.9, up(0.1)]],
  { meta: { ...SITM, hidden: true }, fps: 15, post: chew([[5.7, 8.5], [10.2, 11.8]]) });
}
// Driving: hands on a wheel centred 0.85 m up, 0.45 m forward.
still('sit_drive', 6, sit({ ch: { look: 0.8 } }, Bd.DRIVE), { tex: null, fps: 15, mod: (s, u) => {
  const a = 0.18 * wob(u, 1, 3), c = [0, 0.85, 0.46];
  for (const [h, g] of [['L', 1], ['R', -1]]) { const x = 0.17 * g, y = 0.03; s[h].at = [c[0] + x * Math.cos(a) - y * Math.sin(a), c[1] + x * Math.sin(a) + y * Math.cos(a), c[2]]; }
  s.head = [0, 8 * wob(u, 1, 5), 0]; s.spine = add(s.spine, [0, 0, 2 * a * 5]);
}, meta: SITM });
// Astride a motorcycle (seat 0.8).
still('ride', 4, P(STAND, { hip: [0, 0.92, -0.05], rot: [18, 0, 0], spine: [14, 0, 0], look: [0, 1.5, 6], lookW: 1,
  ...g2([-0.3, 1.08, 0.42], { dir: [0, -0.2, 1], palm: DN, pole: [-1, -0.5, -0.2] }),
  fL: { at: [0.3, 0, 0.12], yaw: 20, pole: [0.8, 0.2, 1] }, fR: Air([-0.24, 0.42, 0.05], { pitch: 10, pole: [-0.8, 0.2, 1] }) }), { tex: null, plant: false, meta: { seat: 0.8, kind: 'sit' } });

still('sit_bound', 10, Bd.SBOUND, { br: 4, tex: null, mod: (s, u) => {
  // now and then a tired pull against the cuffs
  const tug = Math.max(bump(u, 0.3, 0.42), bump(u, 0.72, 0.8) * 0.7), w = S(u, 20) * tug;
  breathe(s, u, 3, 7); s.head = add(s.head, [3 * S(u, 2) - 10 * tug, 6 * wob(u, 2, 1) + 12 * tug, 2 * S(u, 2, 0.3)]);
  s.spine = add(s.spine, [-6 * tug, 6 * w, 3 * w]); s.sh = add4(s.sh, [6 * tug, -4 * tug, 6 * tug, -4 * tug]); nudge(s.L, [0.005 * S(u, 5) + 0.01 * w, 0, 0]); nudge(s.R, [0.01 * w, 0, 0]);
}, meta: { ...SITM, face: 'pain' } });
still('sit_offer', 4, Bd.SOFFER, { br: 0.8, k: 0.4, bones: TEXH, mod: (s, u) => { nudge(s.L, [0, 0.004 * S(u), 0]); nudge(s.R, [0, 0.004 * S(u), 0]); }, meta: { ...SITM, keepHands: 1 } });
still('sit_floor', 12, Bd.FLOOR, { br: 1.5, k: 1, plant: false, fps: 12, mod: (s, u) => { const w = S(u); s.head = [4 * env(u, 0.4, 0.5, 0.65, 0.75), 10 * wob(u, 2, 4), 0]; s.spine = add(s.spine, [2 * S(u, 2), 3 * w, 3 * w]); }, meta: { seat: 0, kind: 'floor' } });
still('meditate', 6, P(Bd.LOTUS, { head: [8, 0, 0], ch: { look: 0.5 } }), { br: 2, tex: null, plant: false, meta: { seat: 0, kind: 'floor' } });
// Braced on the floor hauling a rope.
still('sit_brace', 2, P(Bd.FLOOR, { hip: [0, 0.14, -0.1], rot: [-25, 0, 0], spine: [15, 0, 0], look: [0, 0.6, 3], lookW: 1, ch: { look: 0.3 },
  R: gR([-0.03, 0.62, 0.42], { dir: [0.3, 0.2, 1], palm: [1, -0.3, 0], pole: [-1, -0.6, -0.3] }), L: gL([-0.03, 0.6, 0.28], { dir: [0.3, 0.2, 1], palm: [1, -0.3, 0], pole: [-1, -0.6, -0.3] }),
  fL: { at: [0.25, 0, 0.62], yaw: 10, pitch: -20, pole: [0.4, 1, 0.3] }, fR: { at: [-0.25, 0, 0.6], yaw: -10, pitch: -20, pole: [-0.4, 1, 0.3] } }),
{ tex: null, plant: false, fps: 20, mod: (s, u) => { const a = S(u, 2); s.rot = add(s.rot, [-3 * a, 0, 0]); nudge(s.L, [0, 0, 0.03 * a]); nudge(s.R, [0, 0, 0.03 * a]); }, meta: { seat: 0, kind: 'floor', face: 'effort' } });

// ---------------------------------------------------------------- lying
const LIEM = { seat: Bd.BED, kind: 'lie', noik: 1 }, CHM = { seat: 0.6, kind: 'chair', noik: 1 };
still('lie', 6, Bd.LIE, { br: 2, tex: null, plant: false, fps: 10, mod: (s, u) => { s.head = add(s.head, [0, 6 * S(u), 0]); nudge(s.L, [0, 0.008 * S(u, 2), 0]); }, meta: LIEM });
still('lie_front', 6, Bd.LIEF, { br: 2, tex: null, plant: false, fps: 10, meta: LIEM });
still('lie_chair', 12, Bd.CHAIR, { br: 2, tex: null, plant: false, fps: 10, mod: (s, u) => {
  // a restless turn of the head and a tightening of the hands
  const a = env(u, 0.2, 0.27, 0.4, 0.48), b = env(u, 0.65, 0.7, 0.8, 0.88);
  s.head = add(s.head, [2 * b, 3 * S(u, 2) + 12 * a - 9 * b, 3 * a]);
  s.L.f = mix(HAND_POSES.relaxed, HAND_POSES.grip, 0.6 * b); s.R.f = mix(HAND_POSES.relaxed, HAND_POSES.grip, 0.6 * a);
}, meta: CHM });
for (const [n, sp] of [['dead_back', DEAD_B], ['dead_front', DEAD_F]]) def(n, m => { const s = hold(solve(sp), m.dur, 2); s.loop = true; return s.ch('face', 1); }, { noik: 1, face: 'sleep', kind: 'down' });
// Other ways bodies lie, for corpses placed in the background.
for (const [n, f] of [['dead_back2', () => lying('u1_Death01', 1.75, { slack: 0.2 })], ['dead_back3', () => lying('u2_Hit_Knockback', 0.73, { mirror: true, slack: 0.3 })], ['dead_back4', () => solve(mir(DEAD_B))], ['dead_front2', () => solve(mir(DEAD_F))]])
  variant(n, m => { const s = hold(f(), m.dur, 2); s.loop = true; return s.ch('face', 1); }, { dur: 1, loop: true, noik: 1, face: 'sleep', kind: 'down' });

// ---------------------------------------------------------------- kneeling and cowering
still('kneel', 12, Bd.KNEEL1, { plant: false, tex: 'rm_idle_neutral_02', k: 0.8, fps: 12, mod: (s, u) => { const w = S(u), l = env(u, 0.45, 0.55, 0.7, 0.8); s.hip = add(s.hip, [0.012 * w, -0.012 * l, -0.01 * l]); s.spine = add(s.spine, [-3 * l, 3 * w, 2 * w]); s.head = [0, 8 * wob(u, 2, 6), 0]; }, meta: { kind: 'kneel', noik: 1 } });
still('kneel_both', 6, P(Bd.KNEEL2, { hip: [0, 0.48, -0.1], rot: [8, 0, 0], spine: [14, 0, 0], head: [8, 0, 0], ...w2([-0.15, 0.38, 0.12], { dir: [0.2, -0.6, 1], palm: DN }) }), { plant: false, br: 2, tex: 'rm_idle_neutral_02', meta: { kind: 'kneel', noik: 1 } });
export const COWER = P(STAND, { hip: [0, 0.6, -0.2], rot: [16, 0, 0], spine: [24, 0, 0], look: [0, 1.3, 3], lookW: 0.5, head: [10, 0, 0], sh: [10, 10, 10, 10], ch: { look: 0.3 },
  R: hR([-0.1, 1.76, 0.1], { dir: [0.7, 0.6, 0.2], palm: [0.3, -0.5, -0.8], f: 'open', pole: [-0.4, -1, 0.6] }),
  L: hL([-0.12, 1.7, 0.16], { dir: [0.6, 0.8, 0], palm: [0, 0, 1], f: 'open', pole: [-0.4, -1, 0.5] }),
  fL: { at: [0.16, 0, 0.04], yaw: 10 }, fR: { at: [-0.16, 0, -0.22], yaw: -15, pitch: 35 } });
still('cower', 3, COWER, { tex: null, fps: 20, mod: (s, u) => { breathe(s, u, 4, 3); s.spine = add(s.spine, [1.5 * S(u, 3), 4 * wob(u, 1, 2), 1.5 * S(u, 7)]); s.head = add(s.head, [0, 10 * wob(u, 1, 3), 0]); nudge(s.L, [0.008 * S(u, 11), 0.008 * S(u, 9), 0]); nudge(s.R, [0.008 * S(u, 10, 0.3), 0.008 * S(u, 8), 0]); }, meta: { face: 'fear', kind: 'kneel' } });

// ---------------------------------------------------------------- dancing
function dance(src, dur, o = {}) {
  return m => {
    const [a, b] = findLoop(src, dur * 0.85, dur * 1.2, { from: o.from ?? 1 });
    const s = loopOf(src, a, b - a, { dur, fps: 30, close: 0.3, damp: 0.7, amp: o.amp });
    if (o.post) posture(s, o.post);
    return s.ch('look', 0.5).contacts(null, 0.05, 0.5);
  };
}
def('dance', dance('rm_dancing_aggressive', 3.2, { amp: 1.15 }), { dur: 3.2 });
variant('dance_f', dance('rf_dancing_cool', 3.2, { amp: 1.3 }), { dur: 3.2, loop: true });
def('dance2', dance('rf_dancing_neutral', 2.4, { amp: 1.3, from: 5 }), { dur: 2.4 });
variant('dance2_m', dance('rm_dancing_cool', 2.4, { amp: 1.1, from: 5 }), { dur: 2.4, loop: true });
variant('dance3', dance('rm_dancing_neutral', 2.8, { amp: 1.3, from: 3 }), { dur: 2.8, loop: true });
variant('dance3_f', m => dance('rf_dancing_cool', 2.8, { amp: 1.3, from: 7 })(m).mirror(), { dur: 2.8, loop: true });

// ---------------------------------------------------------------- standing work
const CONSOLE = st({ hip: [0, 0.95, -0.04], rot: [8, 0, 0], spine: [12, 0, 0], look: [0, 1.3, 1.4], lookW: 0.9, ch: { look: 0.5 },
  ...w2([-0.13, 1.07, 0.4], { dir: [0.15, -0.1, 1], palm: DN, f: 'type', pole: [-0.6, -1, -0.5] }), fL: { at: [0.15, 0, 0.05], yaw: 8 }, fR: { at: [-0.15, 0, -0.05], yaw: -10 } });
still('type', 10, CONSOLE, { fps: 24, tex: null, mod: (s, u) => { typeWork(s, u, 25); s.head[0] += 4; s.hip = add(s.hip, [0.012 * S(u, 2), 0, 0]); } });
{
  const at_ = (side, x, z, o = {}) => hand(side, [-x, 1.07, z], { dir: [0.2, -0.2, 1], palm: DN, f: 'point', pole: [-0.6, -1, -0.5], ...o });
  const op = (r, l, o = {}) => st({ R: r, L: l, ...o }, CONSOLE);
  const k0 = op(at_('R', 0.15, 0.42, { f: 'type' }), at_('L', 0.18, 0.4, { f: 'flat' }));
  const knob = (x, z, tw) => at_('R', x, z, { f: 'pinch', dir: [0.2, -0.5, 1], palm: [tw, -1, -0.3] });
  keyed('operate', 6, [[0, k0],
    [0.7, op(at_('R', 0.3, 0.48, { f: 'point' }), k0.L, { spine: [14, -8, 0], look: [-0.3, 1.05, 0.6] })],
    [0.9, op(moved(at_('R', 0.3, 0.48, { f: 'point' }), [0, -0.02, 0]), k0.L, { spine: [14, -8, 0], look: [-0.3, 1.05, 0.6] })],
    [1.6, op(knob(0.1, 0.46, 0.3), at_('L', 0.25, 0.46, { f: 'type' }), { spine: [16, 0, 0], look: [0, 1.05, 0.6] })],
    [2.3, op(knob(0.1, 0.46, -0.5), at_('L', 0.22, 0.44, { f: 'type' }), { spine: [16, 0, 0], look: [0, 1.05, 0.6] })],
    [3.2, op(at_('R', 0.18, 0.4, { f: 'flat' }), at_('L', 0.3, 0.5, { f: 'grip', palm: [1, -0.5, 0] }), { spine: [12, 8, 0], look: [0.5, 1.5, 1.4] })],
    [4.0, op(at_('R', 0.18, 0.4, { f: 'flat' }), at_('L', 0.3, 0.42, { f: 'grip', palm: [1, -0.5, 0] }), { spine: [10, 8, 0], look: [0.3, 1.6, 1.4] })],
    [4.9, op(at_('R', 0.12, 0.44, { f: 'type' }), at_('L', 0.14, 0.43, { f: 'type' }))]], { bones: TEXH });
}

// ---------------------------------------------------------------- phone
{
  const base = st({ L: hand('L', [-0.19, 1.06, 0.0], { sp: 'p', dir: [0.3, -0.6, 0.8], palm: [1, 0, 0], pole: [-1, 0.1, -0.5] }), fL: { at: [0.15, 0, 0.06], yaw: 12 }, fR: { at: [-0.14, 0, -0.04], yaw: -10 } }, Bd.PHONE);
  const g_ = (at, o = {}) => cL(at, { dir: [0.1, 0.2, 1], palm: [0.3, 1, 0], f: 'open', pole: [-0.6, -1, -0.4], ...o });
  loop('phone_talk', 8, m => {
    const s = KL(m, [[0, base], [1.2, st({ L: g_([-0.25, 1.15, 0.32]), head: [6, 5, -6], spine: [2, 4, 0] }, base)], [1.8, st({ L: g_([-0.2, 1.2, 0.3], { f: 'pinch' }), head: [10, 5, -6], spine: [3, 4, 0] }, base)],
      [2.4, st({ L: g_([-0.3, 1.12, 0.32]), head: [2, 0, -6] }, base)], [3.4, st({ head: [8, -10, -6], spine: [3, -6, 0] }, base)], [4.6, st({ head: [12, -12, -6], spine: [4, -6, 0] }, base)],
      [5.0, st({ head: [4, -10, -6], spine: [3, -5, 0] }, base)], [5.4, st({ head: [12, -8, -6], spine: [3, -4, 0] }, base)], [6.6, st({ head: [2, 6, -6] }, base)]]);
    texture(s, mocap('rm_cell_phone_talk_01').cut(3, 11), 0.6, TEXS, 0.6);
    return planted(s);
  }, { upper: true });
  // Just the arm, for layering a call over any pose.
  loop('carry_phone', 4, m => live(m.dur, Bd.PHONE, (s, u) => breathe(s, u, 0.5), { fps: 10, life: 0 }), { hidden: true });
}

// ---------------------------------------------------------------- surrender and restraint
held('hands_up', Bd.HANDS_UP, { dur: 4, meta: { upper: true, face: 'fear' }, mod: (s, u) => { nudge(s.L, [0, 0.01 * S(u, 2), 0]); nudge(s.R, [0, 0.01 * S(u, 2, 0.3), 0]); } });
held('hands_head', Bd.HANDS_HEAD, { dur: 4, bones: TEXS, meta: { upper: true } });
held('bound', Bd.BOUND, { dur: 4, meta: { upper: true, face: 'sad' }, mod: (s, u) => { s.spine = add(s.spine, [0, 3 * S(u), 0]); } });
held('offer_hands', Bd.OFFER, { dur: 4, br: 0.8, k: 0.4, meta: { upper: true, keepHands: 1, alt: { sit: 'sit_offer' } } });
held('carry', Bd.CARRY, { dur: 4, br: 1, k: 0.4, bones: TEXH, meta: { upper: true } });

// Struggling against restraint, in each posture.
function struggle(base, o = {}) {
  return m => gen(m.dur, (t, u) => {
    const s = structuredClone(base), a = S(u, 1), b = S(u, 2, 0.15), c = S(u, 3, 0.4), k = o.k ?? 1;
    s.hip = add(s.hip, [0.03 * a * k, 0.015 * Math.abs(b) * k, 0.02 * b * k]);
    s.rot = add(s.rot, [3 * b * k, 8 * a * k, 4 * a * k]);
    s.spine = add(s.spine, [10 * b * k, 18 * a * k, 8 * S(u, 1, 0.2) * k]);
    s.head = add(s.head || [0, 0, 0], [10 * S(u, 2, 0.3) * k, 25 * S(u, 1, 0.1) * k, 8 * c * k]);
    s.sh = [10 * a * k, 10 * b * k, -10 * a * k, -10 * b * k];
    const r = (o.r ?? 0.04);
    nudge(s.L, [r * a, r * b, r * c]); nudge(s.R, [r * a, -r * b, -r * c]);
    if (o.legs) { nudge(s.fL, [0.03 * a, 0.05 * Math.max(0, b), 0.05 * a]); nudge(s.fR, [0.03 * a, 0.05 * Math.max(0, -b), -0.05 * a]); }
    s.ch = { ...s.ch, look: 0, mouth: 0.3 + 0.3 * Math.max(0, b) };
    return solve(s);
  }, 30, true);
}
export const STRUGGLE = st({ hip: [0, 0.92, 0], rot: [8, 0, 0], spine: [6, 0, 0], ...NOLOOK, head: [-5, 0, 0],
  ...c2([-0.3, 1.12, -0.02], { f: 'fist', pole: [-1, 0, -0.8] }), fL: { at: [0.18, 0, 0.12], yaw: 10 }, fR: { at: [-0.18, 0, -0.1], yaw: -12 } });
const STR = { face: 'effort', noik: 1 };
def('struggle', struggle(STRUGGLE, { r: 0.06 }), { ...STR, alt: { sit: 'struggle_sit', sitbound: 'struggle_sitb', bound: 'struggle_bound', lie: 'struggle_lie', down: 'struggle_down', chair: 'struggle_chair' } });
variant('struggle_bound', struggle(st({ spine: [4, 0, 0], ...NOLOOK, head: [-8, 0, 0], ...feet(0.18) }, Bd.BOUND), { r: 0.03 }), { dur: 1.2, loop: true, ...STR });
variant('struggle_sit', struggle(sit({ spine: [4, 0, 0], ...NOLOOK, head: [-10, 0, 0], ...c2([-0.3, 1.15, 0.05], { f: 'fist', pole: [-1, 0, -0.8] }) }), { r: 0.06, k: 0.9 }), { dur: 1.2, loop: true, ...STR, ...SITM });
variant('struggle_sitb', struggle(sit({ spine: [4, 0, 0], ...NOLOOK, head: [-10, 0, 0] }, Bd.SBOUND), { r: 0.03, k: 0.9 }), { dur: 1.2, loop: true, ...STR, ...SITM });
const strLie = () => struggle(P(Bd.LIE, { ...w2([-0.42, Bd.BED + 0.16, -0.3], { f: 'fist', pole: [-0.6, 0.8, 0.3] }) }), { r: 0.05, legs: 1 });
variant('struggle_lie', strLie(), { dur: 1.2, loop: true, ...STR, ...LIEM });
variant('struggle_down', m => strLie()(m).shift(0, -Bd.BED, 0), { dur: 1.2, loop: true, ...STR, kind: 'down' });
variant('struggle_chair', struggle(P(Bd.CHAIR, { L: keep(Bd.CHAIR.L, { f: 'grip' }), R: keep(Bd.CHAIR.R, { f: 'grip' }) }), { r: 0.02, k: 0.7, legs: 1 }), { dur: 1.2, loop: true, ...STR, ...CHM });

// ---------------------------------------------------------------- attitude loops
// Back against a wall 0.3 m behind, one foot up on it.
export const LEAN = st({ hip: [0, 0.9, -0.12], rot: [-8, 0, 0], spine: [4, 0, 0], head: [4, 0, 0],
  L: H([-0.1, 1.27, 0.17], { pole: [0.6, -1, 0.6], dir: [-1, 0.15, -0.5], palm: [0, 0, -1], f: 'relaxed' }),
  R: H([0.12, 1.25, 0.2], { pole: [-0.6, -1, 0.6], dir: [1, 0.2, -0.5], palm: [0, 0.3, -1], f: 'cup' }),
  fL: { at: [0.13, 0, 0.18], yaw: 10 }, fR: Air([-0.12, 0.42, -0.2], { dir: [0, -1, 0.1], up: [0, 0.1, 1], pole: [-0.1, 0.2, 1] }) });
held('lean_wall', LEAN, { sway: 0.004, noPlant: 1, meta: { noik: 1 }, mod: (s, u) => { s.head = add(s.head, [0, 12 * wob(u, 1, 7), 0]); } });

// Smoking: a drag, then a slow exhale.
{
  const rest = cR([-0.16, 1.22, 0.26], { dir: [0.3, 0.8, 0.5], palm: [0.8, 0, -0.5], f: 'smoke', pole: [-0.5, -1, 0] });
  const drag = hR([-0.06, 1.55, 0.25], { dir: [0.35, 0.5, -0.8], palm: [0.9, 0, 0.3], f: 'smoke', pole: [-0.5, -1, 0.2], lim: 1.7 });
  const base = st({ R: rest, L: cL([0.1, 1.14, 0.2], { dir: [1, 0.1, 0], palm: [0, 0.5, -1], pole: [-0.8, -1, 0.2] }), hip: [0.02, 0.96, 0], rot: [0, -6, 2], fL: { at: [0.12, 0, -0.02], yaw: 8 }, fR: { at: [-0.16, 0, 0.1], yaw: -20 } });
  keyed('smoke', 6, [[0, base], [1.0, st({ R: moved(rest, [0, 0.02, 0]), head: [0, 8, 0] }, base)],
    [1.7, st({ R: drag, head: [4, 0, 0], ch: { look: 0.5 } }, base)], [2.6, st({ R: drag, head: [0, 0, 0], spine: [-3, 0, 0], sh: [3, 0, 3, 0], ch: { look: 0.5 } }, base)],
    [3.2, st({ R: moved(rest, [-0.04, 0.06, 0]), head: [-10, -12, 0], ch: { look: 0.4, mouth: 0.25 } }, base)], [4.2, st({ head: [-4, -10, 0], ch: { look: 0.8, mouth: 0.1 } }, base)]],
  { meta: { upper: true, events: [[3.2, 'exhale']] } });
}
// Crying into the hands.
export const CRY = st({ hip: [0, 0.95, 0], rot: [6, 0, 0], spine: [18, 0, 0], ...NOLOOK, head: [22, 0, 0], sh: [6, 10, 6, 10],
  ...h2([-0.05, 1.6, 0.15], { dir: [0.25, 1, -0.1], palm: [0.3, 0, -1], f: 'cup', pole: [-0.3, -1, 0.4] }) });
loop('cry', 3, m => planted(live(m.dur, CRY, (s, u) => {
  const sob = Math.max(0, S(u, 6)) ** 2 * (0.5 + 0.5 * S(u, 1)), slow = S(u, 1, 0.2);
  s.spine = add(s.spine, [4 * slow - 3 * sob, 3 * S(u), 2 * S(u, 1, 0.3)]); s.sh = add4(s.sh, [8 * sob, 0, 8 * sob, 0]); s.head = add(s.head, [4 * sob, 6 * S(u, 1, 0.4), 0]);
}, { fps: 24, life: 0 })), { upper: true, face: 'grief' });

// Searching: scan the surroundings with the right hand out ahead.
{
  const scan = (yaw, o = {}) => { const a = yaw * Math.PI / 180, d = [Math.sin(a), 0, Math.cos(a)];
    return st({ hip: [0, 0.93, 0], rot: [5, yaw * 0.3, 0], spine: [6, yaw * 0.5, 0], look: [d[0] * 4, 1.4, d[2] * 4], lookW: 1, ch: { look: 0.2 },
      R: wR([d[0] * 0.45 - d[2] * 0.15, 1.3, d[2] * 0.45 + d[0] * 0.15], { dir: d, palm: [d[2], -0.3, -d[0]], f: 'grip', pole: [-0.6, -1, -0.3] }),
      L: cL([-0.25, 1.02, 0.12], { f: 'loose' }), fL: { at: [0.16, 0, 0.12], yaw: 5 }, fR: { at: [-0.16, 0, -0.1], yaw: -25 }, ...o }); };
  keyed('search', 6, [[0, scan(0)], [1.2, scan(55)], [2.0, scan(60, { look: [3.4, 1.0, 2] })], [3.6, scan(-50)], [4.5, scan(-55, { look: [-3.2, 1.8, 2.3] })]], { meta: { upper: true, face: 'focus' }, bones: TEXH });
}

// ---------------------------------------------------------------- carried props (right arm; mirrored for the left)
const carry = (name, R, o = {}) => {
  const spec = st({ R, ...o });
  loop(name, 4, m => live(m.dur, spec, (s, u) => { nudge(s.R, [0.004 * S(u), 0.006 * S(u, 1, 0.25), 0]); }, { fps: 8, life: 0 }), { hidden: true });
};
carry('carry_side', gR([-0.3, 0.88, 0.03], { sp: 'c', dir: [0, -1, 0.1], palm: LF, pole: [-0.5, 0, -1] }));
carry('carry_front', Bd.vessel([-0.17, 1.16, 0.3], UP, [0.4, 0, 1], { sp: 'c', pole: [-0.5, -1, -0.5] }));
carry('carry_light', gR([-0.2, 1.25, 0.4], { sp: 'c', dir: FW, palm: LF, pole: [-0.5, -1, -0.4] }));
carry('carry_read', gR([-0.12, 1.22, 0.32], { sp: 'c', dir: [0.5, 0.3, 0.8], palm: [0.3, 0.8, -0.5], f: 'phone', pole: [-0.6, -1, -0.4] }));
carry('carry_show', gR([-0.15, 1.25, 0.34], { sp: 'c', dir: [0.4, 0.6, 0.7], palm: [0.8, 0.3, -0.5], f: 'pinch', pole: [-0.6, -1, -0.3] }));
// A tray balanced on the right palm, steadied by the left.
loop('carry_tray', 4, m => live(m.dur, st({ R: gR([-0.08, 1.12, 0.38], { sp: 'c', dir: [0.3, 0, 1], palm: UP, f: 'flat', pole: [-0.6, -1, -0.5] }), L: gL([-0.14, 1.15, 0.36], { sp: 'c', dir: [0.3, 0, 1], palm: [1, 0.3, 0], f: 'loose', pole: [-0.6, -1, -0.5] }) }),
  (s, u) => { const d = [0, 0.005 * S(u), 0]; nudge(s.R, d); nudge(s.L, d); }, { fps: 8, life: 0 }), { hidden: true });
