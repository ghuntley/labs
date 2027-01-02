// Acting loops: conversation, sitting, lying and other held states.
import { def, variant, section, auto, loopOf, busiest, live, planted, breathe, nudge, S, P, mir, STAND, SIT, KNEEL, DOWN, PRONE, CROUCH, H, W, Hd, O, Mv, Pv, Air, AirP, UP, DN, FW, BK, LF, RT,
  add, sub, mul, mix, mocap, texture, over, upper, posture, solve, edit, hq, B, CH, UPPER, ARMS_MASK, maskOf, hold, gen, take, env, clamp, lerp, smooth, lq, setL, Q, sk, wp, wq, pos, setHand } from './common.mjs';
import { DEAD_B, DEAD_F } from './react.mjs';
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
held('arms_crossed', CROSSED, { meta: { upper: true } });
held('hands_hips', P(STAND, { spine: [-4, 0, 0], ...both(g => Pv([0.19 * g, 1.08, 0.0], { pole: [g, 0.1, -0.5], dir: [-0.3 * g, -0.6, 0.8], palm: [-g, 0, 0], f: 'relaxed' })),
  fL: { at: [0.18, 0, 0], yaw: 12 }, fR: { at: [-0.18, 0, 0], yaw: -12 } }), { meta: { upper: true } });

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
