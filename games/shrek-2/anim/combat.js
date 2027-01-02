// Fighting moves. Each strike winds up, lands on its contact time and follows through.
import { easeInOut, easeOut } from '../core/math.js';
import { once, keys, hold, strike } from './clip.js';
import * as K from './shapes.js';
import { gripOf, armed } from './hold.js';
import { ANIM as T } from './tuning.js';
import { ARM0, ARMN } from './body.js';

const { L, R, C, sin, cos, ease, seg, env, lerp, TAU, palmFwd, guardUp, squat, stand, hop } = K;
const M = {};
const secs = (u, c) => u * (c.dur || 1);
const grounded = c => !c.upper && !c.aloft;

// A combat key: fresh body, guard up, then `fn`.
const key = fn => (P, c) => {
  stand(P, c);
  if (grounded(c)) P.stance(L, 0.3, 0.14, 0.12);
  guardUp(P); P.spine(0.1); P.look(0.3);
  fn(P, c, P.B);
};
const hit = (w, h, f, o = {}) => strike(key(w), key(h), f && key(f), { face: 'effort', faceW: 0.7, ...o });
// Turn the striking shoulder forward and keep the head on target.
const turnIn = (P, s, a) => { P.v[C.twist] = -s * a; P.v[C.turn] = s * a * 0.4; if (P.v[C.plant] > 0.5) P.v[C.hipTwist] = -s * a * 0.5; };
// Fist at a point in front of the body, whatever the twist: x toward the left, in arm lengths.
function at(P, s, x, y, z) {
  const B = P.B, a = -P.v[C.twist] - P.v[C.yaw], L0 = B.arm, X = x * L0, Z = z * L0 + B.front * 0.6, cs = cos(a), sn = sin(a);
  return P.hand(s, X * cs + Z * sn, B.sh.y + y * L0, -X * sn + Z * cs);
}
const fistF = (P, s) => P.aim(s, 0, 0, 1, 0, -1, 0).fist(s);
const step = (P, c, f, d = 0.14) => { if (grounded(c)) { P.shift(0, 0, f); P.drop(d); } };
const tuckIn = (P, s) => { P.mid(s, 0.6, -0.2, 0.3); P.elbow(s, 0.4, -1, 0); P.fist(s); };

// ------------------------------------------------------------ fists
const jab = s => hit(
  (P, c) => { turnIn(P, s, -0.3); P.arm(s, 0.15, -0.3, 0.05); P.elbow(s, 0.6, -0.6, -1); P.fist(s); step(P, c, -0.06); },
  (P, c) => { turnIn(P, s, 0.55); P.bend(0.12); at(P, s, s * 0.05, -0.08, 1.25); P.elbow(s, 0.6, -0.8, 0); fistF(P, s); tuckIn(P, -s); step(P, c, 0.18); },
  (P, c) => { turnIn(P, s, 0.4); P.bend(0.1); at(P, s, s * 0.1, -0.12, 1.05); P.elbow(s, 0.6, -0.8, 0); fistF(P, s); tuckIn(P, -s); step(P, c, 0.14); });
M.punch = jab(R); M.punch2 = jab(L);
M.hook = hit(
  (P, c) => { turnIn(P, L, -0.6); P.arm(L, 0.7, -0.15, 0.1); P.elbow(L, 1, 0.2, -0.5); P.fist(L); step(P, c, -0.05); },
  (P, c) => { turnIn(P, L, 0.7); at(P, L, -0.1, -0.05, 0.95); P.elbow(L, 1, 0.4, 0); P.aim(L, -1, 0, 0.5, 0, -0.5, -1); P.fist(L); tuckIn(P, R); step(P, c, 0.12); },
  (P, c) => { turnIn(P, L, 0.9); at(P, L, -0.6, -0.1, 0.7); P.elbow(L, 1, 0.4, 0); P.aim(L, -1, 0, 0, 0, -0.5, -1); P.fist(L); tuckIn(P, R); step(P, c, 0.12); });
M.uppercut = hit(
  (P, c) => { turnIn(P, R, -0.5); P.bend(0.35); P.arm(R, 0.2, -0.85, 0.2); P.fist(R); step(P, c, 0, 0.32); P.squash(0.5); },
  (P, c) => { turnIn(P, R, 0.5); P.spine(-0.15, 0.5, 0); at(P, R, -0.1, 0.55, 0.8); P.elbow(R, 0.3, -1, 0.5); P.aim(R, 0, 1, 0.2, 0, 0, -1); P.fist(R); step(P, c, 0.12, 0); if (grounded(c)) hop(P, 0.12); P.squash(-0.6); P.head(-0.2); },
  (P, c) => { turnIn(P, R, 0.5); P.spine(-0.12, 0.5, 0); at(P, R, -0.1, 0.75, 0.6); P.elbow(R, 0.3, -1, 0.5); P.aim(R, 0, 1, 0, 0, 0, -1); P.fist(R); step(P, c, 0.1, 0.05); });
const raise = (P, c) => { P.mids(0.15, 0.85, 0.05); P.elbows(1, 0, 0.3); P.fists(); P.aims(-0.5, 1, 0, -1, 0, 0); P.spine(-0.25); P.head(-0.1); step(P, c, -0.05, 0.05); };
const smash = (P, c, d = 0.22) => { P.mids(0.15, -0.65, 0.7); P.elbows(1, 0, 0); P.fists(); P.aims(-0.5, -0.5, 1, -1, 0, 0); P.spine(0.4); step(P, c, 0.15, d); P.squash(0.6); };
M.hammer = hit(raise, (P, c) => smash(P, c), (P, c) => { smash(P, c, 0.26); P.squash(0); });
M.slap = hit(
  (P, c) => { turnIn(P, R, -0.5); P.arm(R, 0.75, 0.15, 0); P.elbow(R, 0.5, -1, 0); P.aim(R, 0.6, 0.6, 0.3, 0, 0, 1); P.open(R); },
  (P, c) => { turnIn(P, R, 0.5); at(P, R, 0.1, 0, 1.05); P.elbow(R, 1, 0, 0); P.aim(R, -0.8, 0.3, 0.6, 0, 0, -1); P.open(R); step(P, c, 0.1); },
  (P, c) => { turnIn(P, R, 0.8); at(P, R, 0.8, -0.15, 0.6); P.elbow(R, 0.5, -0.5, 0.8); P.aim(R, -1, 0, 0, 0, 0, -1); P.open(R); step(P, c, 0.1); });
M.claw = hit(
  (P, c) => { turnIn(P, L, -0.4); P.arm(L, 0.6, 0.5, 0.2); P.elbow(L, 1, -0.3, 0); P.aim(L, 0.2, 1, 0.3, 0, 0, 1); P.grip(L, 0.55, 0.55, 0.2); },
  (P, c) => { turnIn(P, L, 0.5); P.bend(0.15); at(P, L, -0.1, -0.1, 1.1); P.elbow(L, 1, 0, 0); P.aim(L, -0.6, -0.4, 0.7, -0.5, -0.5, -0.5); P.grip(L, 0.55, 0.55, 0.2); step(P, c, 0.2); },
  (P, c) => { turnIn(P, L, 0.7); P.bend(0.2); at(P, L, -0.6, -0.6, 0.7); P.elbow(L, 1, 0, 0); P.aim(L, -0.8, -0.6, 0.2, 0, -0.5, -1); P.grip(L, 0.55, 0.55, 0.2); step(P, c, 0.18); });
M.shove = hit(
  (P, c) => { P.mids(0.8, -0.3, 0.15); P.elbows(0.6, -0.6, -1); palmFwd(P, L); palmFwd(P, R); P.opens(); step(P, c, -0.1); P.spine(-0.05); },
  (P, c) => { P.mids(0.8, -0.2, 0.85); P.elbows(0.6, -1, 0); palmFwd(P, L); palmFwd(P, R); P.opens(); P.spine(0.3); step(P, c, 0.25); },
  (P, c) => { P.mids(0.85, -0.25, 0.8); P.elbows(0.6, -1, 0); palmFwd(P, L); palmFwd(P, R); P.opens(); P.spine(0.25); step(P, c, 0.22); });
M.grab = hit(
  P => { P.arms(0.6, -0.2, 0.5); P.opens(); },
  (P, c) => { P.mids(0.5, -0.25, 0.8); P.elbows(0.8, -0.6, 0); P.aims(-0.3, 0, 1, -1, 0, 0); P.grips(0.8); P.spine(0.25); step(P, c, 0.2); },
  (P, c) => { P.mids(0.6, -0.1, 0.55); P.elbows(0.8, -0.6, 0); P.aims(-0.3, 0.3, 1, -1, 0, 0); P.grips(0.8); P.spine(0); });
M.toss = hit(
  (P, c) => { P.arms(0.2, 0.85, -0.1); P.elbows(1, 0, 0); P.grips(0.8); P.spine(-0.25); step(P, c, -0.1, 0.2); },
  (P, c) => { P.arms(0.15, 0.3, 0.9); P.opens(); P.spine(0.35); step(P, c, 0.2); },
  (P, c) => { P.arms(0.2, -0.2, 0.85); P.opens(); P.spine(0.4); step(P, c, 0.2); });
M.throw = hit(
  (P, c) => { turnIn(P, R, -0.7); P.arm(R, 0.5, 0.4, -0.4); P.elbow(R, 1, -0.2, 0); P.grip(R, 0.7); P.arm(L, 0.3, 0, 0.8); P.bend(-0.15); step(P, c, -0.1); },
  (P, c) => { turnIn(P, R, 0.5); P.bend(0.25); at(P, R, -0.2, 0.2, 1.1); P.elbow(R, 0.6, -0.8, 0); P.open(R); P.arm(L, 0.3, -0.6, 0); step(P, c, 0.2); },
  (P, c) => { turnIn(P, R, 0.7); P.bend(0.3); at(P, R, 0.4, -0.6, 0.7); P.open(R); P.arm(L, 0.3, -0.6, -0.2); step(P, c, 0.2); }, { soft: true });

// ------------------------------------------------------------ whole body
M.headbutt = hit(
  (P, c) => { P.spine(-0.4); P.head(-0.3); P.arms(0.4, -0.5, 0.4); P.fists(); step(P, c, -0.12); if (grounded(c)) P.rot(-0.12); },
  (P, c) => { P.spine(0.6); P.head(0.45); P.arms(0.4, -0.6, -0.3); P.fists(); step(P, c, 0.3); if (grounded(c)) P.rot(0.15); P.look(0); },
  (P, c) => { P.spine(0.4); P.head(0.2); P.arms(0.4, -0.6, -0.1); P.fists(); step(P, c, 0.22); }, { face: 'angry' });
M.bite = hit((P, c) => { P.spine(-0.2); P.head(-0.2); P.jaw(0.9); step(P, c, -0.1); }, (P, c) => { P.spine(0.5); P.head(-0.1); P.jaw(0.1); step(P, c, 0.25); }, null, { face: 'rage' });
M.belly_bump = hit(
  (P, c) => { P.spine(0.3); P.arms(0.5, -0.4, 0.4); step(P, c, -0.15, 0.2); },
  (P, c) => { P.spine(-0.45); P.pelvis(-0.3); P.head(0.1); P.arms(0.6, -0.3, -0.5); P.fists(); step(P, c, 0.35, 0.1); if (grounded(c)) { P.rot(-0.2); hop(P, 0.1); } },
  (P, c) => { P.spine(-0.3); P.pelvis(-0.2); P.arms(0.6, -0.4, -0.4); P.fists(); step(P, c, 0.3); });
M.charge = hit(
  (P, c) => { P.spine(0.5, 0.5, 0); P.arms(0.3, -0.5, 0.3); P.fists(); step(P, c, -0.1, 0.25); },
  (P, c) => { if (grounded(c)) { P.stance(L, 0.5, 0.1, 0.2); P.rot(0.35); } P.spine(0.4, 0.8, 0); P.mid(R, 0.6, -0.3, 0.2); P.elbow(R, 0.5, -1, 0.5); P.arm(L, 0.3, -0.6, -0.3); P.fists(); P.head(-0.2); },
  (P, c) => { if (grounded(c)) { P.stance(R, 0.45, 0.1, 0.18); P.rot(0.25); } P.spine(0.35, 0.7, 0); P.mid(R, 0.6, -0.3, 0.25); P.elbow(R, 0.5, -1, 0.5); P.arm(L, 0.3, -0.6, -0.3); P.fists(); });
M.stomp = hit(
  (P, c) => { if (grounded(c)) { P.feet(0.1, 0, 0); P.leg(R, 1.5, 0.2, 1.6, 0); P.v[C.plant] = 1; P.shift(0.12, 0, 0); } P.spine(-0.15, 0, 0.1); P.arms(0.6, 0.1, 0.2); P.fists(); },
  (P, c) => { if (grounded(c)) { P.feet(0.2, 0, 0); P.foot(R, 0.2, 0, 0.3); P.drop(0.25); } P.spine(0.4); P.arms(0.5, -0.7, 0.2); P.fists(); P.squash(0.8); },
  (P, c) => { if (grounded(c)) { P.feet(0.2, 0, 0); P.foot(R, 0.2, 0, 0.3); P.drop(0.2); } P.spine(0.3); P.arms(0.5, -0.7, 0.2); P.fists(); }, { face: 'angry' });
M.slam = hit(
  (P, c) => { raise(P, c); if (grounded(c)) { P.legs(1.0, 0.2, 1.6); hop(P, c.lifted ? 0 : 0.8); } },
  (P, c) => { smash(P, c, 0.5); if (grounded(c)) { P.feet(0.3, 0, 0.05); P.knees(0.5, 0, 1); P.rot(0.2); } P.mids(0.5, -0.9, 0.5); P.squash(1); },
  (P, c) => { smash(P, c, 0.45); if (grounded(c)) { P.feet(0.3, 0, 0.05); P.knees(0.5, 0, 1); P.rot(0.15); } P.mids(0.5, -0.85, 0.5); P.squash(0); });
M.pounce = hit(
  (P, c) => { if (grounded(c)) squat(P, 0.45); P.spine(0.5); P.arms(0.4, -0.5, 0.4); P.grip(L, 0.5); },
  (P, c) => { if (grounded(c)) { P.rot(0.9); P.leg(L, -0.3, 0.15, 0.3, 0.8).leg(R, 0.2, 0.15, 0.9, 0.8); hop(P, c.lifted ? 0 : 0.5); } P.arms(0.25, 0.7, 0.6); P.grips(0.5); P.head(-0.6); },
  (P, c) => { if (grounded(c)) squat(P, 0.4); P.spine(0.5); P.arms(0.3, -0.5, 0.6); P.grips(0.6); });
M.rear = hold(key((P, c) => { P.spine(-0.3); P.head(-0.3); P.arms(0.5, 0.6, 0.3); P.fists(); if (grounded(c)) { P.leg(L, 1.2, 0.1, 1.5); P.v[C.plant] = 1; } }), { face: 'rage' });
M.buck = hit((P, c) => { P.spine(0.5); step(P, c, 0.1, 0.25); }, (P, c) => { if (grounded(c)) { P.rot(0.6); P.leg(R, -1.0, 0.1, 0.05, 0.6); P.v[C.plant] = 1; } P.spine(0.3); P.arms(0.3, -0.7, 0.4); }, null);

// ------------------------------------------------------------ kicks
const chamber = (s, h = 1.4) => (P, c) => { if (grounded(c)) { P.foot(-s, 0.05, 0, 0); P.leg(s, h, 0.1, 2.0, 0.5); P.v[C.plant] = 1; P.shift(-s * 0.08, -0.05, 0); } P.spine(-0.05); };
const extend = (s, h, roll = 0) => (P, c) => {
  if (grounded(c)) { P.foot(-s, 0.05, 0, 0); P.ankle(-s, 0, 0.6); P.leg(s, h, 0.05, 0.08, 0.2); P.v[C.plant] = 1; P.rot(-0.15 * h, -s * 0.3 * roll, -s * 0.25 * roll); P.shift(-s * 0.08, -0.04, 0.1); }
  P.spine(-0.1, 0, -s * 0.15 * roll); P.arm(s, 0.5, -0.6, -0.3); P.fist(s); tuckIn(P, -s);
};
M.kick = hit(chamber(R, 1.3), extend(R, 1.45), chamber(R, 1.2));
M.kick_door = hit(chamber(R, 1.5), extend(R, 1.5), extend(R, 1.3));
M.kick_high = hit(chamber(R, 1.7), extend(R, 2.1, 1), chamber(R, 1.5));
// Spin through a full turn while kicking.
// A turn that gathers and sheds speed without a violent middle.
const whirlE = t => { t = seg(t, 0, 1); return t - sin(t * TAU) / TAU * 0.6; };
// Spread over the whole move, passing through the authored angle on contact.
function calmSpin(u, h, a, b) {
  const m = easeInOut(seg(h, a, b));
  return u < h ? m * whirlE(seg(u, 0.03, h)) : m + (1 - m) * whirlE(seg(u, h, 0.97));
}
const spinBy = (a, b, h) => (P, u) => { P.spin((T.on.brawl ? calmSpin(u, h, a, b) : easeInOut(seg(u, a, b))) * TAU); };
const sideKick = key((P, c) => { if (grounded(c)) { P.foot(L, 0, 0, 0); P.leg(R, 0.3, 1.35, 0.1, 0.6); P.v[C.plant] = 1; P.rot(0, 0, 0.35); P.shift(0, 0.15, 0); P.step(L, 0, 0.15, 0); } P.arms(0.6, -0.2, 0.2); P.fists(); P.spine(0, 0, 0.15); });
M.kick_spin = keys([[0, null], [0.15, key(chamber(R, 1.2)), 'o'], ['h', sideKick, 'o'], ['f', sideKick], [1, null]], { strike: true, face: 'effort', over: spinBy(0.1, 0.85, 0.42 / 0.85) });
const lowSweep = key((P, c) => {
  if (c.B.H > 8) { smashSweep(P, c, 0); return; }
  if (grounded(c)) { squat(P, 0.6); P.foot(L, 0.1, 0, 0); P.leg(R, 0.9, 0.9, 0.05, 0.3); P.v[C.plant] = 0; }
  P.spine(0.4); P.arm(L, 0.3, -0.9, 0.3); P.arm(R, 0.7, -0.2, 0);
});
// A giant swats across the ground.
function smashSweep(P, c, k) { step(P, c, 0.1, 0.3); P.spine(0.7, k * 0.7, 0); at(P, R, k * 0.9, -0.8, 0.8); P.elbow(R, 1, 0.3, 0); P.aim(R, -0.3, -0.5, 1, -1, 0, 0); P.open(R); P.arm(L, 0.6, -0.3, -0.2); }
M.sweep = keys([[0, null], ['w', key((P, c) => { if (c.B.H > 8) return smashSweep(P, c, -1); if (grounded(c)) squat(P, 0.5); P.spine(0.4, -0.5, 0); }), 'o'], ['h', lowSweep, 'whip'],
  ['f', key((P, c) => (c.B.H > 8 ? smashSweep(P, c, 1) : lowSweep(P, c))), 'o'], [1, null]], { strike: true, face: 'effort', over: (P, u, c) => { if (c.B.H <= 8) P.spin((T.on.brawl ? calmSpin(u, 0.33 / 0.75, 0.2, 0.8) : easeInOut(seg(u, 0.2, 0.8))) * TAU); } });
const flyKick = key((P, c) => {
  if (grounded(c)) { P.rot(-0.35, -0.5, 0.2); P.leg(R, 1.9, 0.1, 0.05, 0.1).leg(L, 1.3, 0.2, 2.1, 0.6); hop(P, c.lifted ? 0 : 0.8); }
  P.spine(0.1); P.head(0.1, 0.5, 0); P.arm(L, 0.2, 0, 0.7).arm(R, 0.6, 0.3, -0.4); P.opens();
});
M.flying_kick = keys([[0, null], [0.15, key((P, c) => { if (grounded(c)) squat(P, 0.35); }), 'o'], [0.35, flyKick, 'o'], [0.72, flyKick], [1, null]], { strike: true, face: 'focus' });
M.flurry = once((P, u, c) => {
  stand(P, c); const n = (u * 1.1 - 0.15) / 0.2, i = Math.round(n), k = 1 - Math.min(1, Math.abs(n - i) * 2.2), s = i % 2 ? L : R;
  guardUp(P);
  if (grounded(c)) {
    if (c.lifted) { P.rot(-0.3); P.leg(s, lerp(1.2, 1.9, k), 0.15, lerp(1.9, 0.1, k), 0.2).leg(-s, 1.2, 0.15, 1.9, 0.6); }
    else { P.stance(L, 0.3, 0.14, 0.12); P.shift(0, 0, 0.1); }
  }
  turnIn(P, s, 0.4 * k); at(P, s, s * 0.1, -0.1 + (i % 3) * 0.08 - 0.08, lerp(0.5, 1.25, k)); fistF(P, s); P.elbow(s, 0.6, -0.8, 0); P.bend(0.1);
}, { strike: true, in: 0.06, out: 0.12, face: 'effort' });

// Whirl with arms out.
function whirl(P, u, c, turns, blade) {
  stand(P, c);
  if (grounded(c)) { P.leg(L, 0.1, 0.1, 0.3, 0.5).leg(R, 0.5, 0.4, 1.2, 0.6); P.shift(0, 0.05, 0); }
  P.arms(0.95, 0, 0.15); P.fists(); P.spine(0.05, 0.2, 0.08); P.look(0);
  if (blade) { P.edge(R, -1, 0, 0.3, -0.3, 0, 1); P.arm(L, 0.6, 0.3, 0); }
  if (T.on.brawl) {
    // No faster than the eye can follow, and the whole turn fits inside the move.
    const n = Math.max(1, Math.min(turns, Math.floor((c.dur || 1) * 0.9 * T.spinMaxRadps * 0.6 / TAU)));
    P.v[C.yaw] = whirlE(seg(u, 0.05, 0.95)) * TAU * n; P.v[C.turn] = 0.5 * Math.sin(u * Math.PI);
    return;
  }
  P.v[C.yaw] = seg(u, 0.08, 0.9) * TAU * turns;
}
M.spin_attack = once((P, u, c) => whirl(P, u, c, 3, false), { strike: true, in: 0.08, out: 0.15, face: 'effort' });
M.spin_slash = once((P, u, c) => whirl(P, u, c, c.dur > 0.8 ? 2 : 1, true), { strike: true, in: 0.06, out: 0.12, face: 'effort' });

// ------------------------------------------------------------ blades
// Sword hand at a point in front, blade pointing along (x, y, z) in body space.
function sword(P, x, y, z, bx, by, bz) {
  at(P, R, x, y, z);
  // Knuckles lead roughly along the blade, dropped a little.
  P.edge(R, bx, by, bz, bx * 0.6 + 0.15, by * 0.6 - 0.7, bz * 0.6 + 0.3); P.fist(R); P.elbow(R, 0.7, -0.8, -0.2);
}
const off = P => { P.arm(L, 0.5, -0.1, -0.2); P.elbow(L, 1, -0.3, 0); P.grip(L, 0.4); P.loose(L); };
const cut = (tw, bend, f, pos, dir, d = 0.15) => (P, c) => { if (grounded(c)) P.stance(R, 0.35, 0.1, d); P.v[C.twist] = tw; P.v[C.bend] = bend; step(P, c, f, d); sword(P, ...pos, ...dir); off(P); };
const pole = c => gripOf(c.prop || '') === 'pole';
const poleK = (f, k) => (P, c) => { if (grounded(c)) P.stance(L, 0.4, 0.12, 0.16); step(P, c, f, 0.16); P.spine(0.15 + k * 0.1, -0.3 + k * 0.3, 0); P.mid(R, 0.8, -0.55, -0.1 + k * 0.5).mid(L, -0.3, -0.45, 0.4 + k * 0.4); P.wield(R, 0.3 - k * 0.3 - 0.1, 0.08, 1, -0.5, -0.5, 0); P.fists(); P.elbows(0.6, -1, 0); };
const orPole = (fn, f, k) => (P, c) => (pole(c) ? poleK(f, k)(P, c) : fn(P, c));

const s1 = [cut(-0.6, 0, -0.05, [-0.9, 0.4, 0.3], [-0.5, 0.8, -0.3]), cut(0.4, 0.2, 0.2, [0.1, -0.1, 1.1], [0.6, -0.2, 1]), cut(0.7, 0.25, 0.2, [0.7, -0.5, 0.6], [1, -0.6, 0.1])];
const s2 = [cut(0.6, 0.1, 0, [0.6, 0.2, 0.5], [0.8, 0.6, -0.3]), cut(-0.3, 0.2, 0.2, [-0.2, -0.1, 1.1], [-0.5, -0.1, 1]), cut(-0.6, 0.2, 0.2, [-1.0, -0.3, 0.5], [-1, -0.3, 0])];
const s3 = [cut(-0.2, -0.2, -0.05, [-0.3, 0.8, 0.2], [0, 0.6, -0.8]), cut(0.2, 0.35, 0.25, [-0.1, -0.1, 1.1], [0, -0.1, 1], 0.2), cut(0.2, 0.45, 0.25, [-0.1, -0.7, 0.8], [0, -0.9, 0.5], 0.22)];
const sw = (k, o) => hit(orPole(k[0], -0.1, 0), orPole(k[1], 0.25, 1), orPole(k[2], 0.22, 0.9), o);
M.slash = sw(s1); M.slash2 = sw(s2); M.slash3 = sw(s3);
M.swing_weapon = sw([cut(-0.8, 0, -0.08, [-1.0, 0.1, 0], [-0.6, 0.3, -0.8]), cut(0.4, 0.2, 0.2, [0, -0.15, 1.1], [0.5, 0, 1]), cut(0.9, 0.25, 0.2, [0.8, -0.25, 0.5], [1, -0.1, -0.2])]);
const twoHand = fn => (P, c) => { fn(P, c); const o = K.armAt(R); P.hand(L, P.v[o] + P.B.palm * 0.5, P.v[o + 1] - P.B.palm, P.v[o + 2]); P.elbow(L, 0.8, -0.6, 0); P.fist(L); P.loose(L); };
M.overhead = hit(twoHand(s3[0]), twoHand(cut(0.1, 0.4, 0.25, [0, -0.3, 1.0], [0, -0.4, 1], 0.25)), twoHand(cut(0.1, 0.45, 0.25, [0, -0.6, 0.9], [0, -0.8, 0.6], 0.25)));
const stab = (f, d) => [cut(-0.5, 0.05, -0.12, [-0.5, -0.3, 0.1], [0.1, 0.1, 1]), cut(0.5, 0.2 + f * 0.4, f, [-0.05, -0.15, 1.3], [0.05, 0, 1], d), cut(0.45, 0.2 + f * 0.3, f * 0.9, [-0.05, -0.18, 1.2], [0.05, 0, 1], d)];
M.thrust = sw(stab(0.25, 0.16)); M.lunge = sw(stab(0.4, 0.25));
const parryK = cut(0.1, 0, -0.05, [-0.4, 0, 0.7], [1, 0.5, 0.3]);
M.parry = keys([[0, null], [0.2, key(parryK), 'snap'], [0.6, key(cut(-0.2, 0, -0.05, [-0.6, 0.1, 0.6], [0.3, 1, 0.3])), 'o'], [1, null]], { strike: true });
M.counter = keys([[0, null], [0.15, key(parryK), 'snap'], ['h', key(orPole(s3[1], 0.25, 1)), 'whip'], ['f', key(orPole(s3[2], 0.2, 1)), 'o'], [1, null]], { strike: true, face: 'smirk' });
M.finisher = keys([[0, null], [0.15, key(s1[0]), 'o'], ['h', key(s1[1]), 'whip'], [0.52, key((P, c) => { s3[0](P, c); if (grounded(c)) hop(P, 0.6); }), 'o'], ['h2', key(s3[2]), 'whip'], [0.85, key(s3[2])], [1, null]], { strike: true, face: 'effort' });
M.carve = keys([[0, null], [0.12, key(s1[0]), 'o'], ['h', key(s1[1]), 'whip'], [0.38, key(s2[0])], ['h2', key(s2[1]), 'whip'], [0.63, key(s3[0])], ['h3', key(s3[1]), 'whip'], [1, null]], { strike: true, face: 'focus' });
M.flourish = once((P, u, c) => {
  stand(P, c); if (grounded(c)) P.stance(R, 0.3, 0.12, 0.1);
  const a = u * TAU * 3, end = ease(seg(u, 0.7, 0.85));
  P.spine(0, -0.2, 0);
  sword(P, lerp(-0.5 + cos(a) * 0.2, -0.6, end), lerp(cos(a * 0.5) * 0.3, 0.5, end), lerp(0.8, 0.6, end), lerp(cos(a), -0.3, end), lerp(sin(a), 1, end), lerp(0.5, 0.3, end));
  P.akimbo(L);
}, { face: 'smirk', in: 0.1, out: 0.2 });

// ------------------------------------------------------------ defence
M.block = keys([[0, null], [0.2, key((P, c) => {
  if (armed(c.prop)) parryK(P, c); else { P.mids(0.3, 0.05, 0.4); P.elbows(0.2, -1, 0.3); P.aims(-0.3, 1, 0.1, -0.5, 0, -1); P.fists(); }
  P.bend(0.15); step(P, c, -0.1, 0.16);
}), 'snap'], [0.6, key((P, c) => { if (armed(c.prop)) parryK(P, c); else { P.mids(0.3, 0.02, 0.42); P.elbows(0.2, -1, 0.3); P.aims(-0.3, 1, 0.1, -0.5, 0, -1); P.fists(); } P.bend(0.1); step(P, c, -0.08); })], [1, null]], { strike: true });
const dodge = s => keys([[0, null], [0.3, key((P, c) => {
  if (grounded(c)) { P.feet(0.25, 0, 0); P.drop(0.2); P.rot(0, 0, s * 0.2); K.shiftAll(P, s * (c.speed > P.B.leg ? 0.1 : 0.4) * P.B.leg, 0); }
  P.spine(0.15, 0, s * 0.4); P.head(0, 0, s * 0.1);
}), 'snap'], [0.6, key((P, c) => { if (grounded(c)) { P.feet(0.22, 0, 0); P.drop(0.18); P.rot(0, 0, s * 0.12); } P.spine(0.15, 0, s * 0.3); })], [1, null]], { strike: true });
M.dodge_l = dodge(L); M.dodge_r = dodge(R);
M.dodge_back = keys([[0, null], [0.3, key((P, c) => { if (grounded(c)) { P.rot(-0.3); P.shift(0, 0, -0.3); hop(P, 0.1); } P.spine(-0.3); }), 'snap'], [0.65, key((P, c) => { step(P, c, -0.25, 0.2); P.spine(0.1); })], [1, null]], { strike: true });
const duckK = key((P, c) => { if (grounded(c)) squat(P, 0.5); P.spine(0.6); P.head(0.2); P.mids(0.6, 0.3, 0.3); P.elbows(1, 0, 0.5); P.shrug(0.2); });
M.duck = keys([[0, null], [0.22, duckK, 'snap'], [0.65, duckK], [1, null]], { strike: true });

// Telegraphs, shaped by the attack that follows.
function windK(heavy) {
  return key((P, c) => {
    const A = c.a.f?.atk, mv = c.a.f?.style?.move || A?.move || '', k = gripOf(c.prop || '');
    if (mv === 'cast' || k === 'wand') { P.spine(-0.2, -0.3, 0); P.arm(R, 0.3, 0.8, 0.1); P.elbow(R, 1, -0.3, 0); P.wield(R, 0, 1, -0.3, 0, 0.3, 1); P.grip(R, 0.8); P.arm(L, heavy ? 0.4 : 0.2, heavy ? 0.7 : 0, 0.6); P.open(L); }
    else if (mv === 'throw') { turnIn(P, R, -0.7); P.arm(R, 0.5, 0.45, -0.45); P.elbow(R, 1, -0.2, 0); P.grip(R, 0.7); P.arm(L, 0.3, 0, 0.8); P.bend(-0.15); step(P, c, -0.1); }
    else if (/leap|pounce/.test(mv) || (heavy && !A && c.st.name === 'cat')) { if (grounded(c)) squat(P, 0.45); P.spine(0.5); P.arms(0.5, -0.5, -0.2); P.grips(0.5); P.head(-0.3); }
    else if (mv === 'charge') { P.spine(0.55, 0.5, 0); P.arms(0.3, -0.5, 0.2); P.fists(); step(P, c, -0.15, 0.3); }
    else if (k === 'pole') poleK(-0.2, -0.5)(P, c);
    else if (mv === 'thrust' || mv === 'lunge') { stab(0.3, 0.2)[0](P, c); step(P, c, -0.1, 0.22); }
    else if (mv === 'spin_slash' || mv === 'spin_attack') { cut(-1.0, 0.3, 0, [0.7, -0.3, 0.5], [1, 0, -0.3], 0.3)(P, c); }
    else if (heavy || mv === 'overhead' || mv === 'hammer') { if (armed(c.prop)) twoHand(s3[0])(P, c); else raise(P, c); P.bend(-0.1); }
    else if (armed(c.prop)) s1[0](P, c);
    else { turnIn(P, R, -0.7); P.arm(R, 0.45, -0.1, -0.35); P.elbow(R, 0.8, 0, -1); P.fist(R); at(P, L, 0.2, -0.2, 0.9); step(P, c, -0.12, 0.16); }
  });
}
const tremble = (P, u, c) => { const w = seg(u, 0.4, 1) * 0.015; P.twist(sin(c.t * 45) * w); P.v[C.hy] += sin(c.t * 38) * w * P.B.leg * 0.5; };
for (const [n, h] of [['windup', false], ['windup_heavy', true]]) { const k = windK(h); M[n] = keys([[0, null], [0.55, k, 'o'], [1, k]], { over: tremble, face: 'angry', faceW: 0.8 }); }

M.taunt = hold(key((P, c) => {
  P.spine(-0.1); P.head(-0.1, 0, 0.1);
  if (c.st.weight > 1.3) { P.arms(0.7, -0.1, 0.4); P.aims(0.5, 0.3, 0.8, 0, 1, 0); P.grips(0.3); P.elbows(0.5, -1, 0); }
  else { P.arm(L, 0.1, -0.3, 0.8); P.aim(L, 0, 0.1, 1, 0, 1, 0); P.grip(L, 0.3); P.loose(R); if (armed(c.prop)) sword(P, -0.7, -0.5, 0.4, -0.5, -0.5, 0.7); else P.akimbo(R); }
}), { face: 'smirk', rise: 0.2, over: (P, u, c) => { const w = env(u, 0.15, 0.85), k = (0.5 + 0.5 * sin(secs(u, c) * 12)) * w; P.nudge(L, 0, k * 0.15, -k * 0.15); P.grip(L, 0.3 + k * 0.6); } });

// ------------------------------------------------------------ taking hits
const react = (fn, fn2, o = {}) => keys([[0, null], [0.15, fn, 'snap'], [0.45, fn2 || fn, 'o'], [1, null]], { face: 'pain', soft: true, strike: true, ...o });
const hurt = fn => (P, c) => {
  if (grounded(c)) { stand(P, c); P.stance(L, 0.25, 0.14, 0.12); } fn(P, c, c.flip ? 1 : -1);
  // The springs in brawl.js carry most of the blow, along its true direction.
  if (T.on.brawl) {
    for (const n of REEL) P.v[C[n]] *= T.reelKeyed;
    // Keep the arms nearer the guard they were holding.
    if (!c.upper) for (let i = 0; i < 2; i++) { const o = ARM0 + i * ARMN; P.v[o + 1] = lerp(P.v[o + 1], P.B.sh.y - P.B.arm * 0.35, 0.4); P.v[o] *= 0.85; }
  }
};
const REEL = ['bend', 'twist', 'lean', 'nod', 'turn', 'tilt', 'pitch', 'hz'];
M.hit = react(hurt((P, c, s) => { P.spine(-0.25, s * 0.4, s * 0.1); P.head(-0.25, s * 0.3, 0); P.arms(0.5, -0.3, 0.3); P.opens(); step(P, c, -0.15); P.squash(0.4); }),
  hurt((P, c, s) => { P.spine(-0.12, s * 0.2, 0); P.head(-0.1, s * 0.15, 0); P.arms(0.4, -0.45, 0.3); step(P, c, -0.12); }));
M.hit_head = react(hurt((P, c, s) => { P.spine(-0.2, s * 0.3, 0); P.head(-0.45, s * 0.7, s * 0.2); P.arms(0.55, -0.2, 0.2); P.opens(); step(P, c, -0.15); P.look(0); }),
  hurt((P, c, s) => { P.spine(-0.05, s * 0.1, 0); P.head(0.05, s * 0.3, 0); P.arms(0.4, -0.5, 0.2); step(P, c, -0.12); }));
const gut = k => hurt((P, c) => { P.spine(0.6 * k); P.head(0.2 * k); P.mids(0.4, -0.6, 0.12); P.elbows(1, -0.3, 0); P.aims(-1, 0, 0, 0, 0, -1); P.grips(0.5); step(P, c, -0.2 * k, 0.18); P.shrug(0.15); });
M.hit_gut = react(gut(1), gut(0.8));
M.hit_heavy = react(hurt((P, c, s) => { if (grounded(c)) { P.rot(-0.25); P.stance(L, 0.4, 0.15, 0.15); P.shift(0, 0, -0.3); } P.spine(-0.45, s * 0.4, 0); P.head(-0.4, s * 0.4, 0); P.arms(0.7, 0.3, 0.4); P.opens(); }),
  hurt((P, c, s) => { if (grounded(c)) { P.stance(R, 0.35, 0.15, 0.2); P.shift(0, 0, -0.25); } P.spine(0.25, -s * 0.2, s * 0.15); P.head(0.2); P.arms(0.6, -0.4, 0.3); }));
M.stagger = once((P, u, c) => {
  const t = secs(u, c), w = sin(t * 9), d = 1 - u * 0.7;
  if (grounded(c)) { stand(P, c); P.shift(w * 0.1 * d, -0.1, -0.25 * easeOut(u * 2)); P.step(L, 0.1, Math.max(0, w) * 0.15, -0.2 * d).step(R, 0.1, Math.max(0, -w) * 0.15, -0.3 * d); P.rot(-0.15 * d, 0, w * 0.1); }
  P.spine(-0.2 * d + 0.1, 0, w * 0.2); P.head(-0.1, 0, -w * 0.2); P.arm(L, 0.8, w * 0.4, 0.2).arm(R, 0.8, -w * 0.4, 0.2); P.opens();
}, { in: 0.08, out: 0.25, face: 'dizzy' });
M.zapped = once((P, u, c) => {
  const t = c.t, j = sin(t * 60), j2 = sin(t * 47 + 1);
  stand(P, c); if (grounded(c)) { P.legs(0.1 + j * 0.1, 0.3, 0.2, 0.8); P.shift(j * 0.03, 0.15, 0); }
  P.spine(-0.3 + j2 * 0.1, j * 0.15, j2 * 0.1); P.head(-0.4, j * 0.2, 0); P.arms(0.85, 0.3 + j * 0.15, j2 * 0.15); P.opens(); P.jaw(0.8); P.look(0);
}, { in: 0.05, out: 0.2, face: 'shock', faceW: 1 });

export default M;
