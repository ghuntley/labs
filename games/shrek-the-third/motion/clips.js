// Captured replacements for the keyed clips in beasts/rt/clips. Each runs the keyed clip first, which supplies
// faces and secondary channels, then replaces or enlivens the body.
import { C, SIDE, G, MT, Q0, Q1, Q2, Q3, newPose, resetPose, blend, clamp, lerp, sm, env, rnd, mixG, addG, addSoft, stateOf, usable, clip, pick, takes, pose, meanOf, firstOf, clock, life } from './kit.js';
import * as THREE from '../vendor/three.module.min.js';
import { LIB } from '../beasts/rt/clips.js';
import { stand } from '../beasts/rt/clips/stances.js';
import { unwind } from '../beasts/rt/pose.js';
import { castFor } from './casting.js';
import { arm, pole, wrist, grip, E } from '../beasts/rt/clipkit.js';

const TAU = Math.PI * 2, sin = Math.sin;
const e1 = new THREE.Euler(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
export const castOf = fig => { const S = stateOf(fig); S.K ||= castFor(fig); return S; };
const T = {};

// The character's own posture: their keyed stance minus a plain stance.
function posture(S, c) {
  if (S.post) return S.post;
  const R = S.rig, a = resetPose(newPose()), b = resetPose(newPose()), cc = { ...c, R, seed: 1 };
  stand(a, 0, cc); const st = R.style; R.style = {}; stand(b, 0, cc); R.style = st;
  const d = new Float32Array(a.length); for (let i = 0; i < a.length; i++) d[i] = a[i] - b[i];
  S.heldL = a[C.awL] > 0.3 || Math.abs(d[C.ayL]) > 0.25; S.heldR = a[C.awR] > 0.3 || Math.abs(d[C.ayR]) > 0.25;
  S.stance = a; return (S.post = d);
}
export function addPosture(S, P, c, w = 1) {
  const d = posture(S, c); w *= MT.postureMul;
  for (const k of G.core) P[k] += d[k] * w; for (const k of G.shrug) P[k] += d[k] * w;
  return P;
}

// Slow shifts of weight so a standing body never freezes.
function shift(S, P, t, k = 1) {
  const u = (t + S.phase) / (MT.idleShiftSec * (0.8 + S.r2 * 0.5)), i = Math.floor(u), f = u - i;
  const a = rnd(S.seed, i + 100) * 2 - 1, b = rnd(S.seed, i + 101) * 2 - 1, s = lerp(a, b, sm(0.55, 0.85, f)) * k * (S.rig.style.sway ?? 1);
  P[C.hx] += s * MT.idleShiftFrac; P[C.hrz] -= s * 0.045; P[C.sz] += s * 0.05; P[C.nz] -= s * 0.02; P[C.hy] -= Math.abs(s) * 0.008;
  if (s > 0) { P[C.knR] -= s * 0.1; } else P[C.knL] += s * 0.1;
}

// ------------------------------------------------------------------ idles
const HABIT = [C.hrx, C.hry, C.hrz, C.sx, C.sy, C.sz, C.cx, C.cy, C.cz, C.nx, C.ny, C.nz];
function idle(P, t, c, S, own, list, o = {}) {
  const K = S.K, tk = pick(S, list || K.idle, 1); if (!tk) return;
  const tt = clock(S, t), keep = o.keep ?? K.keep, flip = S.flip && keep < 0.6;
  posture(S, c);
  const Q = pose(S, tk, tt, Q0, flip), M = meanOf(S, tk, flip);
  if (K.odd >= 1) { addG(P, Q, M, 0.8, G.core); addG(P, Q, M, 0.6, G.hands); return; }
  // body: captured stance carrying the character's posture
  Q1.set(Q); addPosture(S, Q1, c, o.post ?? 1);
  // The take's habitual lean, facing and head carriage yield to the character's own; its motion stays.
  const kc = keep * 0.6, mine = (1 - kc) * (1 - MT.idleHabitMul * (1 - keep));
  for (const k of G.core) P[k] = lerp(Q1[k], P[k] + (Q[k] - M[k]), kc);
  for (const k of HABIT) P[k] += (S.stance[k] - S.post[k] * MT.postureMul - M[k]) * mine;
  // while speaking, the idle's own wandering settles so the line sets the carriage
  const hush = (S.attend || 0) * MT.idleHushMul;
  if (hush > 0.01) { for (const k of HABIT) P[k] -= (Q[k] - M[k]) * hush; for (const k of G.hips) P[k] -= (Q[k] - M[k]) * hush * 0.6; }
  for (const k of G.shrug) P[k] = lerp(Q1[k], P[k] + (Q[k] - M[k]), keep * 0.6);
  const kl = o.arms ?? (S.heldL ? Math.max(keep, 0.85) : keep), kr = o.arms ?? (S.heldR ? Math.max(keep, 0.85) : keep);
  for (const k of G.armL) P[k] = lerp(Q[k], P[k], kl); for (const k of G.armR) P[k] = lerp(Q[k], P[k], kr);
  addG(P, Q, M, kl * 0.5, G.handL); addG(P, Q, M, kr * 0.5, G.handR);
  if (!S.heldL && kl < 0.85) P[C.axL] += S.post[C.axL] * (1 - kl); if (!S.heldR && kr < 0.85) P[C.axR] += S.post[C.axR] * (1 - kr);
  const kf = o.legs ?? keep * 0.7;
  for (const k of G.legs) P[k] = lerp(Q[k] + S.post[k] * 0.6, P[k], kf);
  shift(S, P, t, o.shift ?? 1);
}
T.idle = (P, t, c, S, own) => idle(P, t, c, S, own);
T.listen = (P, t, c, S, own) => { idle(P, t, c, S, own, 'listen0 listen1 listen2', { keep: Math.max(0.4, S.K.keep) }); P[C.sx] += 0.03; };

const RAW = newPose();
// A loop that takes the captured body and keeps `keep` of the keyed one.
const full = (list, o = {}) => (P, t, c, S) => {
  const tk = typeof list === 'function' ? pick(S, list(S, c), o.salt || 2) : pick(S, list, o.salt || 2); if (!tk) return;
  const tt = clock(S, t) * (o.rate || 1), flip = o.flip ?? S.flip, Q = pose(S, tk, tt, Q0, flip, o.fit);
  const odd = S.K.odd * 0.6, w = (1 - (o.keep || 0)) * (1 - odd);
  if (o.life) RAW.set(Q); // life is the take's own motion, without the posture and edits added below
  if (o.post !== 0) addPosture(S, Q, c, o.post ?? 0.5);
  if (o.pre) o.pre(Q, P, t, c, S, tk);
  mixG(P, Q, w * (o.body ?? 1), G.body); mixG(P, Q, w * (o.head ?? 1), G.head); mixG(P, Q, w * (o.arms ?? 1), G.arms); mixG(P, Q, w * (o.arms ?? 1), G.shrug); mixG(P, Q, w * (o.legs ?? 1), G.legs);
  if (o.life) { const M = meanOf(S, tk, flip); addSoft(P, RAW, M, o.life, o.lifeG || G.core, o.lim || 0.2); if (o.arms === 0) addG(P, RAW, M, o.life * 0.5, G.hands); }
  if (o.shift) shift(S, P, t, o.shift);
  o.after?.(P, t, c, S, Q);
};
// A loop that keeps the keyed pose and adds captured life.
const lively = (list, w = 1, g = G.life, o = {}) => (P, t, c, S) => { const tk = pick(S, list, 3); if (tk) life(S, P, tk, clock(S, t) * (o.rate || 1), w, g, S.flip, o.lim || 0); o.after?.(P, t, c, S); };

T.idle_happy = full('happy0 happy1', { keep: 0.25, legs: 0.7 });
T.idle_sad = full('!sad1 sad0', { keep: 0.6, life: 0.6, shift: 0.6, pre: Q => { upright(Q, 0.75); } });
T.idle_proud = full('proud0 akimbo', { keep: 0.6, arms: 0, life: 1.2, shift: 0.8 });
T.idle_nervous = full('nervous0 nervous1', { keep: 0.5, arms: 0.4, life: 1, shift: 1.2 });
T.idle_angry = full('angry0 angry1 angry2', { keep: 0.55, arms: 0.5, life: 0.8, lim: 0.12, shift: 0.8 });
T.arms_crossed = full('folded2 listen1 hear_angry', { keep: 0.6, arms: 0, life: 1, lim: 0.1, shift: 0.8 });
T.hands_hips = full('akimbo wait0', { keep: 0.6, arms: 0, life: 1, lim: 0.1, shift: 0.8 });
T.think = full('think0', { keep: 0.4, arms: 0.3, flip: false, life: 0.6, shift: 0.6 });
T.lean = lively('listen2 idle5', 1.2);
T.sleep_stand = lively('dizzy0', 0.4, G.core, { rate: 0.5 });
// Crouches differ widely in depth, so the keyed height holds and capture lends its shape and restlessness.
T.sneak_idle = full('crouch2 crouch0', { keep: 0.5, life: 0.8, lim: 0.1, post: 0, pre: (Q, P) => {
  const k = clamp((P[C.hrx] + P[C.sx] + P[C.cx]) / Math.max(0.2, Q[C.hrx] + Q[C.sx] + Q[C.cx]), 0.4, 1.3);
  for (const j of [C.hrx, C.sx, C.cx, C.nx, C.hrz, C.sz, C.cz]) Q[j] *= k;
  Q[C.hy] = P[C.hy]; Q[C.hz] = P[C.hz]; Q[C.hx] = P[C.hx];
} });
T.sneak_wall = lively('nervous0', 1, G.core);

const jabber = (P, t, c) => { if (!c.a?.speaking) P[C.jaw] = Math.max(0, sin(t * 13) * sin(t * 4.8)) * 0.5; };
T.talk = full('say_neutral0 say_neutral1 say_neutral2 say_explain0', { after: jabber });
T.talk_calm = full('say_calm0 say_calm1', { after: jabber });
T.talk_excited = full('say_excited0 say_excited1 say_explain1', { after: jabber });
T.talk_angry = full('say_angry0 say_angry1 say_quarrel0', { after: jabber });
T.talk_sly = full('say_cool0 say_proud0', { keep: 0.3, after: jabber });

// ------------------------------------------------------------------ sitting
const seat = (list, o = {}) => (P, t, c, S) => {
  const tk = pick(S, list, 4); if (!tk) return;
  const flip = S.flip, Q = pose(S, tk, clock(S, t), Q0, flip), M = meanOf(S, tk, flip), R = S.rig;
  const w = (o.w ?? 0.7) * (1 - S.K.odd * 0.7) * (1 - R.wide * 0.4);
  // The pelvis stays on the seat. The take lends some of its curvature and its motion; the head stays put.
  const lean0 = P[C.hrx] + P[C.sx] + P[C.cx], face0 = lean0 + P[C.nx];
  const tilt = clamp((M[C.hrx] - P[C.hrx]) * 0.3, -0.1, 0.1) * w, lean = clamp((M[C.hrx] + M[C.sx] + M[C.cx]) * 0.5 - lean0, -0.06, 0.06) * w;
  P[C.hrx] += tilt; P[C.sx] += lean - tilt * 0.8; P[C.cx] -= tilt * 0.2;
  P[C.nx] += clamp((M[C.hrx] + M[C.sx] + M[C.cx] + M[C.nx] - face0) * 0.4, -0.08, 0.08) * w - lean;
  for (const k of ASIDE) P[k] += clamp(M[k] * 0.3, -0.06, 0.06) * w;
  mixG(P, Q, w, G.shrug); mixG(P, Q, w * (o.arms ?? 1), G.arms);
  if (P[C.plant] > 0.5) mixG(P, Q, w * (o.legs ?? 0.8), G.legs);
  const k = (o.life ?? 1.2) * (1 - S.K.odd * 0.7);
  addSoft(P, Q, M, k, G.torso, 0.08); addSoft(P, Q, M, k, G.hipR, 0.05); addSoft(P, Q, M, k, G.head, 0.16);
  P[C.hx] += clamp((Q[C.hx] - M[C.hx]) * 0.5, -0.03, 0.03);
};
const ASIDE = [C.hry, C.hrz, C.sy, C.sz, C.cy, C.cz, C.ny, C.nz];
T.sit = seat('sit0 sit1 sit2 sit0');
T.sit_talk = (P, t, c, S) => { seat('say_sit', { arms: c.a?.speaking ? 0 : 1 })(P, t, c, S); };
T.sit_slump = lively('sit2', 1.2, G.core, { lim: 0.12 });
T.sit_eat = lively('table0', 1, G.core, { lim: 0.12 });
T.sit_floor = seat('floor0', { w: 0.6, arms: 0.5, life: 1 });
T.kneel = lively('listen0 idle4', 1, G.upper, { lim: 0.12 });
T.meditate = lively('floor0', 0.3, G.upper, { rate: 0.5 });
T.lie = lively('idle4', 0.5, G.head, { rate: 0.5 });
T.down = (P, t, c, S) => { const tk = clip('knockdown2'); if (tk && !S.K.odd) { const Q = firstOf(S, tk, S.flip, tk.d); mixG(P, Q, 0.6, G.arms); mixG(P, Q, 0.5, G.legs); mixG(P, Q, 0.6, G.torso); } };

// ------------------------------------------------------------------ emoting
const FREE = { head: 0 };
// Throw cheering arms higher and wider than a polite performer would.
function raise(Q, k = 1) {
  for (const s of 'LR') { const ch = SIDE[s], up = sm(-0.5, 0.3, Q[ch.ay]) * k; Q[ch.ay] += 0.32 * up; Q[ch.az] -= 0.3 * up; Q[ch.ax] += (0.12 + Math.max(0, 0.4 - Q[ch.ax]) * 0.8) * up; Q[ch.aw] = Math.max(Q[ch.aw], 0.6 * up); }
}
const upright = (Q, k) => { for (const j of [C.hrx, C.sx, C.cx]) if (Q[j] > 0) Q[j] *= k; if (Q[C.nx] > 0) Q[C.nx] *= k; };
// Laughs in capture fold forward; keep the bounce and throw the head back a little instead.
function laughUp(Q, S) { upright(Q, 0.45 - S.rig.wide * 0.2); Q[C.nx] = Math.min(Q[C.nx], 0.3) * 0.5 - 0.2; Q[C.hy] = Math.max(Q[C.hy] * 0.5, -0.05); Q[C.hx] *= 0.5; Q[C.hz] *= 0.5; }
T.cheer = full(S => (S.fem ? 'cheer0 cheer1 !cheer1 !cheer2' : 'cheer0 cheer1 cheer2 cheer3'), { post: 0.2, fit: FREE, pre: (Q, P, t, c, S) => {
    raise(Q, 1); upright(Q, 0.6 - S.rig.wide * 0.3);
    // a pumping rhythm under the quieter takes
    const b = sin((t + S.phase) * (9 + S.r * 3)), b2 = S.r2 < 0.5 ? b : -b; Q[C.ayL] += b * 0.1; Q[C.ayR] += b2 * 0.1; Q[C.hy] -= Math.max(0, -b) * 0.04; Q[C.nx] -= 0.12;
  }, after: (P, t, c, S) => { P[C.jaw] = 0.25 + 0.25 * Math.max(0, sin(t * 7 + S.phase)); } });
T.clap = full('clap0 clap1', { arms: 0.35, pre: (Q, P, t, c, S) => { for (const s of 'LR') { const k = SIDE[s]; Q[k.ax] = Math.max(Q[k.ax], S.rig.midX + 0.07); } }, after: (P, t, c, S, Q) => { addG(P, Q, meanOf(S, pick(S, 'clap0 clap1', 2), S.flip), 0.5, G.hands); } });
T.laugh_loop = full('laugh2 laugh1F laugh0F', { keep: 0.45, life: 0.3, lim: 0.15, pre: (Q, P, t, c, S) => laughUp(Q, S) });
T.cry = full('cry0 cry1', { keep: 0.6, arms: 0.2, life: 0.8 });
T.cower = full('cower0', { keep: 0.55, arms: 0.3, life: 1, rate: 0.8, post: 0 });
T.beg = lively('scared0', 0.8, G.core);
T.sing = full('say_host0 say_explain1 dance2', { keep: 0.55, arms: 0.5, life: 0.5 });
T.flex = lively('pound0', 0.5, G.core);
T.hands_up = full('scared0 nervous0 nervous1', { keep: 0.5, arms: 0, life: 1.2, shift: 1, after: (P, t, c, S) => { const tk = pick(S, 'scared0', 1); if (tk) life(S, P, tk, clock(S, t) * 0.7, 0.35, G.hands); } });
T.dizzy = full('dizzy0', { keep: 0.5, life: 1 });
T.stunned = lively('dizzy0', 1.2, G.core, { rate: 1.3 });
const danceFix = (Q, P, t, c, S) => { upright(Q, 0.8 - S.rig.wide * 0.4); const tw = 1 - S.rig.wide * 0.45; for (const j of [C.hry, C.sy, C.cy, C.sz, C.cz]) Q[j] *= tw; Q[C.ny] *= 1 - S.rig.wide * 0.5; for (const s of 'LR') { const ch = SIDE[s]; Q[ch.ax] += 0.08 + S.rig.wide * 0.12; Q[ch.ay] += 0.08; const near = sm(-0.3, 0.1, Q[ch.ay]) * (1 - sm(0.1, 0.4, Q[ch.ax])); Q[ch.ax] += near * 0.3; Q[ch.az] += near * 0.1; } };
T.dance = full(S => (S.fem ? 'dance0 dance1 dance2 dance4' : S.K.brute ? 'dance4 dance5' : 'dance1 dance2 dance3 dance4 dance5'), { post: 0.2, fit: FREE, pre: danceFix });
T.dance2 = lively('dance1 dance3', 0.8, G.core);
T.dance_silly = full(S => (S.K.brute ? 'silly1 dance4' : 'silly0 silly1'), { post: 0.2, fit: FREE, pre: danceFix });
T.struggle = lively('upset0', 1, G.core, { lim: 0.25 });
T.bound = lively('nervous0', 1, G.core, { lim: 0.15 });
T.chained = lively('angry1 upset0', 0.8, G.core, { lim: 0.12 });
T.carry = lively('idle4', 0.8, G.core, { lim: 0.1 });
T.hold_baby = lively('baby0', 0.8, G.core, { lim: 0.12 });
T.rock_baby = lively('baby0', 0.6, G.core, { lim: 0.12 });
T.conduct = full('conduct0', { keep: 0.3, legs: 0.3, pre: Q => { Q[C.hy] = Math.max(Q[C.hy], -0.1); } });
T.play_piano = lively('piano0', 1, G.core);
T.play_drum = lively('pound0', 0.8, G.core);
T.play_horn = lively('dance0', 0.4, G.core);
T.stir = lively('stir0', 1, G.core);
T.scrub = lively('work0', 0.8, G.core);
T.hammer_work = lively('work0', 0.6, G.head);
T.steer = lively('dizzy0', 0.4, G.core);
T.tug = lively('upset0', 0.5, G.upper);
T.push = lively('work0', 0.6, G.upper);
T.balance = full('balance1', { keep: 0.5, life: 1 });
T.ride = lively('sit1', 0.8, G.upper);
T.fall = full('air', { keep: 0.5, post: 0, life: 0.5 });
T._rise = full('air', { keep: 0.4, post: 0 });

// ------------------------------------------------------------------ fighting stances
const armed = c => { const h = c.a?.held; return !!(h && (h.handR || h.handL)); };
T.fight_idle = (P, t, c, S) => {
  const st = S.rig.style.fight || '', K = S.K;
  let list = K.fight; const h = c.a?.held;
  if (h?.handL === 'shield') list = 'shield0'; else if (/sword|shield/.test(list) && !armed(c)) list = st === 'fence' ? 'fight0 fight6' : 'fight6 fight10';
  const tk = pick(S, list, 5); if (!tk) return;
  const tt = clock(S, t), Q = pose(S, tk, tt, Q0, false), M = meanOf(S, tk, false);
  if (K.odd >= 1 || st === 'fence' || st === 'magic') { addG(P, Q, M, 0.8, G.core); addG(P, Q, M, 0.3, G.hands); return; }
  if (K.brute) { // wide, heavy brawlers keep their bulk and borrow the bounce
    mixG(P, Q, 0.5, G.body); mixG(P, Q, 0.5, G.head); mixG(P, Q, 0.35, G.arms); mixG(P, Q, 0.5, G.legs); addG(P, Q, M, 1, G.core); addG(P, Q, M, 0.8, G.hands);
    P[C.fxL] += 0.06; P[C.fxR] += 0.06; P[C.hy] -= 0.04; return;
  }
  const w = st === 'kungfu' ? 0.6 : st === 'sloppy' ? 0.75 : 0.85;
  Q[C.hy] = Math.min(Q[C.hy], -0.06) - 0.03;
  // keep the guard up and in front
  for (const s of 'LR') { const ch = SIDE[s]; Q[ch.ay] = Math.max(Q[ch.ay], -0.4); Q[ch.az] = Math.max(Q[ch.az], 0.35) + 0.08; }
  Q[C.sx] += 0.06; Q[C.nx] -= 0.06;
  mixG(P, Q, w, G.body); mixG(P, Q, w, G.head); mixG(P, Q, w, G.arms); mixG(P, Q, w, G.legs); mixG(P, Q, w, G.shrug);
  addG(P, Q, M, 0.4, G.hips);
};
T.guard = (P, t, c, S) => { const tk = clip('fight5'); if (tk) life(S, P, tk, clock(S, t), 1, G.core, false); };

// ------------------------------------------------------------------ one-shots
const variant = (S, c) => (c.a?.act?.seq ?? 0) + (S.fig.st.fidget ? 7 : 0);

// Map clip progress onto a take without rushing it past MT.gestureMaxRate.
function span(tk, dur, o) {
  const a = o.from ?? 0, b = Math.min(tk.d, o.to ?? tk.d), len = b - a, max = dur * (o.max || MT.gestureMaxRate);
  return len > max ? [a, a + max] : [a, b];
}

// Full replacement of a one-shot, eased in from and back to the pose underneath.
const once = (list, o = {}) => (P, t, c, S, B) => {
  const L = typeof list === 'function' ? list(S, c) : list; if (!L) return;
  const tk = pick(S, L, 10 + variant(S, c)); if (!tk) return;
  const u = c.u, flip = o.flip ?? false, [a, b] = span(tk, c.dur, o);
  const Q = pose(S, tk, lerp(a, b, o.ease ? o.ease(u) : u), Q0, flip, o.fit);
  const e = (o.in === 0 ? 1 : sm(0, o.in ?? MT.gestureInFrac, u)) * (o.stay ? 1 : 1 - sm(1 - (o.out ?? MT.gestureOutFrac), 1, u));
  const w = (1 - (o.keep || 0)) * (1 - S.K.odd * 0.7);
  if (o.post !== 0) addPosture(S, Q, c, o.post ?? 0.5);
  o.pre?.(Q, P, c, S, B);
  // where capture is partial, mix it with the keyed gesture; outside the envelope return to the base
  Q1.set(P); mixG(Q1, Q, w * (o.body ?? 1), G.body); mixG(Q1, Q, w * (o.head ?? 1), G.head); mixG(Q1, Q, w * (o.shrug ?? o.arms ?? 1), G.shrug);
  mixG(Q1, Q, w * (o.L ?? o.arms ?? 1), G.armL); mixG(Q1, Q, w * (o.R ?? o.arms ?? 1), G.armR); mixG(Q1, Q, w * (o.legs ?? 1), G.legs);
  if (o.add) addG(Q1, Q, firstOf(S, tk, flip, a), o.add, o.addG || G.core);
  o.after?.(Q1, c, S, e);
  for (let i = 0; i < G.all.length; i++) { const k = G.all[i]; P[k] = B[k] + (Q1[k] - B[k]) * e; }
};
// Keep the keyed gesture and add the captured one's motion.
const over = (list, w = 1, g = G.core, o = {}) => (P, t, c, S) => {
  const tk = pick(S, list, 10 + variant(S, c)); if (!tk) return;
  const [a, b] = span(tk, c.dur, o), flip = o.flip ?? false, e = env(c.u, o.in ?? 0.1, o.out ?? 0.3);
  const Q = pose(S, tk, lerp(a, b, c.u), Q0, flip), R0 = firstOf(S, tk, flip, o.end ? tk.d : a);
  if (o.lim) addSoft(P, Q, R0, w * e, g, o.lim); else addG(P, Q, R0, w * e, g);
};

T.nod = over('nod nod2', 0.6, G.upper, { lim: 0.1 });
T.shake_head = over('no no2', 0.8, G.upper, { lim: 0.2 });
T.shrug = over('shrug', 0.7, G.upper, { from: 0.3, to: 1.9, lim: 0.1 });
T.wave = once('!wave', { from: 0.3, to: 1.9, keep: 0.1, fit: FREE, in: 0.1, pre: Q => { const u = sm(-0.3, 0.3, Q[C.ayR]); Q[C.ayR] += 0.2 * u; Q[C.axR] += 0.1 * u; } });
T.present = once('!present', { keep: 0.45, from: 0.3, to: 2.6 });
T.look_around = once('look', { keep: 0.3, max: 2.4 });
T._look = once('look look2', { keep: 0.3, max: 2.4, in: 0.2, out: 0.3 });
T._shift = once('dust !touchface shake neckroll', { keep: 0.2, in: 0.2, out: 0.3, max: 1.8, pre: Q => { Q[C.nx] *= 0.6; Q[C.ny] *= 0.7; Q[C.nz] *= 0.6; } });
T._stretch = once('yawn2 neckroll !yawn', { keep: 0.2, in: 0.2, out: 0.3 });
T.scratch = (P, t, c, S, B) => { if (c.seed % 2 && !S.rig.style.noButt) SCRATCH2(P, t, c, S); else SCRATCH(P, t, c, S, B); };
const SCRATCH2 = over('dust', 0.6, G.core, { lim: 0.25 });
const SCRATCH = once('!scratch', { keep: 0.15, to: 3.2 });
T.cough = once('cough', { keep: 0.35, add: 0.5 });
T.yawn = once('yawn2 !yawn', { keep: 0.3, to: 3.6 });
T.laugh = once('laugh laughB', { keep: 0.5, to: 2.8, pre: (Q, P, c, S) => laughUp(Q, S), after: (Q, c) => { const b = Math.max(0, sin(c.t * 24)); Q[C.shrugL] += b * 0.08; Q[C.shrugR] += b * 0.08; Q[C.cx] += b * 0.04; Q[C.nx] -= b * 0.05; } });
T.cheer_once = once('!cheerup !cheerup2', { from: 0.2, to: 2.3, keep: 0.15, post: 0.2, fit: FREE, pre: Q => raise(Q, 1.1) });
T.fist_pump = once('pump pump2', { keep: 0.4, from: 0.2, to: 2.0 });
T.hair_flip = over('hair', 0.8, G.core, { lim: 0.15 });
T.drink = over('drink', 0.8, G.core, { from: 1, to: 6, max: 3 });
T.eat = over('eat', 0.8);
T.gasp = over('startle', 0.5, G.upper, { lim: 0.1 });
T.sigh = over('shrug', 0.5, G.upper, { from: 0.6, to: 2.2, lim: 0.08 });
T.point = over('present', 0.5, G.upper, { to: 2, lim: 0.12 });
T.beckon = over('wave', 0.4, G.upper, { to: 2, lim: 0.1 });
T.facepalm = over('touchface', 0.5, G.upper, { to: 2.5, lim: 0.1 });
T.think_tap = over('touchface', 0.5, G.upper, { to: 2.5, lim: 0.1 });
T.thumbs_up = over('pump2', 0.4, G.upper, { lim: 0.1 });
T.plead = over('nod2', 0.8, G.upper, { lim: 0.1 });
T.disgusted = over('hit1', 0.4, G.upper, { end: 1, lim: 0.12 });
// Most characters roar from the chest over bent knees. A cast member with `warcry` gives a war cry standing tall, arms flung wide.
const BELLOW = over('cheerup2', 0.5, G.upper, { from: 0.2, to: 2.5, lim: 0.12 });
T.roar = (P, t, c, S, B) => {
  const tk = S.K.warcry && clip(S.K.warcry); if (!tk) { BELLOW(P, t, c, S); return; }
  const u = c.u, Q = pose(S, tk, u * tk.d, Q0, false, FREE), F0 = firstOf(S, tk);
  const gather = Math.sin(clamp(u / 0.16) * Math.PI), burst = E.back(clamp((u - 0.06) / 0.16)), e = Math.min(1, burst) * (1 - sm(0.78, 1, u));
  const j = sin(t * 42) * 0.012, sway = sin(t * 3.1);
  const jaw = P[C.jaw];
  for (const k of G.all) P[k] = B[k];
  // a short gather before the burst
  P[C.sx] += 0.08 * gather; P[C.nx] += 0.06 * gather; P[C.hy] -= 0.03 * gather;
  for (const s of 'LR') { const ch = SIDE[s]; P[ch.ax] = lerp(P[ch.ax], -0.05, gather * 0.6); P[ch.ay] = lerp(P[ch.ay], -0.45, gather * 0.6); P[ch.az] = lerp(P[ch.az], 0.4, gather * 0.6); }
  if (e <= 0) return;
  // stand out of any crouch or slouch underneath; height the camera expects low stays in the knees
  const low = Math.max(0, -B[C.hy] - 0.08), lean = B[C.hrx] + B[C.sx] + B[C.cx];
  Q1.set(B);
  // (an upper-body clip: the hips keep their tilt and take half of any drop)
  Q1[C.sx] = 0.04 + clamp(lean, -0.1, 0.1) * 0.3 - B[C.hrx]; Q1[C.cx] = -0.1;
  Q1[C.hy] = B[C.hy] - 0.2 * clamp(low / 0.2);
  Q1[C.sy] = -B[C.hry] * 0.8; Q1[C.sz] = -B[C.hrz] * 0.8; Q1[C.cy] = Q1[C.cz] = 0;
  addSoft(Q1, Q, F0, 0.8, G.torso, 0.08);
  // the face drives at whoever is in front, chin level
  Q1[C.nx] = -(Q1[C.hrx] + Q1[C.sx] + Q1[C.cx]) - 0.04 + j; Q1[C.ny] = sway * 0.08; Q1[C.nz] = sway * 0.03;
  for (const s of 'LR') {
    const ch = SIDE[s], k = s === 'L' ? 1 : -1;
    // captured sweep, opened into a wide, fierce V
    const y = clamp(Q[ch.ay] * 0.45 + 0.06, 0.08, 0.32) + (burst - 1) * 0.6 + sway * 0.03 * k, z = clamp(Q[ch.az], 0.1, 0.4) + 0.1, x = Math.sqrt(Math.max(0.3, 0.97 - y * y - z * z));
    arm(Q1, s, x + j, y + j * k, z);
    pole(Q1, s, 0.2, -1, -0.5); wrist(Q1, s, -0.35, -0.4); grip(Q1, s, 0.45, 0, 0.2); Q1[ch.aw] = 0.6;
    Q1[ch.shrug] = 0.1; Q1[ch.fwd] = -0.08;
  }
  for (const k of G.all) P[k] = lerp(P[k], Q1[k], e);
  P[C.jaw] = Math.max(jaw, 1.05 * e); P[C.look] = lerp(P[C.look], 0.6, e);
};
T.cast_spell = over('cast', 0.6);
T.use = once('use', { keep: 0.4 });
T.take = over('take', 0.7);
T.give = over('take', 0.6);
T.reach = over('cheerup', 0.4, G.core, { to: 1.5 });
T.open = once('open', { keep: 0.4 });
T.pickup = once('pickup', { keep: 0.3, post: 0.2 });
T.bow = once('bow bow2', { keep: 0.45, arms: 0.3, post: 0.2 });
T.curtsy = once('curtsy', { keep: 0.45, arms: 0.25, post: 0.2, pre: Q => { Q[C.nx] *= 0.5; Q[C.nz] *= 0.5; } });
T.high_five = over('highfive', 0.6);
T.handshake = over('handshake', 0.8);
T.startle = over('startle', 0.5, G.core, { lim: 0.12 });
T.recoil = over('hit0', 0.6, G.core, { end: 1, lim: 0.15 });
T.celebrate = once('cheerup2 !cheerup', { keep: 0.35, from: 0.2, post: 0.2, fit: FREE, pre: Q => { raise(Q, 1); Q[C.hx] *= 0.5; Q[C.hz] *= 0.5; }, after: (Q, c, S) => { Q[C.gy] = Math.max(0, Q[C.hy]); Q[C.hy] = Math.min(0, Q[C.hy]); } });
T.tantrum = over('upset0', 0.8, G.core, { from: 0.3, to: 2.5, lim: 0.2 });
T.land = once('land', { keep: 0.4, in: 0.05, post: 0 });
T.land_hard = once('landhard', { keep: 0.3, in: 0.05, post: 0 });
T.skid = once('stop', { keep: 0.4, post: 0.2 });
T.stumble = over('stagger', 0.8);
T.sit_down = over('sitdown', 0.5, G.upper);
T.stand_up = over('standup', 0.5, G.upper);

// ------------------------------------------------------------------ strikes
// Time in the take for time t of a game strike: contact meets contact and hangs there briefly.
function warp(tk, t, hit, dur, o = {}) {
  const hold = Math.min(o.hold ?? MT.strikeHoldSec, (dur - hit) * 0.25);
  const pre = Math.min(tk.h, Math.max(hit * 2.2, 0.12) * (o.wind || 1)), post = Math.min(tk.d - tk.h, (dur - hit) * 1.8);
  if (t < hit) { const u = t / hit; return tk.h - pre * (1 - u * (0.6 + 0.4 * u)); }
  if (t < hit + hold) return tk.h;
  const u = clamp((t - hit - hold) / Math.max(1e-3, dur - hit - hold)); return tk.h + post * u;
}
// Aim the striking limb: extend it and drive the hips in, peaking exactly on contact.
function drive(Q, limb, k, o, R) {
  Q[C.hz] += (o.lunge ?? MT.strikeLunge) * k;
  if (!limb) return;
  const s = limb.slice(-1), ch = SIDE[s];
  if (limb[0] === 'h') {
    const m = 1 + ((o.reach ?? MT.strikeReachMul) - 1 + 0.06) * k; Q[ch.ax] *= m; Q[ch.ay] *= m; Q[ch.az] *= m; Q[ch.aw] = Math.max(Q[ch.aw], 0.8 * k);
    Q[ch.fwd] += 0.15 * k;
  } else { Q[ch.fz] += 0.12 * k; }
}
const strike = (list, o = {}) => (P, t, c, S, B) => {
  const L = typeof list === 'function' ? list(S, c) : list; if (!L) return;
  const tk = pick(S, L, 20 + variant(S, c)); if (!tk || !tk.h) return;
  const hit = c.hits?.[0] ?? c.dur * 0.4, dur = c.dur, flip = !!o.flip;
  const Q = pose(S, tk, warp(tk, t, hit, dur, o), Q0, flip);
  const limb = flip ? tk.limb.slice(0, -1) + (tk.limb.endsWith('L') ? 'R' : 'L') : tk.limb;
  const k = t <= hit ? sm(hit * 0.3, hit, t) : 1 - sm(hit, hit + (dur - hit) * 0.6, t);
  const k2 = t <= hit ? (t / hit) ** 2 : Math.max(0, 1 - (t - hit) / ((dur - hit) * 0.5)) ** 1.5;
  drive(Q, limb, k2, o, S.rig);
  if (o.kick) { Q[C.plant] = 0; }
  o.pre?.(Q, P, c, S, k);
  const w = (1 - (o.keep || 0)) * (1 - S.K.odd * 0.6);
  const e = sm(0, hit * (o.in ?? MT.strikeInFrac), t) * (1 - sm(dur - (dur - hit) * (o.out ?? MT.strikeOutFrac), dur, t));
  Q1.set(P); mixG(Q1, Q, w, G.all); if (o.kick) Q1[C.plant] = 0;
  // broad bodies can't fold or twist as far
  const bulk = S.rig.wide * (o.bulk ?? 0.35);
  if (bulk > 0.01) { mixG(Q1, P, bulk, G.core); if (!o.kick) mixG(Q1, P, bulk, G.legs); }
  if (o.grip !== undefined) for (const s of 'LR') Q1[SIDE[s].cu] = o.grip;
  o.after?.(Q1, P, c, S, k);
  for (let i = 0; i < G.all.length; i++) { const j = G.all[i]; P[j] = B[j] + (Q1[j] - B[j]) * e; }
  if (o.kick) P[C.plant] = e > 0.3 ? 0 : P[C.plant];
};
const kf = (a, b) => S => (S.rig.style.fight === 'kungfu' ? a : b);
T.jab = strike(kf('jab', 'ujab'));
T.jab2 = strike(kf('cross', 'ucross'));
T.hook = strike('hook', { lunge: 0.06, bulk: 0.5 });
T.uppercut = strike('uppercut', { lunge: 0.1, keep: 0.35, pre: (Q, P, c, S, k) => { const d = c.t < c.hits[0] ? Math.sin((c.t / c.hits[0]) * Math.PI) : 0; Q[C.hy] += 0.08 * k - 0.15 * d; Q[C.sx] += 0.2 * d - 0.2 * k; Q[C.ayR] += 0.2 * k; Q[C.azR] += 0.35 * k; Q[C.axR] += 0.05 * k; Q[C.awR] = 1; Q[C.shrugR] += 0.2 * k; } });
T.kick = strike(kf('kick kick2', 'kick'), { kick: 1, lunge: 0.06 });
T.kick_high = strike('kickhigh', { kick: 1, lunge: 0.06 });
T.slash = strike('slash', { lunge: 0.08, keep: 0.2, bulk: 0.6 });
T.slash2 = strike('slash2', { lunge: 0.08, keep: 0.3, bulk: 0.6 });
T.overhead = strike('overhead', { lunge: 0.08, keep: 0.55 });
T.claw = strike('claw', { lunge: 0.06, keep: 0.45, bulk: 0.6 });
T.throw = strike('throw', { lunge: 0.05, wind: 1.2, keep: 0.4, bulk: 0.6 });

// Keyed strikes that borrow captured body mechanics.
const under = (list, w = 0.6, g = G.core) => (P, t, c, S) => {
  const tk = pick(S, list, 20); if (!tk) return; const hit = c.hits?.[0] ?? c.dur * 0.4;
  addG(P, pose(S, tk, warp(tk, t, hit, c.dur), Q0), firstOf(S, tk), w * env(c.u, 0.15, 0.3), g);
};
T.slap = under('hookR', 0.5);
T.hammer = under('overhead', 0.4, G.head);
T.grab = under('ucross', 0.4, G.torso);
T.headbutt = under('bodyhook', 0.4, G.torso);
T.belly_bump = under('bodyhook', 0.4, G.torso);

// ------------------------------------------------------------------ reactions
const react = (list, w, o = {}) => (P, t, c, S, B) => {
  const tk = pick(S, list, 30 + variant(S, c)); if (!tk) return;
  // these takes open mid-recoil and settle, so the last frame is the reference
  const flip = rnd(S.seed, variant(S, c)) < 0.5, u = c.u, Q = pose(S, tk, u * tk.d, Q0, flip), R0 = firstOf(S, tk, flip, tk.d);
  const e = env(u, 0.1, 0.4);
  mixG(P, B, (o.drop ?? 0.4), G.all);
  addG(P, Q, R0, w * e, G.core); addG(P, Q, R0, w * e * 0.8, G.hands); addG(P, Q, R0, w * e, G.shrug);
};
T.hit = react('hit0 hit1', MT.hitMul * 0.6, { drop: 0.25 });
T.hit_heavy = react('hit0 hit1', MT.hitMul * 0.9, { drop: 0.2 });
T.stagger = once('stagger', { keep: 0.4, in: 0.08, out: 0.3 });
T.dodge_l = once('dodgeL', { keep: 0.4, in: 0.15, out: 0.35, post: 0 });
T.dodge_r = once('dodgeR', { keep: 0.4, in: 0.15, out: 0.35, post: 0 });
T.dodge = once('duck', { keep: 0.5, in: 0.15, out: 0.35, post: 0 });
T.block = once('block block2', { keep: 0.5, in: 0.1, out: 0.35, post: 0 });
T.parry = once('parry', { keep: 0.4, in: 0.1, out: 0.35, post: 0 });
T.taunt = (P, t, c, S, B) => { const f = S.rig.style.fight; if (f === 'kungfu' || !f || f === 'sloppy') TAUNT(P, t, c, S, B); else over('taunt0', 0.6)(P, t, c, S); };
const TAUNT = once('taunt0 taunt1', { keep: 0.1, post: 0.2 });
T.windup = (P, t, c, S) => { const tk = clip('fight10'); if (tk) life(S, P, tk, t * 1.5 + S.phase, 0.8 * sm(0, 0.4, c.u), G.core); };
T.windup_heavy = T.windup;

// Falls end where the keyed `down` pose lies, so the simulation's idea of the head still holds.
function lyingShift(R) { const headUp = (R.I.eyeY || R.H * 0.9) - R.hipRest.y; return (headUp - 0.38 * R.H) / R.L; }
const fall = (list, o = {}) => (P, t, c, S, B) => {
  if (S.K.odd >= 1) return;
  const tk = pick(S, list, 40 + variant(S, c)); if (!tk) return;
  const u = c.u, flip = rnd(S.seed, 41 + variant(S, c)) < 0.5;
  // land at the same moment the keyed fall does
  const land = o.land ?? 0.6, at = o.at ?? 0.6, x = u < land ? (u / land) * at : at + ((u - land) / (1 - land)) * (1 - at);
  const Q = pose(S, tk, x * tk.d, Q0, flip);
  Q[C.gz] += lyingShift(S.rig) * sm(0.1, land, u); Q[C.gx] *= 0.5;
  if (o.spin) { // whirl about the vertical while falling
    const r = clamp(u / land), a = (1 - (1 - r) ** 2) * TAU * o.spin;
    if (r < 1) { e1.set(Q[C.grx], Q[C.gry], Q[C.grz], 'YZX'); q1.setFromEuler(e1).premultiply(q2.setFromAxisAngle(UP, a)); e1.setFromQuaternion(q1, 'YZX'); Q[C.grx] = e1.x; Q[C.gry] = e1.y; Q[C.grz] = e1.z; }
    Q[C.gy] += Math.sin(r * Math.PI) * 0.3;
  }
  const e = sm(0, 0.1, u);
  Q1.set(P);
  // settle into a blend with the keyed sprawl
  const settle = sm(land + 0.1, 1, u) * (o.settle ?? 0.4);
  unwind(Q1, Q); mixG(Q, Q1, settle, G.all);
  for (let i = 0; i < G.all.length; i++) { const k = G.all[i]; P[k] = B[k] + (Q[k] - B[k]) * e; }
  if (e > 0 && e < 1) { P[C.air] = e; }
};
T.knockdown = fall('knockdown knockdown2', { land: 0.6, at: 0.6 });
T.ko = fall('ko', { land: 0.62, at: 0.55 });
T.ko_spin = fall('knockdown2 knockdown', { land: 0.8, at: 0.6, spin: 2 });
T.faint = fall('ko', { land: 0.8, at: 0.55, settle: 0.8 });
T.get_up = (P, t, c, S, B) => {
  if (S.K.odd >= 1) return;
  const tk = pick(S, 'getup getup2', 50 + variant(S, c)); if (!tk) return;
  const u = c.u, Q = pose(S, tk, u * tk.d, Q0, rnd(S.seed, 51 + variant(S, c)) < 0.5);
  Q[C.gz] += lyingShift(S.rig) * (1 - sm(0.1, 0.7, u));
  Q1.set(P); unwind(Q1, Q); mixG(Q, Q1, 0.4 * (1 - sm(0, 0.25, u)), G.all);
  const e = 1 - sm(0.75, 1, u);
  for (let i = 0; i < G.all.length; i++) { const k = G.all[i]; P[k] = B[k] + (Q[k] - B[k]) * e; }
};
T.kick_spin = (P, t, c, S, B) => {
  const tk = clip('kickspin'); if (!tk || S.K.odd >= 1) return;
  const hit = c.hits?.[0] ?? 0.38, dur = c.dur;
  const x = t < hit ? tk.h * (t / hit) : tk.h + (tk.d - tk.h) * ((t - hit) / (dur - hit));
  const Q = pose(S, tk, x, Q0), y0 = firstOf(S, tk)[C.gry], y1 = firstOf(S, tk, false, tk.d)[C.gry];
  const e = sm(0, hit * 0.3, t) * (1 - sm(dur * 0.8, dur, t));
  const turns = Math.round((y1 - y0) / TAU) * TAU;
  // start from the stance's facing and finish a whole turn on
  const y = Q[C.gry] - y0 * (1 - sm(0, hit, t)) - (y1 - y0 - turns) * sm(hit, dur, t);
  Q1.set(B); mixG(Q1, Q, 1, G.all);
  for (let i = 0; i < G.all.length; i++) { const k = G.all[i]; P[k] = B[k] + (Q1[k] - B[k]) * e; }
  P[C.gry] = 0; P[C.spin] = y; P[C.gy] = Math.sin(clamp((t - hit * 0.4) / (dur * 0.85 - hit * 0.4)) * Math.PI) * 0.3; P[C.plant] = e > 0.3 ? 0 : 1;
};

// ------------------------------------------------------------------ hook
const made = new Map();
const BASE = newPose();
function wrap(name, own, fn) {
  const keyed = !!(own.fn || own).keyed, run = own.fn || own;
  const w = (P, t, c) => {
    const S = castOf(c.fig), act = c.layer === 'act';
    if (act) BASE.set(P);
    run(P, t, c);
    try {
      // keyed clips run on raw time; ours use the same clock as c.hits
      if (act) fn(P, keyed ? t : t / (c.warp || 1), c, S, BASE); else fn(P, t, c, S, run);
    } catch (e) { c.fig.moOff = true; console.error(`motion clip ${name} on ${c.fig.id}`, e); }
  };
  Object.assign(w, own); w.keyed = keyed; w.captured = true; w.own = own;
  return w;
}
export function clipHook(fig, name, own) {
  if (!own || !MT.on.clips) return null;
  let w = made.get(name);
  if (w === undefined) { const fn = T[name] || (LIB[name]?.loco ? T.idle : null); w = fn ? wrap(name, LIB[name] || own, fn) : null; made.set(name, w); }
  return w && w.own === own && usable(fig) ? w : null;
}
export const covered = () => Object.keys(T);
