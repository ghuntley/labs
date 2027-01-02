// Postures shared across the move library.
import { clamp, lerp } from '../../../../../games/shrek-2/core/math.js';
import { C, G, A, armAt, legAt, LEG0, LEGN, LOWER, SIZE } from './body.js';
import { sin, cos, nz, TAU, ease, seg, env, bump, frac } from './pose.js';
import { ANIM as T } from './tuning.js';

export const L = 1, R = -1;

// Breathing and a slow shift of weight.
export function breathe(P, t, c, k = 1) {
  const b = sin(t * T.breathHz * TAU * (1.2 - c.st.weight * 0.15)), w = sin(t * T.swayHz * TAU + c.seed);
  P.v[C.bend] -= b * T.breathRad * k; P.v[C.shL] += b * 0.025 * k; P.v[C.shR] += b * 0.025 * k; P.v[C.nod] += b * 0.012 * k;
  return w;
}
export function sway(P, t, c, k = 1) {
  const w = breathe(P, t, c, k) * k;
  P.shift(w * T.swayFrac, -0.015 * k, 0); P.v[C.hipTilt] -= w * 0.04; P.v[C.lean] -= w * 0.03;
  P.v[C.turn] += nz(t * 0.3, c.seed) * 0.06 * k; P.v[C.nod] += nz(t * 0.25, c.seed + 2) * 0.03 * k;
}

// ---- hands
export const palmUp = (P, s) => P.aim(s, 0.15, 0.05, 1, -0.2, 1, 0);
export const palmDown = (P, s) => P.aim(s, 0, 0, 1, 0, -1, 0);
export const palmFwd = (P, s) => P.aim(s, 0, 1, 0.1, 0, 0, 1);
export const palmIn = (P, s) => P.aim(s, 0, 0.1, 1, -1, 0, 0);
export const lowElbows = P => P.elbows(0.5, -0.8, -0.4);
export const outElbows = P => P.elbows(1, 0, -0.2);

export function crossed(P) {
  const B = P.B, y = -0.42 + B.stout * 0.05;
  P.mid(L, -0.55, y, 0.16).mid(R, 0.55, y + 0.07, 0.24);
  P.elbows(0.7, -0.7, 0.5); P.aims(-1, 0.1, -0.2, 0, 0, -1); P.grips(0.5);
  return P;
}
export function clasped(P, y = -0.62, z = 0.12) {
  P.mids(0.22, y, z); lowElbows(P); P.aims(-1, -0.2, 0.4, 0, 0, -1); return P.grips(0.45);
}
export function behind(P) {
  const B = P.B, y = lerp(B.hip.y, B.sh.y, 0.25);
  for (const s of [L, R]) P.hand(s, s * B.sh.x * 0.3, y, -B.back - B.armR * 1.2);
  P.elbows(0.8, 0, -0.6); return P.grips(0.5);
}
export function guardUp(P, k = 1) {
  P.mid(L, 0.55, -0.12, 0.5).mid(R, 0.6, -0.2, 0.32);
  P.elbows(0.35, -1, 0); P.aims(-0.2, 0.8, 0.6, -1, 0, -0.2); return P.fists();
}
export function vee(P, k = 1, w = 0) { P.arms(0.45 * k + w, 0.8, 0.12); P.elbows(1, -0.3, 0); return P.aims(0.4, 1, 0.1, 0, 0, 1); }
export function onKnees(P) { P.arms(-0.05, -0.75, 0.45); P.elbows(0.6, 0, -0.8); P.aims(0, -0.3, 1, 0, -1, 0); return P.grips(0.3); }
// Both hands together in front of the chest.
export function together(P, y = -0.3, z = 0.35, gap = 0.15) { P.mids(gap, y, z); lowElbows(P); P.aims(0, 0.6, 0.8, -1, 0, 0); return P.grips(0.4); }

// ---- whole body
// Seated with the hips over `seat` metres.
export function seated(P, seat, o = {}) {
  const B = P.B, Lm = B.legs[0], y = seat + B.seatUp + (B.hip.y - B.thigh.y), back = o.back ?? 0.12;
  P.hips(0, y, -back * B.leg);
  const hipY = y - (B.hip.y - B.thigh.y), hz = -back * B.leg, spread = (o.spread ?? 0.1) + B.stout * 0.12;
  const floor = o.floor ?? 0, dropTo = hipY - (floor + B.ankle.y);
  for (const s of [L, R]) {
    const g = legAt(s), reachDown = Lm.l2 * 1.02;
    let fy, fz;
    if (o.dangle || dropTo > reachDown * 1.15) { fy = hipY - Lm.l2 * 0.95; fz = hz + Lm.l1 * 1.02; }
    else { fy = floor + B.ankle.y; const need = Math.sqrt(Math.max(0, (Lm.len * 0.97) ** 2 - dropTo * dropTo)); fz = hz + Math.max(Lm.l1 * 0.95 + (o.fwd || 0) * B.leg, Math.min(need, Lm.len) * (dropTo < Lm.l2 * 0.8 ? 0.92 : 0)); }
    P.foot(s).footAt(s, s * (B.thigh.x + spread * B.leg), fy, fz).knee(s, 0.25 + spread, 0.6, 1);
    P.v[g + G.pitch] = fy > floor + B.ankle.y + 1e-3 ? 0.35 : 0;
  }
  P.v[C.plant] = 0;
  return P;
}
// Hands resting on the thighs of a seated body.
export function lap(P, k = 0.6) {
  const B = P.B, y = B.thigh.y + B.legR * 1.1 + B.armR * 0.5;
  for (const s of [L, R]) P.hand(s, s * (B.thigh.x + 0.06 * B.leg), Math.max(y, B.sh.y - B.arm * 0.95), B.legs[0].l1 * k + B.front * 0.3);
  P.elbows(0.5, -0.2, -1); P.aims(-0.2, -0.2, 1, 0, -1, 0); return P.grips(0.3);
}
export function floorSit(P, seat = 0, o = {}) {
  const B = P.B, y = seat + B.seatUp * 1.1 + (B.hip.y - B.thigh.y);
  P.hips(0, y, -0.1 * B.leg); P.rot(-0.12);
  for (const s of [L, R]) { P.foot(s).footAt(s, s * (B.thigh.x + (0.12 + B.stout * 0.15) * B.leg), seat + B.ankle.y, B.leg * (o.ext ?? 0.62)).knee(s, 0.3, 1, 0.3).ankle(s, -0.5, 0.25); }
  P.v[C.plant] = 0; return P;
}
// Cameras expect a lying face 0.4 body heights from the origin.
const lieShift = B => clamp(B.eye.y - B.hip.y - 0.4 * B.H, -0.1 * B.H, 0.15 * B.H);
// Lying on the back, head toward -Z.
export function supine(P, seat = 0) {
  const B = P.B;
  P.hips(0, seat + B.lieUp, lieShift(B));
  P.rot(-1.52); P.leg(L, 0.05, 0.12, 0.12, 0.2).leg(R, 0.05, 0.12, 0.12, 0.2);
  P.arms(B.hangOut + 0.2, -0.85, -0.05); P.v[C.level] = 0; P.v[C.look] = 0;
  return P;
}
export function prone(P, seat = 0) {
  const B = P.B;
  P.hips(0, seat + Math.max(B.front * 0.8, B.k * 0.08), -lieShift(B));
  P.rot(1.5); P.leg(L, -0.02, 0.12, 0.1, 0.9).leg(R, -0.02, 0.12, 0.1, 0.9);
  P.arms(0.5, 0.3, 0.1); P.elbows(1, 0, 0); P.head(-0.2, 1.1, 0); P.v[C.level] = 0; P.v[C.look] = 0;
  return P;
}
// Down on one knee (the right).
export function kneel(P, both = false) {
  const B = P.B, Lm = B.legs[0], ky = B.legR * 0.8, y = ky + Lm.l1 * 0.97 + (B.hip.y - B.thigh.y);
  P.hips(0, y, 0); P.v[C.plant] = 0;
  for (const s of [L, R]) {
    if (both || s === R) P.foot(s).footAt(s, s * (B.thigh.x + 0.04 * B.leg), B.ankle.y * 1.1, -Lm.l2 * 0.92).knee(s, 0.1, -1, 0.6).ankle(s, 1.2, 0, 0.6);
    else P.foot(s).footAt(s, s * (B.thigh.x + 0.08 * B.leg), B.ankle.y, Lm.l1 * 0.95).knee(s, 0.2, 0.5, 1);
  }
  return P;
}
export function squat(P, d = 0.4) { P.drop(d).shift(0, 0, -0.12 * d * 2); P.feet(0.12, 0, 0); P.knees(0.4, 0, 1); return P.bend(d * 0.9); }
export function sprawl(P) {
  supine(P); P.arm(L, 0.75, 0.1, -0.1).arm(R, 0.7, -0.4, -0.1); P.elbows(0.3, 0, -1);
  P.leg(L, 0.05, 0.25, 0.15, 0.3).leg(R, 0.35, 0.4, 0.7, 0.3); P.head(0.1, 0.5, 0); P.grips(0.3); return P;
}
// Astride a mount whose back is `w` metres to each side.
export function astride(P, w) {
  const B = P.B, Lm = B.legs[0], y = B.seatUp * 0.8 + (B.hip.y - B.thigh.y);
  P.hips(0, y, 0); P.v[C.plant] = 0;
  const half = Math.max(w + B.legR, B.thigh.x + 0.05 * B.leg);
  for (const s of [L, R]) {
    const out = Math.min(half, B.thigh.x + Lm.l1 * 0.95), dx = out - B.thigh.x, rem = Math.sqrt(Math.max(0.01 * Lm.len * Lm.len, (Lm.len * 0.93) ** 2 - dx * dx));
    P.foot(s).footAt(s, s * out, B.seatUp * 0.8 - rem * 0.93, rem * 0.3).knee(s, 1, 0.3, 0.8).ankle(s, 0.1, 0.3);
  }
  return P;
}
// Neutral standing pose to build a full-body key on. Floating bodies keep their legs.
export function stand(P, c) {
  if (!c || !(c.upper || c.aloft)) return P.rest();
  KEEP.set(P.v); P.rest();
  for (let i = 0; i < SIZE; i++) if (LOWER[i]) P.v[i] = KEEP[i];
  return P;
}
const KEEP = new Float32Array(SIZE);
// Lift the whole body off the ground, feet included.
export function hop(P, f) { const d = f * P.B.leg, v = P.v; v[C.hy] += d; for (let k = 0; k < 2; k++) { const g = LEG0 + k * LEGN; if (v[g + G.free] < 0.5) v[g + 1] += d; } return P; }
// Carry the whole body sideways and forward, feet included (metres).
export function shiftAll(P, x, z) { const v = P.v; v[C.hx] += x; v[C.hz] += z; for (let k = 0; k < 2; k++) { const g = LEG0 + k * LEGN; if (v[g + G.free] < 0.5) { v[g] += x; v[g + 2] += z; } } return P; }
// The hand free for a gesture.
export const freeHand = (c, s = R) => (s === R ? (c.prop && !c.propL ? L : R) : (c.propL && !c.prop ? R : L));
// The hand holding something.
export const heldHand = c => (!c.prop && c.propL ? L : R);
export const face = (c, f, w = 0.9) => { c.over = f; c.overW = w; };
// Turn the trunk so that `s` side's shoulder comes forward.
export const lead = (P, s, a) => P.twist(-s * a);
export { ease, seg, env, bump, frac, clamp, lerp, sin, cos, nz, TAU, C, G, A, armAt, legAt };
