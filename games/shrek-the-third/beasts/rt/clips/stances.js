// Shared stances used across the clip library.
import { C, SIDE, arm, pole, wrist, grip, foot, arms, poles, grips, wrists, feet, hips, hipR, spine, chest, head, body, shrug, reach, reach2, fist, open, relax, point, hold, fists, opens, sin, cos, sin as S, clamp, lerp, sm, PI, TAU, wob, other } from '../clipkit.js';
import { crossArms } from '../talk.js';
import { guardArms, carryArms, carryOver, sneakArms } from '../gait.js';
export { crossArms, guardArms, carryArms, carryOver, sneakArms };

// Relaxed stand with the character's own posture.
export function stand(P, t, c) {
  const R = c.R, st = R.style || {}, w = wob(t * 0.35, c.seed);
  const sh = sin(t * 0.45 + c.seed) ; // slow weight shift
  P[C.hx] = 0.025 * sh * (st.sway ?? 1); P[C.hy] = -0.015 - (st.crouch || 0); P[C.hrz] = -0.03 * sh; P[C.sz] = 0.035 * sh;
  P[C.sx] = (st.lean || 0) + 0.01; P[C.cx] = (st.chest || 0) + (st.slouch ? 0.14 : 0); P[C.nx] = (st.head || 0) - (st.lean || 0) * 0.6 - (st.slouch ? 0.12 : 0) + w * 0.02; P[C.ny] = wob(t * 0.3, c.seed + 3) * 0.08; P[C.nz] = w * 0.03 + (st.tilt || 0);
  const out = 0.16 + (st.armOut || 0);
  arms(P, out, -0.93, 0.06 + (st.armFwd || 0)); P[C.azL] += w * 0.02; P[C.azR] -= w * 0.02;
  grips(P, st.curl ?? 0.35); shrug(P, st.shrug || 0, st.slouch ? 0.12 : 0);
  feet(P, 0.03 + (st.width || 0) + R.wide * 0.05, 0, 0, 0, 0.14 + (st.toeOut || 0));
  P[C.fzL] = 0.03; P[C.fzR] = -0.03;
  if (st.stance && STANCE[st.stance]) STANCE[st.stance](P, t, c);
}
export function handsHips(P, R, k = 1) { for (const s of 'LR') { reach(P, R, s, 'hip', 0.03, 0.02, 0.02); pole(P, s, 1, 0.1, -0.35); grip(P, s, 0.55, 0, 0.3); wrist(P, s, 0.5, 0.3); } }
export function handsBack(P, R) { for (const s of 'LR') { reach(P, R, s, 'back', 0.12, 0, 0.05); pole(P, s, 1, 0, -0.3); grip(P, s, 0.5); } P[C.cx] -= 0.05; }
export function handsFront(P, R) { for (const s of 'LR') { reach(P, R, s, 'mid', 0.08, -0.85, 0.18); pole(P, s, 1, -0.3, -0.3); grip(P, s, 0.4); } }
export const STANCE = {
  heavy(P, t, c) { arms(P, 0.3, -0.88, 0.12); poles(P, 0.6, 0, -1); grips(P, 0.5); P[C.sx] += 0.06; P[C.nx] -= 0.05; feet(P, 0.1, 0, 0, 0, 0.2); P[C.fzL] = 0.04; },
  swagger(P, t, c) { const R = c.R; P[C.hx] = 0.05; P[C.hrz] = -0.07; P[C.sz] = 0.08; P[C.hry] = 0.2; P[C.sy] = -0.12; P[C.cx] = -0.1; P[C.nx] = -0.06; P[C.ny] -= 0.08;
    reach(P, R, 'L', 'hip', 0.0, -0.02, 0.12); pole(P, 'L', 1, 0, -0.5); grip(P, 'L', 0.6); arm(P, 'R', 0.3, -0.86, 0.05); foot(P, 'L', 0.1, 0, 0.12, 0, 0.4); foot(P, 'R', 0.08, 0, -0.08, 0, 0.3); },
  slouch(P, t, c) { P[C.hz] = 0.04; P[C.hrx] = -0.08; P[C.sx] = 0.16; P[C.cx] = 0.16; P[C.nx] = -0.12; P[C.fwdL] = P[C.fwdR] = 0.18; P[C.shrugL] = P[C.shrugR] = 0.04; arms(P, 0.1, -0.9, 0.2); P[C.hx] *= 1.6; P[C.hrz] = 0.05; P[C.hy] = -0.03;
    // thumbs in pockets
    for (const s of 'LR') { reach(P, c.R, s, 'hip', -0.02, -0.12, 0.16, 0.7); pole(P, s, 0.6, 0, -1); grip(P, s, 0.6); } foot(P, 'R', 0.08, 0, 0.1, 0, 0.3); },
  preen(P, t, c) { P[C.cx] = -0.14; P[C.sx] = -0.05; P[C.nx] = -0.1; P[C.ny] += 0.25; P[C.fwdL] = P[C.fwdR] = -0.12; P[C.hry] = -0.25; P[C.sy] = 0.1;
    reach(P, c.R, 'R', 'hip', 0.03, 0.03, 0); pole(P, 'R', 1, 0.1, -0.4); grip(P, 'R', 0.7); wrist(P, 'R', 0.4, 0.3); arm(P, 'L', 0.24, -0.9, 0.1); grip(P, 'L', 0.5); foot(P, 'L', 0.06, 0, 0.2, 0.1, 0.35); foot(P, 'R', 0.05, 0, -0.1, 0, 0.5); },
  lady(P, t, c) { handsFront(P, c.R); feet(P, -0.02, 0, 0, 0, 0.2); P[C.cx] -= 0.04; },
  prim(P, t, c) { for (const s of 'LR') { reach(P, c.R, s, 'mid', 0.07, -0.62, 0.25); pole(P, s, 0.7, -1, -0.3); grip(P, s, 0.4); } P[C.cx] = -0.08; P[C.nx] -= 0.05; },
  old(P, t, c) { P[C.sx] += 0.22; P[C.cx] += 0.12; P[C.nx] -= 0.25; P[C.hy] -= 0.05; arms(P, 0.15, -0.85, 0.3); P[C.nz] += sin(t * 7) * 0.008; },
  brute(P, t, c) { arms(P, 0.42, -0.82, 0.2); poles(P, 1, 0, -0.6); fists(P); P[C.sx] += 0.12; P[C.nx] -= 0.12; shrug(P, 0.1); feet(P, 0.14, 0, 0, 0, 0.25); P[C.hy] -= 0.04; },
  hips(P, t, c) { handsHips(P, c.R); feet(P, 0.1, 0, 0, 0, 0.2); },
  crossed(P, t, c) { crossArms(P, c.R); feet(P, 0.1, 0, 0, 0, 0.2); P[C.cx] -= 0.05; },
  guard(P, t, c) { feet(P, 0.08, 0, 0, 0, 0.15); P[C.cx] = -0.08; P[C.ny] *= 0.3; arms(P, 0.14, -0.95, 0.02); fists(P); },
  attendant(P, t, c) { handsBack(P, c.R); feet(P, 0, 0, 0, 0, 0.3); },
  sneaky(P, t, c) { P[C.sx] += 0.15; P[C.hy] -= 0.06; for (const s of 'LR') { reach(P, c.R, s, 'mid', 0.1, -0.4 + sin(t * 6 + (s === 'L' ? 0 : 3)) * 0.02, 0.35); grip(P, s, 0.6); pole(P, s, 0.8, -1, 0); } shrug(P, 0.1, 0.1); },
  toddler(P, t, c) { arms(P, 0.55, -0.55 + sin(t * 3) * 0.05, 0.35); grips(P, 0.3); feet(P, 0.12, 0, 0, 0, 0.3); P[C.sz] = sin(t * 2.2) * 0.06; P[C.nz] = sin(t * 1.7) * 0.12; },
  cookie(P, t, c) { arms(P, 0.8, -0.45 + sin(t * 2.5) * 0.05, 0.15); poles(P, 0, 0, -1); feet(P, 0.05, 0, 0, 0, 0.1); P[C.nz] = sin(t * 1.7) * 0.06; },
  puppet(P, t, c) { arms(P, 0.25, -0.9, 0.05); P[C.nz] = 0.08 * sin(t * 1.3); P[C.ny] = Math.round(sin(t * 0.7) * 3) / 3 * 0.2; grips(P, 0.2); },
  floaty(P, t, c) { arms(P, 0.4, -0.75 + sin(t * 1.5) * 0.06, 0.25); wrists(P, -0.3, -0.8); grips(P, 0.2); },
  zombie(P, t, c) { arms(P, 0.05, -0.1 + sin(t * 2) * 0.04, 0.95); wrists(P, 0.6); P[C.nz] = 0.25; P[C.sx] = 0.1; },
  witch(P, t, c) { P[C.sx] += 0.25; P[C.nx] -= 0.25; P[C.hy] -= 0.06; for (const s of 'LR') { arm(P, s, 0.15, -0.45 + sin(t * 5 + (s === 'L' ? 1 : 0)) * 0.03, 0.55); grip(P, s, 0.55); wrist(P, s, 0.6, 0.5); pole(P, s, 1, -0.5, -0.5); } },
};

// ---- sitting and lying. Heights arrive in metres through c.seat.
export const seatH = (c, d) => { const R = c.R, k = R.scaleW || 1; return (c.seat ?? d ?? Math.min(0.45, R.H * k * 0.26)) / k; };
// hip offset that rests the pelvis on a surface at height y (model metres)
export const sitY = (R, y) => (y + (R.I.seatOff ?? R.L * 0.11) - R.hipRest.y) / R.L;

export function seated(P, t, c, o = {}) {
  const R = c.R, y = seatH(c, o.y), hy = sitY(R, y);
  hips(P, 0, hy, -0.05); hipR(P, -0.08 + (o.lean || 0) * 0.3, 0, 0); spine(P, 0.1 + (o.lean || 0)); chest(P, 0.03); head(P, -0.02 - (o.lean || 0) * 0.5);
  // feet on the floor if they reach, else dangling
  const hipH = (R.hipRest.y / R.L) + hy, drop = hipH - R.ank, fz = 0.5;
  const fy = Math.max(0, drop - 0.62), sw = fy > 0.05 ? sin(t * 2.2 + c.seed) * 0.06 : 0;
  const wdt = 0.08 + R.wide * 0.12 - (R.style.stance === 'lady' || R.style.stance === 'prim' ? 0.08 : 0);
  foot(P, 'L', wdt, fy, fz + sw - (fy > 0 ? 0.02 : -0.05), fy > 0.05 ? 0.4 : 0, 0.15); foot(P, 'R', wdt, fy, fz - sw + 0.02, fy > 0.05 ? 0.4 : 0, 0.15);
  P[C.knL] = P[C.knR] = 0.15 + R.wide * 0.4; P[C.plant] = fy > 0.05 ? 0 : 1;
  for (const s of 'LR') { arm(P, s, 0.02 + R.wide * 0.2, -0.72, 0.42); pole(P, s, 0.5, -0.3, -1); grip(P, s, 0.35); wrist(P, s, 0.2, 1.0); }
  P[C.seatK] = 1;
}
export function floorSit(P, t, c) {
  const R = c.R, y = c.seat ? seatH(c) : 0; hips(P, 0, sitY(R, y) - 0.02, -0.1); hipR(P, -0.15, 0, 0); spine(P, 0.22); head(P, -0.05);
  // cross-legged
  foot(P, 'L', -0.22, y / R.L + 0.04, 0.42, 0.3, -0.6); foot(P, 'R', -0.2, y / R.L + 0.08, 0.5, 0.3, -0.6); P[C.knL] = P[C.knR] = 1.6; P[C.frL] = P[C.frR] = 0.8; P[C.plant] = 0;
  for (const s of 'LR') { arm(P, s, 0.3, -0.72, 0.4); pole(P, s, 0.6, 0, -1); wrist(P, s, 0.3, 1); grip(P, s, 0.3); }
  P[C.seatK] = 1;
}
// On the back, head toward -Z. y = surface height in model metres.
export function lying(P, t, c, y = 0, o = {}) {
  const R = c.R, th = (R.I.backD || R.H * 0.07) + (o.lift || 0);
  const front = o.front;
  const thick = front ? (R.depth || th) * 0.75 : th * 0.9;
  // the simulation expects the head 0.38 heights behind the origin
  const headUp = (R.I.eyeY || R.H * 0.9) - R.hipRest.y, shift = (headUp - 0.38 * R.H) / R.L + (o.z || 0);
  if (front) body(P, 0, (y + thick - R.hipRest.y) / R.L, shift, PI / 2, PI, 0); else body(P, 0, (y + thick - R.hipRest.y) / R.L, shift, -PI / 2, 0, 0);
  P[C.air] = 1; P[C.plant] = 0; hips(P); hipR(P); spine(P, front ? -0.05 : 0.03); chest(P); head(P, front ? -0.3 : 0.12, o.turn ?? 0.25, 0);
  feet(P, 0.08, 0.03, 0, 0.5, 0.4); arms(P, 0.3, -0.88, front ? 0.05 : -0.02); grips(P, 0.3); P[C.look] = 0.3;
}
export function kneel(P, t, c, both) {
  const R = c.R; hips(P, 0, -0.47, 0); P[C.plant] = 0.5;
  if (both) { hips(P, 0, -0.5, -0.05); feet(P, 0.06, 0.06, -0.45, 1.3, 0.1); spine(P, 0.05); for (const s of 'LR') { arm(P, s, 0.1, -0.8, 0.35); wrist(P, s, 0.2, 1); } }
  else { foot(P, 'L', 0.1, 0, 0.42, 0, 0.15); foot(P, 'R', 0.08, 0.1, -0.5, 1.2, 0.1); spine(P, 0.15); arm(P, 'L', 0.05, -0.62, 0.55); wrist(P, 'L', 0.4, 1); arm(P, 'R', 0.2, -0.88, 0.15); head(P, -0.1); }
}
export function fight(P, t, c) {
  const R = c.R, b = sin(t * TAU / 1.6 * 2), st = R.style.fight;
  hips(P, 0, -0.13 + b * 0.015, 0); hipR(P, 0.08, -0.35, 0); spine(P, 0.14, 0.15, 0); chest(P, 0.05, 0.1, 0); head(P, -0.15, 0.12, 0);
  foot(P, 'L', 0.1, 0, 0.28, 0, 0.0); foot(P, 'R', 0.14, 0, -0.25, 0.15, 0.7); P[C.knL] = P[C.knR] = 0.3;
  guardArms(P, R, t); shrug(P, 0.08, 0.1);
  if (st === 'brute' || R.wide > 0.6) { arms(P, 0.4, -0.5 + b * 0.03, 0.5); poles(P, 1, -0.3, -0.5); P[C.axL] = 0.3; P[C.ayL] = -0.4 + b * 0.03; P[C.azL] = 0.6; hipR(P, 0.1, -0.15, 0); spine(P, 0.2, 0.05); head(P, -0.25, 0.1); feet(P, 0.18, 0, 0, 0, 0.3); P[C.fzL] = 0.15; P[C.fzR] = -0.15; P[C.awL] = P[C.awR] = 0; }
  if (st === 'kungfu') { // Fiona: side-on, lead hand open
    hipR(P, 0, -0.7, 0); spine(P, 0.02, 0.2, 0); head(P, 0, 0.5, 0); P[C.hy] = -0.16 + b * 0.012; foot(P, 'L', -0.05, 0, 0.38, 0, -0.3); foot(P, 'R', 0.15, 0, -0.3, 0, 1.1);
    arm(P, 'L', 0.1, -0.15 + b * 0.02, 0.85); grip(P, 'L', 0.15, 0, 0.3); wrist(P, 'L', -0.9, 0.3); pole(P, 'L', 0.3, -1, 0); arm(P, 'R', -0.25, -0.3, 0.4); grip(P, 'R', 0.2); wrist(P, 'R', -0.6, 0); }
  if (st === 'fence') { hipR(P, 0, 0.9, 0); spine(P, 0, -0.2, 0); chest(P, -0.05); head(P, 0, -0.7, 0); P[C.hy] = -0.14 + b * 0.02; foot(P, 'R', -0.02, 0, 0.35, 0, -0.5); foot(P, 'L', 0.12, 0, -0.3, 0, 1.2);
    arm(P, 'R', 0.35, -0.25, 0.75); wrist(P, 'R', 0, 0, 0.9); pole(P, 'R', 0.5, -1, 0); arm(P, 'L', 0.45, 0.35, -0.35); pole(P, 'L', 0.5, -1, -0.5); wrist(P, 'L', 0.9, 0); grip(P, 'L', 0.3); P[C.awR] = 0; }
  if (st === 'sloppy') { P[C.hy] = -0.08; arm(P, 'L', 0.25, -0.2 + b * 0.08, 0.6); arm(P, 'R', 0.3, -0.35 - b * 0.08, 0.5); P[C.sz] = sin(t * 3) * 0.06; P[C.sx] = -0.02; wrists(P, 0.3, 0.5); }
  if (st === 'magic') { for (const s of 'LR') { arm(P, s, 0.45, -0.2 + sin(t * 3 + (s === 'L' ? 0 : 2)) * 0.08, 0.6); grip(P, s, 0.4); wrist(P, s, -0.5, -1); } P[C.sx] = 0; }
}
export function down(P, t, c) { lying(P, t, c, 0, { turn: 0.5 }); arms(P, 0.75, -0.3, -0.05); P[C.ayR] = 0.3; P[C.axR] = 0.7; poles(P, 0.3, -1, 0); foot(P, 'L', 0.15, 0.25, 0.05, 0.3, 0.3); foot(P, 'R', 0.2, 0.02, 0, 0.4, 0.6); P[C.look] = 0; }
