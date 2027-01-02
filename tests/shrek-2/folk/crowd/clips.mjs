// Seamless loops performed by crowd members. fn(P, u, c): u runs 0..1 over the loop.
// c: { fem, heavy, small, B, hold } hold: what the right hand carries ('pole', 'cup', 'flag', 'load', 'basket').
import { Pose } from './solver/pose.js';
import { mix } from './solver/body.js';
import * as K from './solver/shapes.js';
import { GESTURES as GS } from './solver/talk.js';
import { live, once, chatter } from './capture.mjs';

const { L, R, C, sin, cos, ease, seg, env, bump, frac, lerp, TAU, palmUp, palmDown, palmFwd, lowElbows, outElbows, crossed, clasped, behind, vee, together, hop } = K;
const S = (u, n = 1, o = 0) => sin(TAU * (u * n + o));
const Cc = (u, n = 1, o = 0) => cos(TAU * (u * n + o));
const both = [L, R];
const low = (P, s) => P.elbow(s, 0.5, -0.8, -0.4);

let QA, QB;
// Blend between keyed poses around the loop. keys: [[u, fn(P)], ...]
function seq(P, u, keys, fade = 0.12) {
  QA ||= new Pose(P.B); QA.B = P.B;
  let i = keys.length - 1; for (let k = 0; k < keys.length; k++) if (keys[k][0] <= u) i = k;
  const prev = keys[(i + keys.length - 1) % keys.length], w = ease((u - keys[i][0]) / fade);
  if (w >= 1) { keys[i][1](P); return; }
  QA.copy(P); prev[1](QA); keys[i][1](P); mix(P.v, QA.v, P.v, w);
}
function over(P, w, fn) { if (w <= 0) return; QB ||= new Pose(P.B); QB.B = P.B; QB.copy(P); fn(QB); mix(P.v, P.v, QB.v, w); }

// ---- shared layers
function life(P, u, c, k = 1, o = 0, arms = 0.25, clip) {
  // captured shifts of weight where the bank has them
  if (live(P, u, c, c.dur, { i: Math.round(o * 10), w: 1.5 * k, arms, clip })) return;
  const b = S(u, 2, o), w = S(u, 1, o + 0.2) * k;
  P.v[C.bend] -= b * 0.02 * k; P.v[C.shL] += b * 0.03 * k; P.v[C.shR] += b * 0.03 * k;
  P.shift(w * 0.035, -0.015, 0); P.v[C.hipTilt] -= w * 0.05; P.v[C.lean] -= w * 0.035;
  P.v[C.turn] += (S(u, 1, o + 0.6) * 0.08 + S(u, 3, o) * 0.02) * k; P.v[C.nod] += S(u, 2, o + 0.3) * 0.03 * k;
}
function stand(P, c) {
  P.rest(); P.feet(c.heavy ? 0.09 : c.fem ? 0.0 : 0.05, 0, 0); P.hangs(0, c.out || 0); P.spine(c.stoop ?? 0.03);
}
// Weight on one leg.
function contra(P, s, k = 1) { P.shift(0.06 * s * k, -0.02, 0); P.pelvis(0, 0.06 * s, -0.08 * s * k); P.lean(-0.05 * s * k); P.step(-s, 0.06 * k, 0, 0.1 * k); P.ankle(-s, 0.1, 0.3); }
// A bounce: 0 on the ground, 1 at the top. Returns lift.
function bounce(P, u, n, amp, air = 0) {
  const f = frac(u * n), up = 0.5 - 0.5 * cos(TAU * f), h = Math.max(0, -cos(TAU * f));
  P.shift(0, -amp * (1 - up), 0);
  if (air) { hop(P, air * h * h); P.ankles(0.5 * h); }
  return up;
}
const cup = (P, s) => P.blade(s, 0, 1, 0, -0.4, 0.1, 1).grip(s, 0.8);
const pole = (P, s, lean = 0.05, side = 0) => P.wield(s, side, 1, lean, -0.3, 0, 1).fist(s);

// How a carried thing is held when nothing else is asked of that arm.
export function carry(P, u, c, mode = 'idle') {
  const h = c.hold; if (!h) return;
  const hi = mode === 'cheer', mv = mode === 'walk' || mode === 'run';
  if (h === 'pole') {
    if (hi) { const k = S(u, 2); P.arm(R, 0.25, 0.15 + 0.25 * k, 0.35); P.elbow(R, 1, -0.6, 0); pole(P, R, 0.12 + 0.08 * k, 0.08); }
    else if (mode === 'bow') { P.arm(R, 0.3, -0.5, 0.3); pole(P, R, 0.1); }
    else { P.arm(R, 0.22 + (c.out || 0), -0.5, 0.32 + (mv ? 0.03 * S(u) : 0)); P.elbow(R, 0.5, -0.5, -0.7); pole(P, R, mv ? 0.12 : 0.03, 0.03); }
  } else if (h === 'flag') {
    if (hi || mode === 'dance') { const k = S(u, 2); P.arm(R, 0.35 + 0.2 * k, 0.62, 0.3); P.elbow(R, 1, -0.6, 0); P.wield(R, 0.5 * k, 1, 0.2, 0, 0.3, 1).fist(R); }
    else { P.mid(R, 1.0, -0.5 + (mv ? 0.03 * S(u, 2) : 0), 0.4); low(P, R); P.wield(R, 0.15, 1, 0.25, -0.3, 0.2, 1).fist(R); }
  } else if (h === 'cup') {
    if (hi || mode === 'dance') { const k = S(u, 2); P.arm(R, 0.3, 0.3 + 0.12 * k, 0.55); P.elbow(R, 0.8, -1, 0); cup(P, R); }
    else { P.mid(R, 0.95, -0.48, 0.4); low(P, R); cup(P, R); }
  } else if (h === 'fan') {
    const k = S(u, hi ? 4 : 6);
    if (hi) { P.arm(R, 0.4 + 0.15 * k, 0.6, 0.3); P.elbow(R, 1, -0.6, 0); P.wield(R, 0.5 * k, 1, 0.1, 0, 0.5, 1).grip(R, 0.8); }
    else { P.mid(R, 0.75, -0.28, 0.42); low(P, R); P.wield(R, -0.2 + 0.3 * k, 1, 0.1, -0.5, 0.5, 1).grip(R, 0.8); }
  } else if (h === 'parasol') {
    P.mid(R, 0.9, -0.35 + (hi ? 0.1 * S(u, 2) : 0), 0.35); low(P, R); P.wield(R, -0.12, 1, -0.22, -0.5, 0.1, 1).fist(R);
  } else if (h === 'basket') {
    P.arm(L, 0.12 + (c.out || 0), -0.62, 0.36); P.elbow(L, 0.4, -0.3, -1); P.aim(L, -0.5, 0.2, 1, -0.5, 1, 0).grip(L, 0.6);
  } else if (h === 'load') {
    const k = mv ? 0.01 * S(u, 2) : 0;
    P.mids(1.05, -0.55 + k, 0.42); P.elbows(0.5, -0.6, -0.6); P.aims(0, 0.1, 1, -1, 0.4, 0); P.grips(0.5); P.bend(-0.07);
  } else if (h === 'tray') {
    P.arm(R, 0.3, -0.05, 0.4); P.elbow(R, 0.6, -1, 0); P.aim(R, 0.2, 0, 1, 0, 1, 0).open(R);
  } else if (h === 'cane') {
    if (hi) { P.arm(R, 0.3, -0.6, 0.4); P.elbow(R, 0.5, 0, -1); P.wield(R, 0, 1, -0.1, -0.2, -0.2, 1).fist(R); return; }
    P.arm(R, 0.25, -0.72, 0.35 + (mv ? 0.15 * S(u) : 0)); P.elbow(R, 0.5, 0, -1); P.wield(R, 0, 1, -0.1, -0.2, -0.2, 1).fist(R);
  }
}
const free = c => (c.hold === 'basket' ? R : c.hold && c.hold !== 'load' ? L : R);
const talkJaw = (u, n = 14) => Math.max(0, S(u, n)) * (0.25 + 0.2 * S(u, 3));

export const CLIPS = {};
// def(name, seconds, frames, fn, o)
const def = (name, dur, n, fn, o = {}) => { CLIPS[name] = { name, dur, n, fn, mode: 'idle', ...o }; };

// ------------------------------------------------------------ idle
def('idle', 8, 40, (P, u, c) => { stand(P, c); contra(P, L, 0.6); life(P, u, c, 1, 0, 0.7); once(P, u, c, 'fg_shift', 0.3, 0.85, { w: 0.8 }); });
def('idle2', 8, 40, (P, u, c) => { stand(P, c); contra(P, R, 0.8); if (c.fem) clasped(P, -0.6, 0.14); else { P.akimbo(R); } life(P, u, c, 1, 0.4, 0.2); P.tilt(0.05); });
def('fidget', 7, 42, (P, u, c) => { stand(P, c); contra(P, L, 0.4); life(P, u, c, 1, 0.2, 0.6); if (!once(P, u, c, c.fem ? 'fg_hair' : 'fg_scratch', 0.15, 0.8)) GS.chin(P, R, 0); P.look(0.6); });
def('fidget2', 7, 42, (P, u, c) => { stand(P, c); life(P, u, c, 1, 0.5, 0.6); if (!once(P, u, c, c.fem ? 'fg_nails' : 'fg_face', 0.1, 0.75)) GS.fret(P, R, 0, u * 6); P.look(0.6); });
def('fidget3', 7, 42, (P, u, c) => { stand(P, c); contra(P, R, 0.5); life(P, u, c, 1, 0.8, 0.6); if (!once(P, u, c, c.fem ? 'fg_dust' : 'fg_yawn', 0.2, 0.85)) GS.chin(P, L, 0); if (!c.fem) P.jaw(0.6 * env(u, 0.4, 0.6, 0.08)); P.look(0.5); });
def('crossed', 6, 20, (P, u, c) => { stand(P, c); P.feet(0.1); crossed(P); P.spine(-0.04); life(P, u, c, 0.7); P.nod(0.06 * bump(u, 0.5, 0.6)); });
def('hips', 6, 20, (P, u, c) => { stand(P, c); P.feet(0.12); P.akimbo(L).akimbo(R); P.spine(-0.06); P.head(-0.06); life(P, u, c, 0.7, 0.3); });
def('clasp', 6, 20, (P, u, c) => { stand(P, c); if (c.fem) clasped(P, -0.58, 0.16); else behind(P); P.spine(-0.02); life(P, u, c, 0.8, 0.7); });
def('look', 7, 42, (P, u, c) => {
  stand(P, c); life(P, u, c, 0.6);
  if (once(P, u, c, 'fg_look', 0.05, 0.75, { neck: 0.6, w: 0.85 })) { P.look(1 - 0.8 * env(u, 0.1, 0.7, 0.1)); return; }
  const k = ease(seg(u, 0.08, 0.2)) - 2 * ease(seg(u, 0.42, 0.58)) + ease(seg(u, 0.8, 0.92));
  P.turn(k * 0.8); P.twist(k * 0.25); P.nod(-0.05 * Math.abs(k)); P.look(1 - Math.abs(k));
  over(P, env(u, 0.6, 0.85, 0.08), Q => { const s = free(c); Q.face(s, 1.2, 1.0 + S(u, 16) * 0.06, -0.8); Q.elbow(s, 1, 0.1, 0.3); Q.aim(s, -0.5, 0.8, -0.2, -1, -0.3, 0).grip(s, 0.5); });
});
def('chat', 6, 54, (P, u, c) => {
  stand(P, c); contra(P, L, 0.5); life(P, u, c, 0.8); const s = free(c), b = Math.max(0, S(u, 8));
  if (chatter(P, u, c, [['calm', 0.8], ['warm', 0.9], ['calm', 0.6]])) { P.nod(b * 0.04); P.jaw(talkJaw(u, 18)); P.look(0.5); return; }
  const one = c.hold && c.hold !== 'load';
  seq(P, u, [[0, Q => GS.offer(Q, s, b)], [0.25, Q => (one ? GS.count : GS.explain)(Q, s, b)], [0.5, Q => (one ? GS.self : GS.open)(Q, s, b)], [0.72, Q => (one ? GS.self : GS.clasp)(Q, s, b * 0.5)]], 0.08);
  P.nod(b * 0.06); P.tilt(0.06 * S(u)); P.jaw(u < 0.72 ? talkJaw(u, 18) : 0.1); P.look(0.5);
});
def('chat3', 6, 54, (P, u, c) => {
  stand(P, c); life(P, u, c, 0.8, 0.9);
  if (!chatter(P, u, c, [['bright', 0.7], ['grand', 0.5], ['doubt', 0.8]], { seed: 1 })) GS.explain(P, R, Math.max(0, S(u, 8)));
  P.jaw(talkJaw(u, 17)); P.look(0.5);
});
def('chat2', 5, 46, (P, u, c) => {
  stand(P, c); contra(P, R, 0.5); life(P, u, c, 0.8, 0.5); const s = free(c), b = Math.max(0, S(u, 7));
  if (chatter(P, u, c, [['doubt', 0.7], ['bright', 0.5], ['warm', 0.6]], { seed: 2 })) { once(P, u, c, 'react_shrug', 0.55, 0.98, { w: 0.9 }); P.jaw(u < 0.6 ? talkJaw(u, 15) : 0); P.look(0.6); return; }
  seq(P, u, [[0, Q => GS.self(Q, s, b)], [0.3, Q => GS.point(Q, s, b)], [0.5, Q => GS.shrug(Q, s, b)], [0.75, Q => GS.chin(Q, s, b)]], 0.08);
  P.nod(b * 0.05); P.jaw(u < 0.7 ? talkJaw(u, 15) : 0); P.look(0.6);
});
def('listen', 6, 40, (P, u, c) => {
  stand(P, c); contra(P, R, 0.5); if (c.fem) clasped(P); else P.akimbo(L); life(P, u, c, 0.7, 0.2);
  live(P, u, c, c.dur, { clip: 'listen_warm', upper: true, w: 1.2, arms: 0.2 });
  P.nod(Math.max(0, S(u, 8)) * 0.14 * env(u, 0.15, 0.5, 0.08)); P.tilt(0.08);
  const k = env(u, 0.6, 0.92, 0.06) * Math.abs(S(u, 14)); P.bend(-0.06 * env(u, 0.6, 0.92, 0.06)); P.shrug(k * 0.1); P.jaw(0.4 * env(u, 0.6, 0.92, 0.06));
});
def('gossip', 5, 36, (P, u, c) => {
  stand(P, c); life(P, u, c, 0.6); const s = free(c), k = env(u, 0.1, 0.7, 0.12);
  P.lean(0.14 * s * k); P.turn(0.5 * s * k); P.twist(0.15 * s * k); P.bend(0.08 * k);
  over(P, k, Q => { Q.atMouth(s, 0.55, 0, 0.45, -0.2, 1, 0.3, -1, 0, 0.3); Q.grip(s, 0.2); });
  P.jaw(k * talkJaw(u, 16) + 0.3 * bump(u, 0.75, 0.95)); P.look(0.3);
});
def('drink', 5, 36, (P, u, c) => {
  stand(P, c); contra(P, L, 0.6); life(P, u, c, 0.7); P.akimbo(L); carry(P, u, { ...c, hold: 'cup' });
  const k = env(u, 0.3, 0.7, 0.12);
  over(P, k, Q => { Q.face(R, 0.5, -0.5, 1.0); Q.elbow(R, 0.7, -0.8, 0.2); Q.blade(R, -0.3, 0.6, -0.7, -0.6, 0.3, 0.6).grip(R, 0.8); Q.nod(-0.3); Q.bend(-0.08); });
  P.look(1 - k);
}, { own: true });
def('guard', 6, 16, (P, u, c) => { stand(P, c); P.feet(0.1); P.spine(-0.05); P.head(-0.05); P.hang(L, 0, 0.04); P.fist(L); life(P, u, c, 0.4); });

def('uneasy', 6, 30, (P, u, c) => {
  // wary onlookers: drawn in, glancing at a neighbour
  stand(P, c); life(P, u, c, 1, 0, 0.4, 'idle_nervous'); const k = env(u, 0.35, 0.7, 0.1);
  if (c.fem) GS.fret(P, R, 0, u * 6); else { crossed(P); }
  P.spine(-0.05); P.shrug(0.12); P.turn(0.6 * k); P.lean(0.05 * k); P.jaw(k * talkJaw(u, 16) * 0.7); P.look(1 - k);
});
def('fret', 5, 30, (P, u, c) => {
  stand(P, c); life(P, u, c, 1, 0.5, 0.4, 'idle_nervous'); const s = free(c);
  if (chatter(P, u, c, [['fear', 0.5], ['doubt', 0.4]], { amp: 0.8, big: 1 })) { P.spine(0.06 + P.v[C.bend]); P.shrug(0.1); P.look(0.9); return; }
  seq(P, u, [[0, Q => GS.chin(Q, s, 0)], [0.5, Q => GS.fret(Q, s, 0, u * 6)]], 0.12);
  P.spine(0.06); P.shrug(0.1); P.shift(0.03 * S(u, 2), -0.02, -0.03); P.look(0.9);
});
def('laugh', 3, 30, (P, u, c) => {
  stand(P, c); const k = Math.abs(S(u, 5)), e = 0.5 + 0.5 * S(u);
  P.belly(R, 0.4, 0.4).aim(R, -1, 0, 0.2, 0, 0, -1); P.elbow(R, 0.8, -0.5, 0);
  if (c.fem) P.atMouth(L, 0.3, -0.6, 0.7); else P.akimbo(L);
  P.spine(-0.1 * e + 0.12 * (1 - e) + k * 0.03); P.shrug(k * 0.12); P.head(-0.2 * e + 0.1); once(P, u, c, 'react_laugh', 0, 1, { w: 0.7 }); P.jaw(0.35 + 0.3 * k); P.look(0.4);
});
def('peer', 6, 24, (P, u, c) => {
  // up on the toes to see over the row in front
  stand(P, c); const k = env(u, 0.1, 0.85, 0.15), s = free(c);
  P.shift(0, 0.07 * k, 0); P.ankles(0.6 * k); P.lean(0.1 * S(u) * k); P.spine(-0.05 * k); P.head(-0.05);
  over(P, k, Q => { Q.face(s, 0.5, 1.1, 0.9); Q.elbow(s, 1, 0, 0.2); Q.aim(s, -1, 0.1, 0.3, 0, -1, 0).open(s); });
});

// ------------------------------------------------------------ work
// Benches and belts stand about chest high on a small worker.
def('work', 2.4, 24, (P, u, c) => {
  stand(P, c); P.feet(0.1);
  for (const s of both) { P.mid(s, 0.7, 0.12 + Math.max(0, S(u, 2, s > 0 ? 0.3 : 0)) * 0.16, 0.62 + S(u, 2) * 0.1); palmDown(P, s); }
  P.elbows(0.8, -0.8, -0.2); P.grips(0.3); P.spine(0.1 + S(u, 2) * 0.04, S(u) * 0.1, 0); P.head(0.05, S(u) * 0.2, 0); P.shift(S(u) * 0.04, -0.02, 0); P.look(0.2);
}, { own: true });
def('work2', 3, 30, (P, u, c) => {
  // lifting things off the line and setting them down further along
  stand(P, c); const k = S(u), lift = Math.abs(Cc(u)) * 0.25;
  P.mid(L, 0.4 + k * 0.5, 0.15 + lift, 0.6); P.mid(R, 0.4 - k * 0.5, 0.15 + lift, 0.6); P.elbows(0.8, -0.8, -0.2); P.aims(-0.3, 0.1, 1, -1, 0, 0); P.grips(0.5);
  P.spine(0.08, k * 0.25, 0); P.head(0.08, k * 0.3, 0.06); P.look(0.2);
}, { own: true });
def('stir', 2.4, 24, (P, u, c) => {
  // sweeping the floor
  stand(P, c); P.feet(0.12); const k = S(u, 2);
  for (const s of both) { P.mid(s, 0.3 + k * 0.6 * s, -0.45 + (s > 0 ? 0.16 : 0), 0.5 + Cc(u, 2) * 0.08); P.wield(s, -k * 0.25 * s, 1, -0.4, -0.3, 0, 1); P.fist(s); }
  P.elbows(0.8, -0.5, -0.3); P.spine(0.22 + S(u, 4) * 0.03, k * 0.25, 0); P.head(0.22); P.shift(k * 0.05, -0.04, 0); P.look(0.2);
}, { own: true });
def('ladle', 2.8, 28, (P, u, c) => {
  // working a long hooked paddle over the rim of a vat
  stand(P, c); P.stance(L, 0.12, 0.12, 0.04); const x = Cc(u, 2), z = S(u, 2);
  P.mid(R, 0.35 - x * 0.3, -0.25, 0.45 + z * 0.12); P.mid(L, -0.15 + x * 0.3, 0.05, 0.6 + z * 0.12);
  for (const s of both) { P.edge(s, x * 0.1, 1, 0.3 + z * 0.06, -s * 0.6, 0, 1); P.fist(s); }
  P.elbows(0.8, -0.7, -0.2); P.spine(0.02 + z * 0.08, x * 0.18, 0); P.head(-0.3, x * 0.1, 0); P.shift(x * 0.05, -0.02, 0); P.look(0.1);
}, { own: true });
def('hammer', 1.6, 20, (P, u, c) => {
  stand(P, c); P.stance(L, 0.12, 0.1, 0.03);
  const f = frac(u * 2), h = f < 0.65 ? ease(f / 0.65) : 1 - ease((f - 0.65) / 0.18);
  P.mid(R, 0.7, 0.0 + h * 0.5, 0.6 - h * 0.2); P.wield(R, 0, lerp(0.15, 1, h), lerp(1, -0.1, h), 0, -1 * (1 - h), h + 0.05); P.fist(R); P.elbow(R, 0.7, -0.7, -0.3);
  P.mid(L, 0.5, 0.1, 0.6); palmDown(P, L); P.spine(0.12 - h * 0.1); P.head(0.05); P.look(0.2);
}, { own: true });
def('inspect', 4, 28, (P, u, c) => {
  stand(P, c); life(P, u, c, 0.5); const k = env(u, 0.15, 0.8, 0.15);
  P.mid(R, 0.8, lerp(-0.45, 0.25, k), 0.55); low(P, R); cup(P, R); P.akimbo(L);
  P.nod(lerp(0.2, -0.25, k)); P.tilt(0.15 * k * S(u, 2)); P.twist(0.1 * S(u)); P.look(0.2);
}, { own: true });
def('gauge', 5, 30, (P, u, c) => {
  // reading the gauges on a still, then jotting it down
  stand(P, c); life(P, u, c, 0.5); const k = env(u, 0.1, 0.55, 0.1);
  P.mid(L, 0.5, -0.35, 0.45); P.aim(L, -0.4, 0.3, 1, -0.3, 1, -0.3).grip(L, 0.5); low(P, L);
  P.mid(R, 0.1 + S(u, 12) * 0.08, -0.25 + Cc(u, 9) * 0.03, 0.5); P.aim(R, -0.5, -0.5, 1, -0.5, -1, 0).grip(R, 0.6); low(P, R);
  over(P, k, Q => { Q.arm(R, 0.3, 0.45 + 0.05 * S(u, 6), 0.75); Q.elbow(R, 0.8, -1, 0); Q.aim(R, 0, 0.5, 1, -0.7, -0.7, 0); Q.point(R); });
  P.spine(-0.1 * k); P.head(lerp(0.3, -0.4, k), 0.15 * S(u) * k, 0); P.look(0.2);
}, { own: true });

// ------------------------------------------------------------ cheer
def('cheer', 1.6, 24, (P, u, c) => {
  stand(P, c); P.feet(0.1); const h = bounce(P, u, 2, 0.08, 0.1), k = S(u, 2, 0.1);
  vee(P, 1, k * 0.08); P.nudge(L, 0, k * 0.14 - 0.06, 0).nudge(R, 0, -k * 0.14 - 0.06, 0); P.fists();
  P.spine(-0.1 + 0.06 * (1 - h), k * 0.12, 0); P.head(-0.18 + 0.06 * (1 - h)); P.jaw(0.45 + 0.3 * h); P.shrug(0.1);
}, { mode: 'cheer' });
def('cheer2', 1.4, 20, (P, u, c) => {
  stand(P, c); P.feet(0.1); const s = free(c), f = frac(u * 2), k = f < 0.3 ? ease(f / 0.3) : 1 - ease((f - 0.3) / 0.7);
  P.shift(0, -0.07 * (1 - k), 0); P.arm(s, 0.25, 0.45 + 0.45 * k, 0.3 - 0.1 * k); P.elbow(s, 1, -0.5, 0); P.fist(s);
  P.mid(-s, 1.1, -0.55, 0.3); low(P, -s); P.fist(-s);
  P.spine(-0.04 - 0.08 * k, 0.15 * s * k, -0.06 * s * k); P.head(-0.15); P.jaw(0.3 + 0.45 * k);
}, { mode: 'cheer' });
def('wave', 1.6, 24, (P, u, c) => {
  stand(P, c); const s = free(c), k = S(u, 3);
  P.arm(s, 0.5 + k * 0.2, 0.62, 0.25); P.elbow(s, 1, -0.8, 0); P.aim(s, k * 0.6, 1, 0.1, 0, 0, 1); P.open(s);
  if (c.fem) { P.heart(-s, 0.3).nudge(-s, 0.2, -0.1, 0.1).aim(-s, -1, 0.3, 0, 0, 0, -1); P.elbow(-s, 0.8, -0.6, 0); } else P.akimbo(-s);
  P.lean(-0.06 * s + 0.03 * S(u)); P.shift(0.04 * S(u), -0.02 + 0.02 * Math.abs(S(u, 1)), 0); P.head(-0.1, 0, 0.08 * s); P.jaw(0.35 + 0.2 * S(u));
}, { mode: 'cheer' });
def('wave2', 2, 28, (P, u, c) => {
  stand(P, c); P.feet(0.1); const k = S(u, 2);
  P.shift(k * 0.08, -0.03, 0); P.spine(-0.06, 0, k * 0.14);
  P.arm(L, 0.3 + k * 0.3, 0.85, 0.15).arm(R, 0.3 - k * 0.3, 0.85, 0.15); P.elbows(1, -0.4, 0); P.aim(L, 0.2 + k * 0.5, 1, 0.1, 0, 0, 1).aim(R, 0.2 - k * 0.5, 1, 0.1, 0, 0, 1); P.opens();
  P.head(-0.12, 0, k * 0.08); P.jaw(0.5);
}, { mode: 'cheer' });
def('swoon', 2.4, 28, (P, u, c) => {
  // hands clasped at the cheek, swaying with delight
  stand(P, c); const k = S(u);
  for (const s of both) { P.face(s, 0.15 + 0.5 * s, -0.9, 0.7); P.elbow(s, 0.4, -1, 0.2); P.aim(s, -0.3 + 0.4 * s, 1, 0, -1, 0, 0).grip(s, 0.4); }
  P.shift(k * 0.06, -0.03 + 0.03 * Math.abs(S(u, 2)), 0); P.spine(-0.05, k * 0.2, k * 0.08); P.head(-0.08, 0, 0.2); P.shrug(0.15); P.jaw(0.3 + 0.2 * Math.abs(S(u, 2)));
}, { mode: 'cheer' });
def('hooray', 2.4, 32, (P, u, c) => {
  // two claps overhead then arms flung wide
  stand(P, c); P.feet(0.08); const h = bounce(P, u, 4, 0.05, 0.05), w = env(u, 0.5, 0.98, 0.12);
  const g = Math.abs(S(u, 2)) * 0.5;
  P.arms(lerp(-0.25 + g, 0.7, w), lerp(0.85, 0.55, w), 0.2); P.elbows(1, -0.3, 0); P.aims(lerp(-0.1, 0.6, w), 1, 0.1, lerp(-1, 0, w), 0, lerp(0, 1, w)); P.opens();
  P.spine(-0.1 - 0.05 * w); P.head(-0.15); P.jaw(0.35 + 0.4 * w + 0.1 * h);
}, { mode: 'cheer' });

def('jump', 1.2, 20, (P, u, c) => {
  stand(P, c); P.feet(0.08); const h = bounce(P, u, 2, 0.12, 0.16);
  P.arms(0.45, 0.55 + 0.3 * h, 0.2); P.elbows(1, -0.4, 0); P.fists(); P.spine(-0.1 * h + 0.08 * (1 - h)); P.head(-0.15); P.jaw(0.4 + 0.4 * h);
}, { mode: 'cheer' });
def('call', 2.4, 28, (P, u, c) => {
  // hands cupped to call out, then a wave
  stand(P, c); const w = env(u, 0.55, 0.98, 0.1), k = S(u, 5);
  for (const s of both) { P.atMouth(s, 0.75, -0.3, 0.9, -0.2, 0.6, 0.8, -1, 0, 0); P.elbow(s, 0.7, -0.8, 0.2); P.grip(s, 0.3); }
  over(P, w, Q => { Q.arm(R, 0.45 + k * 0.2, 0.65, 0.25); Q.elbow(R, 1, -0.8, 0); Q.aim(R, k * 0.5, 1, 0.1, 0, 0, 1); Q.open(R); Q.hang(L, 0, c.out || 0); });
  P.spine(0.08 * (1 - w)); P.head(-0.1); P.jaw(0.6 - 0.3 * w); P.shift(0, -0.03 * Math.abs(S(u, 2)), 0);
}, { mode: 'cheer' });
def('shake', 1.4, 20, (P, u, c) => {
  // an angry shaken fist
  stand(P, c); const s = free(c), k = S(u, 3); P.stance(s, 0.15, 0.1, 0.05);
  P.arm(s, 0.25, 0.35 + 0.15 * k, 0.6 + 0.1 * k); P.elbow(s, 1, -0.6, 0); P.fist(s); P.mid(-s, 1.1, -0.6, 0.25); P.fist(-s);
  P.spine(0.12, -0.15 * s, 0); P.head(-0.12); P.jaw(0.4 + 0.3 * Math.abs(k));
}, { mode: 'cheer' });

// ------------------------------------------------------------ applaud
function clapping(P, u, n, y, z) {
  const f = frac(u * n), k = f < 0.4 ? 1 - (f / 0.4) ** 2 : ease((f - 0.4) / 0.6);
  together(P, y, z, 0.1 + k * 0.55); P.aims(-0.25, 0.6, 0.8, -1, 0, 0); P.opens(); return k;
}
def('clap', 1.2, 24, (P, u, c) => { stand(P, c); const k = clapping(P, u, 4, -0.28, 0.42); P.spine(0.03); P.head(0.04 * (1 - k) - 0.04); P.jaw(0.15); }, { mode: 'clap' });
def('clap2', 1.6, 28, (P, u, c) => { stand(P, c); contra(P, L, 0.5); clapping(P, u, 4, -0.42, 0.36); P.twist(0.12); P.tilt(0.1); P.nod(0.05 * S(u)); P.shift(0.02 * S(u), 0, 0); }, { mode: 'clap' });
def('clap3', 1.2, 24, (P, u, c) => { stand(P, c); const k = clapping(P, u, 4, 0.15, 0.5); P.elbows(0.8, -0.8, 0); P.spine(-0.06); P.head(-0.12); P.shift(0, -0.03 * k, 0); P.jaw(0.4); }, { mode: 'clap' });

// ------------------------------------------------------------ gasp
const tremble = (u, n = 8) => S(u, n) * 0.008;
def('gasp', 3, 24, (P, u, c) => {
  stand(P, c); const s = free(c); P.shift(0, -0.02, -0.06); P.step(R, 0.04, 0, -0.15);
  P.atMouth(s, 0.25, -0.55, 0.75); P.grip(s, 0.2); P.heart(-s, 0.3).nudge(-s, 0.2, -0.1, 0.1).aim(-s, -1, 0.3, 0, 0, 0, -1); P.elbow(-s, 0.8, -0.6, 0);
  P.spine(-0.12 + tremble(u) - 0.02 * S(u)); P.shrug(0.2); P.head(-0.06); P.jaw(0.6);
}, { mode: 'gasp' });
def('gasp2', 3, 24, (P, u, c) => {
  stand(P, c); P.shift(0, -0.03, -0.05);
  for (const s of both) { P.atMouth(s, 1.05, 0.25, -0.1, -0.1, 1, 0.1, -1, 0, 0); P.elbow(s, 0.5, -1, 0.3); P.open(s); }
  P.spine(-0.08); P.shrug(0.25); P.head(-0.05, 0.12 * S(u, 2) * env(u, 0.3, 0.8, 0.1), 0); P.jaw(0.7);
}, { mode: 'gasp' });
def('gasp3', 3, 24, (P, u, c) => {
  stand(P, c); P.stance(L, 0.22, 0.1, 0.08); P.shift(0, 0, -0.12);
  P.mids(0.95, -0.2 + 0.02 * S(u), 0.42); lowElbows(P); palmFwd(P, L); palmFwd(P, R); P.opens(); P.spine(-0.16, 0.15, 0); P.head(-0.08); P.shrug(0.2); P.jaw(0.65);
}, { mode: 'gasp' });
def('gasp4', 3, 24, (P, u, c) => {
  // leaning in, pointing
  stand(P, c); const s = free(c); P.arm(s, 0.05, -0.05 + 0.03 * S(u, 3), 0.92); P.elbow(s, 0.6, -1, 0); P.aim(s, -0.1, 0.05, 1, -0.7, -0.7, 0); P.point(s);
  P.atMouth(-s, 0.3, -0.6, 0.7); P.spine(0.06, -0.2 * s, 0); P.shrug(0.12); P.jaw(0.55);
}, { mode: 'gasp' });

def('cower', 3, 20, (P, u, c) => {
  stand(P, c); P.drop(0.16); P.feet(0.1); P.spine(0.25 + tremble(u)); P.shrug(0.3); P.hunch(0.3);
  GS.guard(P, R, 0); P.head(-0.2, 0.1 * S(u), 0); P.jaw(0.5);
}, { mode: 'gasp' });

// ------------------------------------------------------------ dance (4 beats at 2 per second)
const beat = u => { const b = u * 4; return { b, s: sin(b * Math.PI), h: Math.abs(cos(b * Math.PI)), d: 1 - Math.abs(cos(b * Math.PI)) }; };
def('dance', 2, 32, (P, u, c) => {
  stand(P, c); const { s, h, d } = beat(u); P.feet(0.12);
  P.shift(s * 0.14, -0.1 + h * 0.07, 0); P.spine(0.08, s * 0.28, -s * 0.1); P.pelvis(0, 0, s * 0.08);
  P.step(R, 0, Math.max(0, s) * 0.12, 0.05).step(L, 0, Math.max(0, -s) * 0.12, 0.05);
  P.arm(L, 0.3, -0.3 + s * 0.35, 0.45).arm(R, 0.3, -0.3 - s * 0.35, 0.45); P.fists(); lowElbows(P); P.head(d * 0.14 - 0.05, s * 0.2, 0); P.jaw(0.3); P.look(0.4);
}, { mode: 'dance' });
def('dance2', 2, 32, (P, u, c) => {
  stand(P, c); const { b, h } = beat(u); P.feet(0.12);
  const f = frac(b / 2), k = ease(seg(f, 0.35, 0.55)) - ease(seg(f, 0.85, 1));
  P.shift(-0.1 + k * 0.2, -0.07 - 0.03 * (1 - h), 0); P.pelvis(0, 0, 0.1 - k * 0.2); P.spine(0, -0.2 + k * 0.3, 0.1 - k * 0.2);
  P.arm(R, lerp(0.55, -0.6, k), lerp(0.75, -0.6, k), lerp(0.2, 0.5, k)); P.point(R); P.akimbo(L); P.head(lerp(-0.25, 0.25, k), lerp(-0.4, 0.3, k), 0); P.jaw(0.35); P.look(0.2);
}, { mode: 'dance' });
def('dance3', 2, 32, (P, u, c) => {
  stand(P, c); const { s, h } = beat(u); P.feet(0.12);
  P.shift(s * 0.12, -0.07 + h * 0.08, 0); P.spine(-0.05, 0, s * 0.16); vee(P, 1); P.nudge(L, s * 0.28, 0, 0).nudge(R, -s * 0.28, 0, 0); P.opens(); P.head(-0.1, 0, s * 0.1);
  P.step(L, 0, Math.max(0, -s) * 0.1, 0).step(R, 0, Math.max(0, s) * 0.1, 0); P.jaw(0.4); P.look(0.4);
}, { mode: 'dance' });
def('dance4', 2, 32, (P, u, c) => {
  stand(P, c); const { s: w, h } = beat(u); P.feet(0.12);
  P.shift(0, -0.18 + h * 0.05, 0); P.pelvis(0, w * 0.5, 0); P.spine(0.1, -w * 0.4, 0);
  P.arm(L, 0.25, -0.5, 0.4 + w * 0.25).arm(R, 0.25, -0.5, 0.4 - w * 0.25); P.fists(); P.elbows(0.5, -0.3, -1);
  P.ankle(L, 0, 0.1 + w * 0.5).ankle(R, 0, 0.1 - w * 0.5); P.jaw(0.25); P.look(0.4);
}, { mode: 'dance' });
def('dance5', 2, 32, (P, u, c) => {
  stand(P, c); const { b, s } = beat(u), a = b * TAU; P.feet(0.1);
  P.shift(s * 0.06, -0.06, 0); P.mid(L, 0.3, -0.35 + sin(a) * 0.12, 0.42 + cos(a) * 0.12).mid(R, 0.3, -0.35 - sin(a) * 0.12, 0.42 - cos(a) * 0.12); P.fists(); outElbows(P);
  P.step(L, 0.05, Math.max(0, s) * 0.25, Math.max(0, s) * 0.35).step(R, 0.05, Math.max(0, -s) * 0.25, Math.max(0, -s) * 0.35); P.spine(-0.08); P.jaw(0.3); P.look(0.4);
}, { mode: 'dance' });
def('dance6', 2, 32, (P, u, c) => {
  // clapping on the beat with a side step
  stand(P, c); const { s, h } = beat(u); P.feet(0.1);
  P.shift(s * 0.14, -0.08 + h * 0.06, 0); P.spine(0.05, s * 0.3, -s * 0.08); P.pelvis(0, 0, s * 0.1);
  P.step(R, -0.05 * Math.max(0, s), Math.max(0, s) * 0.08, 0).step(L, -0.05 * Math.max(0, -s), Math.max(0, -s) * 0.08, 0);
  together(P, -0.15, 0.42, 0.1 + (1 - h) * 0.8); P.aims(-0.2, 0.7, 0.7, -1, 0, 0); P.opens(); P.head(0.1 * (1 - h), 0, s * 0.1); P.jaw(0.35); P.look(0.4);
}, { mode: 'dance' });
def('sway', 2, 28, (P, u, c) => {
  stand(P, c); const { s, h } = beat(u);
  P.shift(s * 0.1, -0.05 + h * 0.04, 0); P.spine(0, s * 0.2, -s * 0.1); P.pelvis(0, s * 0.15, s * 0.1);
  P.arm(L, 0.35, -0.1 + 0.2 * s, 0.4).arm(R, 0.35, -0.1 - 0.2 * s, 0.4); lowElbows(P); P.aims(0.3, 0.8, 0.5, -0.5, 0, 1); P.grips(0.3);
  P.head(0, -s * 0.2, s * 0.1); P.jaw(0.2); P.look(0.4);
}, { mode: 'dance' });
// ------------------------------------------------------------ bow
def('bow', 4, 12, (P, u, c) => {
  stand(P, c); const b = S(u) * 0.02;
  if (c.fem) { P.drop(0.22 + b); P.foot(R, -0.15, 0.03, -0.32).foot(L, 0, 0, 0.1); P.ankle(R, 0.5); P.spine(0.2); P.head(0.25); P.arms(0.55, -0.7, 0.2); P.elbows(1, 0, -0.3); P.grips(0.5); }
  else { P.rot(0.3 + b); P.spine(0.5); P.head(0.1); P.foot(R, 0, 0, 0.2).foot(L, 0.05, 0, -0.15); P.mid(R, -0.2, -0.55, 0.15); P.elbow(R, 1, -0.3, 0); P.aim(R, -1, 0, 0, 0, 0, -1); P.arm(L, 0.3, -0.75, -0.35); }
  P.look(0);
}, { mode: 'bow' });

// ------------------------------------------------------------ locomotion (legs come from the gait)
def('walk', 0, 24, (P, u, c) => { stand(P, c); }, { mode: 'walk', gait: 'walk', speed: 1.55 });
def('walk2', 0, 24, (P, u, c) => { stand(P, c); }, { mode: 'walk', gait: 'happy', speed: 1.45, post: (P, u) => { P.turn(0.25 * S(u)); } });
def('walk3', 0, 24, (P, u, c) => { stand(P, c); }, { mode: 'walk', gait: 'walk', speed: 1.35, alt: true });
def('run', 0, 20, (P, u, c) => { stand(P, c); }, { mode: 'run', gait: 'run', speed: 4.2 });
def('runcheer', 0, 20, (P, u, c) => { stand(P, c); }, { mode: 'cheer', gait: 'run', speed: 4.2, post: (P, u, c) => {
  const s = free(c), k = S(u); P.arm(s, 0.35, 0.7 + 0.12 * k, 0.25); P.elbow(s, 1, -0.5, 0); P.fist(s); P.head(-0.1); P.jaw(0.5); } });
def('panic', 0, 20, (P, u, c) => { stand(P, c); }, { mode: 'run', gait: 'panic', speed: 4.2, post: (P, u) => {
  P.arm(L, 0.5 + S(u, 2) * 0.15, 0.7 + Cc(u, 2) * 0.15, 0.15).arm(R, 0.5 + Cc(u, 2) * 0.15, 0.7 + S(u, 2, 0.3) * 0.15, 0.15); P.opens(); P.aims(0.3, 1, 0, 0, 0, 1); P.head(-0.15, S(u) * 0.4, 0); P.jaw(0.7); P.look(0); } });
def('panic2', 0, 20, (P, u, c) => { stand(P, c); }, { mode: 'run', gait: 'panic', speed: 4.2, post: (P, u) => {
  for (const s of both) { P.face(s, 0.9, 1.6, -0.6); P.elbow(s, 1, 0.2, 0.4); P.aim(s, -0.8, 0.5, -0.2, -0.5, -1, 0).grip(s, 0.4); }
  P.bend(0.15); P.head(0.1, S(u) * 0.5, 0); P.jaw(0.7); P.look(0); } });
