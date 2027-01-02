// Authored conversational gestures and listening postures.
import { lerp } from '../../../../../games/shrek-2/core/math.js';
import { sin, cos } from './pose.js';
import { crossed, clasped, behind } from './shapes.js';

const palmUp = (P, s) => P.aim(s, 0.2, 0.1, 1, -0.3, 1, 0).grip(s, 0.2, 0.15);
const palmIn = (P, s) => P.aim(s, -0.2, 0.2, 1, -1, 0.1, 0).grip(s, 0.25, 0.15);
const palmOut = (P, s) => P.aim(s, 0, 1, 0.2, 0, 0, 1).open(s);
const palmDn = (P, s) => P.aim(s, 0, 0, 1, 0, -1, 0).grip(s, 0.2, 0.15);
const low = (P, s) => P.elbow(s, 0.45, -0.8, -0.5);
const B2 = [1, -1];
// Beside the face, clear of the mouth on broad heads.
const cheek = (P, s, x, y, z, ...r) => { const B = P.B, k = Math.max(1, (B.face * 0.42) / B.headR); return P.atMouth(s, x * k + (B.armR * 0.8) / B.headR, y, z, ...r); };
const heart = (P, s) => { P.heart(s, 0.25).nudge(s, 0.25, -0.1, 0.12); P.elbow(s, 0.8, -0.6, 0); P.aim(s, -1, 0.2, 0, 0, 0, -1).grip(s, 0.15); };

// Each gesture poses the arms. s: leading side. b: current beat. t: seconds. k: 0 in preparation, 1 once the stroke lands.
const G = {
  offer(P, s, b, t, k = 1) { P.mid(s, lerp(0.6, 1.0, k), -0.5 - b * 0.08 + (1 - k) * 0.1, lerp(0.3, 0.55, k)); low(P, s); palmUp(P, s); P.twist(-s * 0.08 * k); },
  explain(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, lerp(0.45, 0.8, k) + b * 0.1, -0.48 - b * 0.08, 0.42); low(P, i); palmIn(P, i); } },
  open(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(0, 0.38, k) + b * 0.08, -0.5, 0.5); low(P, i); palmUp(P, i); } P.shrug(0.06); },
  self(P, s) { heart(P, s); P.bend(0.04); },
  count(P, s, b, t, k = 1) { P.mid(s, 0.7, lerp(-0.1, -0.25, k) - b * 0.1, 0.45); low(P, s); P.aim(s, 0, 1, 0.3, -0.5, 0, 1).point(s); },
  point(P, s, b, t, k = 1) { P.arm(s, -0.05, -0.2 - b * 0.06, lerp(0.5, 0.88, k)); low(P, s); P.aim(s, -0.1, 0.05, 1, -0.6, -1, 0).point(s); P.bend(0.06 * k); P.twist(-s * 0.12 * k); },
  chop(P, s, b, t, k = 1) { P.mid(s, 0.6, lerp(-0.1, -0.42, k) - b * 0.12, 0.5); low(P, s); P.aim(s, -0.1, 0.3, 1, -1, 0, 0).open(s); },
  fist(P, s, b, t, k = 1) { P.mid(s, 0.9, lerp(-0.05, -0.25, k) - b * 0.15, 0.45); low(P, s); P.aim(s, 0, 0.8, 0.6, -1, 0, 0).fist(s); P.bend(0.08); },
  fists(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, P.B.hangOut + 0.2, lerp(-0.2, -0.45, k) - b * 0.08, 0.45); P.elbow(i, 0.8, -0.4, -0.6); P.aim(i, -0.2, 0.4, 1, -1, 0, 0).fist(i); } P.bend(0.08); P.shrug(0.12); },
  wide(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(0.1, 0.68, k), lerp(-0.3, 0.15, k) + b * 0.1, 0.4); P.elbow(i, 0.5, -1, 0); P.aim(i, 0.6, 0.6, 0.4, 0, 0.3, 1).open(i); } P.bend(-0.08 * k); },
  raise(P, s, b, t, k = 1) { P.arm(s, 0.4, lerp(0, 0.55, k) + b * 0.08, 0.35); P.elbow(s, 1, -0.5, 0); P.aim(s, 0.3, 1, 0.2, 0, 0, 1).open(s); P.bend(-0.05); },
  flourish(P, s, b, t) { P.arm(s, 0.45 + cos(t * 5) * 0.05, -0.2 + sin(t * 5) * 0.06, 0.5); low(P, s); palmUp(P, s); P.akimbo(-s); },
  hip(P, s, b, t, k = 1) { P.akimbo(-s); G.offer(P, s, b, t, k); },
  shrug(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(0.15, 0.42, k), -0.5, 0.4); low(P, i); palmUp(P, i); } P.shrug(0.22 * k); P.tilt(0.12 * s * k); },
  clasp(P, s, b) { for (const i of B2) { P.mid(i, 0.18, -0.3 - b * 0.06, 0.3); low(P, i); P.aim(i, -0.3, 0.8, 0.5, -1, 0, 0).grip(i, 0.5); } P.bend(0.06); },
  guard(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, 0.8, -0.2 + b * 0.05, lerp(0.3, 0.48, k)); low(P, i); palmOut(P, i); } P.bend(-0.08); P.shrug(0.15); },
  fret(P, s, b, t) { for (const i of B2) { P.mid(i, 0.2, -0.5 + sin(t * 9 + i) * 0.03, 0.25); low(P, i); P.aim(i, -1, 0.1, 0.4, -0.3, -0.5, -1).grip(i, 0.5); } P.shrug(0.12); },
  stop(P, s, b, t, k = 1) { P.mid(s, 0.8, -0.2, lerp(0.35, 0.62, k) + b * 0.08); low(P, s); palmOut(P, s); },
  dismiss(P, s, b, t, k = 1) { P.arm(s, lerp(-0.1, 0.55, k) + b * 0.1, -0.3, 0.45); low(P, s); P.aim(s, 0.6, 0.3, 0.6, 0, -1, 0.3).grip(s, 0.2); P.turn(-0.1 * s); },
  chin(P, s) { P.face(s, 0.3, -1.1, 0.5); P.elbow(s, 0.3, -1, 0.3); P.aim(s, -0.2, 1, -0.2, -0.3, 0, -1).grip(s, 0.7, 0.4); P.tilt(0.1 * s); },
  droop(P, s, b, t, k = 1) { P.mid(s, 0.8, lerp(-0.55, -0.72, k), 0.3); low(P, s); palmUp(P, s); P.bend(0.08); },
  rest() {},

  // gestures tied to what is said
  deny(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, lerp(-0.2, 1.5, k), -0.5, 0.45 + (i > 0 ? 0.06 : 0)); P.elbow(i, 0.7, -0.6, -0.3); palmDn(P, i); } P.turn(sin(t * 14) * 0.08 * k); },
  wag(P, s, b, t) { const w = sin(t * 13); P.mid(s, 0.8 + w * 0.25, -0.15, 0.5); low(P, s); P.aim(s, w * 0.5, 1, 0.3, 0, 0, 1).point(s); },
  there(P, s, b, t, k = 1) { P.arm(s, lerp(0.3, 0.8, k), lerp(-0.2, 0.1, k), 0.45); P.elbow(s, 0.3, -1, -0.3); P.aim(s, 0.8, 0.15, 0.5, 0, -1, 0).point(s); P.twist(s * 0.15 * k); P.turn(s * 0.25 * k); },
  present(P, s, b, t, k = 1) { P.arm(s, lerp(0.1, 0.7, k), lerp(-0.45, -0.25, k), 0.5); P.elbow(s, 0.3, -1, -0.3); P.aim(s, 0.7, 0.1, 0.7, 0, 1, 0).grip(s, 0.1); P.twist(s * 0.12 * k); P.lean(-s * 0.04); },
  beckon(P, s, b, t) { const w = sin(t * 9); P.arm(s, 0.15, -0.2 + w * 0.08, 0.6 - w * 0.1); low(P, s); P.aim(s, 0, 0.4 + w * 0.6, 1 - w * 0.5, 0, 1, -w * 0.6).grip(s, 0.4 + w * 0.3); },
  give(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, 0.6, -0.5 - b * 0.05, lerp(0.3, 0.6, k)); low(P, i); palmUp(P, i); } P.bend(0.08 * k); },
  sky(P, s, b, t, k = 1) { P.arm(s, 0.25, lerp(0.1, 0.8, k), 0.35); P.elbow(s, 1, -0.4, 0); P.aim(s, 0.1, 1, 0.1, -0.5, 0, 1).point(s); P.nod(-0.12 * k); },
  ground(P, s, b, t, k = 1) { P.arm(s, 0.1, lerp(-0.3, -0.7, k) - b * 0.06, 0.55); P.elbow(s, 0.6, 0, -1); P.aim(s, 0, -1, 0.4, -1, 0, 0).point(s); P.bend(0.1 * k); P.nod(0.1 * k); },
  big(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(-0.1, 0.6, k), -0.15 + sin(k * 3.14) * 0.2, 0.5); P.elbow(i, 0.6, -1, 0); P.aim(i, 0.2, 0.4, 1, -1, 0, 0.2).grip(i, 0.3); } P.bend(-0.06 * k); },
  pinch(P, s, b, t, k = 1) { P.mid(s, 0.6, lerp(-0.4, -0.15, k), 0.5); low(P, s); P.aim(s, -0.4, 0.6, 0.7, -1, 0, -0.3).grip(s, 0.9, 0.55, 0.9); P.tilt(0.08 * s); },
  tally(P, s, b, t, k = 1) { P.mid(-s, 0.3, -0.45, 0.4); low(P, -s); P.aim(-s, -0.3, 0.6, 0.7, -0.5, 0.5, -0.6).open(-s); P.mid(s, 0.15, lerp(-0.3, -0.42, k) - b * 0.05, 0.42); low(P, s); P.aim(s, -0.8, 0, 0.5, 0, -1, 0).point(s); P.nod(0.08); },
  vow(P, s, b, t, k = 1) { heart(P, s); P.arm(-s, 0.3, lerp(-0.3, -0.05, k), 0.4); low(P, -s); palmOut(P, -s); P.bend(-0.04); },
  hearts(P, s, b) { heart(P, 1); heart(P, -1); P.nudge(-1, 0, -0.12, 0.05); P.tilt(0.1 * s); P.shrug(0.08 + b * 0.03); },
  idea(P, s, b, t, k = 1) { P.arm(s, 0.25, lerp(-0.3, 0.2, k), 0.4); low(P, s); P.aim(s, 0, 1, 0.1, -0.6, 0, 1).point(s); P.nod(-0.06 * k); },
  temple(P, s, b, t) { P.face(s, 1.5, 0.9 + sin(t * 10) * 0.05, -0.3); P.elbow(s, 1, -0.5, 0.2); P.aim(s, -0.8, 0.6, 0, -0.5, -0.5, -0.5).point(s); P.tilt(0.08 * s); },
  pump(P, s, b, t, k = 1) { P.arm(s, 0.3, lerp(0.5, 0.05, k) - b * 0.1, 0.4); P.elbow(s, 0.5, -1, 0); P.aim(s, 0, 1, 0.2, -0.5, 0, -1).fist(s); P.bend(0.06 * k); },
  cheer(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, 0.4, lerp(0.1, 0.7, k) + b * 0.08, 0.2); P.elbow(i, 1, -0.4, 0); P.aim(i, 0.3, 1, 0, 0, 0, 1).fist(i); } P.bend(-0.1 * k); P.nod(-0.1 * k); },
  belly(P, s, b, t) { const w = Math.abs(sin(t * 11)); P.belly(s, 0.45, 0.35).nudge(s, 0.2, 0, 0.05); P.aim(s, -1, 0, 0.2, 0, 0, -1); P.elbow(s, 1, -0.3, -0.3); P.bend(-0.06 + w * 0.05); P.shrug(w * 0.1); P.nod(-0.1); },
  gasp(P, s, b, t, k = 1) { cheek(P, s, 1.0, -0.7, 0.3, -0.3, 1, 0, -0.6, 0, -0.8).grip(s, 0.2); P.bend(-0.08 * k); P.shrug(0.15); },
  cheeks(P, s, b, t, k = 1) { for (const i of B2) cheek(P, i, 1.2, -0.2, -0.3, 0, 1, 0, -1, 0, 0).grip(i, 0.15); P.bend(-0.08 * k); P.shrug(0.18); },
  ugh(P, s, b, t, k = 1) { P.mid(s, 0.9, -0.15, lerp(0.3, 0.5, k)); low(P, s); P.aim(s, 0, 1, 0.3, 0, -0.2, 1).grip(s, 0.35); P.bend(-0.1 * k); P.turn(-0.3 * s * k); P.shrug(0.1); },
  calm(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, 0.9, lerp(-0.3, -0.55, k) - b * 0.08, 0.5); P.elbow(i, 0.7, -0.5, -0.4); palmDn(P, i); } },
  hush(P, s) { cheek(P, s, 0.9, -0.4, 0.5, -0.2, 1, 0.3, -1, 0, -0.2).grip(s, 0.2); P.bend(0.12); P.lean(0.06 * s); P.turn(0.15 * s); },
  call(P, s, b, t, k = 1) { for (const i of B2) cheek(P, i, 0.9, -0.5, 0.7, 0, 0.6, 1, -1, 0, 0).grip(i, 0.25); P.bend(0.1 * k); },
  weigh(P, s, b, t) { const w = sin(t * 4); for (const i of B2) { P.mid(i, 1.1, -0.45 + w * 0.1 * i, 0.45); low(P, i); palmUp(P, i); } P.tilt(w * 0.08); },
  roll(P, s, b, t) { const a = t * 9; for (const i of B2) { P.mid(i, 0.6, -0.4 + sin(a + i * 1.5) * 0.1, 0.45 + cos(a + i * 1.5) * 0.1); low(P, i); palmIn(P, i); } },
  sweep(P, s, b, t, k = 1) { P.arm(s, lerp(-0.5, 0.7, k), -0.25, lerp(0.6, 0.5, k)); P.elbow(s, 0.5, -1, -0.2); P.aim(s, 0.6, 0.1, 0.8, 0, 1, 0.2).open(s); P.twist(s * lerp(-0.1, 0.15, k)); },
  jab(P, s, b, t, k = 1) { P.arm(s, -0.1, -0.15, lerp(0.45, 0.8, k) + b * 0.12); low(P, s); P.aim(s, -0.1, 0.1, 1, -0.3, -1, 0).point(s); P.bend(0.12 * k); P.twist(-s * 0.15 * k); },
  slam(P, s, b, t, k = 1) { P.mid(s, 1.0, lerp(0.1, -0.45, k), 0.55); P.elbow(s, 0.8, -0.3, -0.5); P.aim(s, -0.2, 0, 1, -1, 0, 0).fist(s); P.bend(0.15 * k); },
  flail(P, s, b, t) { for (const i of B2) { P.arm(i, 0.4 + sin(t * 11 + i) * 0.12, 0.15 + cos(t * 13 + i * 2) * 0.15, 0.4); P.elbow(i, 0.7, -1, 0); palmOut(P, i); } P.shrug(0.15); },
  grab(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, 0.9, -0.2, lerp(0.4, 0.65, k) - b * 0.05); P.elbow(i, 0.8, -0.7, 0); P.aim(i, -0.2, 0.5, 1, -0.6, 0.3, -0.6).grip(i, 0.6); } P.bend(0.12 * k); P.shrug(0.12); },
  head(P, s, b, t) { for (const i of B2) { cheek(P, i, 1.25, 1.0, -0.6, -0.3, 1, -0.3, -1, 0, 0).grip(i, 0.4); P.elbow(i, 1, -0.3, 0.5); } P.turn(sin(t * 6) * 0.12); P.shrug(0.15); },
  brow(P, s) { P.atMouth(s, 0.5, 1.3, 0.35, -0.8, 0.5, 0, 0, 0, -1).grip(s, 0.2); P.elbow(s, 0.6, -1, 0.4); P.nod(0.15); P.bend(0.08); },
  neck(P, s, b, t) { P.face(s, 1.5, -0.3 + sin(t * 12) * 0.06, -1.3); P.elbow(s, 1, -0.2, 0.5); P.aim(s, -0.6, 0.5, -0.6, -0.6, 0, 0.6).grip(s, 0.4); P.nod(0.12); P.tilt(0.1 * s); P.shrug(0.1); },
  hug(P) { crossed(P); P.shrug(0.12); P.bend(0.1); P.nod(0.08); },
  fold(P, s) { crossed(P); P.bend(-0.05); P.nod(-0.06); P.tilt(0.06 * s); },
  hips(P, s, b) { P.akimbo(1).akimbo(-1); P.bend(0.06 + b * 0.03); },
  back(P) { behind(P); P.bend(-0.04); P.hunch(-0.08); },
  prim(P, s, b) { clasped(P, -0.55 - b * 0.04, 0.15); P.tilt(0.06 * s); },
  steeple(P, s, b, t) { for (const i of B2) { P.mid(i, 0.4, -0.35 + sin(t * 6) * 0.01, 0.35); low(P, i); P.aim(i, -0.6, 0.7, 0.4, -0.8, -0.4, 0).grip(i, 0.25); } P.nod(0.06); },
  rub(P, s, b, t) { const w = sin(t * 12) * 0.05; for (const i of B2) { P.mid(i, 0.2, -0.45, 0.35 + w * i); low(P, i); P.aim(i, -0.2, 0.3, 1, -1, 0, 0).grip(i, 0.3); } P.bend(0.1); P.shrug(0.1); },
  nails(P, s) { P.mid(s, 0.6, -0.3, 0.45); low(P, s); P.aim(s, -0.3, 1, 0.2, 0, 0, -1).grip(s, 0.6); P.nod(0.18); P.turn(0.2 * s); },
  thumb(P, s, b, t, k = 1) { P.mid(s, 0.9, -0.35, lerp(0.5, 0.3, k)); P.elbow(s, 1, -0.4, 0); P.aim(s, -0.5, 0.6, -0.5, -0.3, 0, -1).grip(s, 1, 1, 0); P.bend(-0.06); P.nod(-0.06); },
  over(P, s, b, t, k = 1) { P.arm(s, 0.2, lerp(-0.3, 0.05, k), 0.3); low(P, s); P.aim(s, 0.3, 0.8, -0.5, -1, 0, 0).grip(s, 1, 1, 0); P.turn(0.2 * s * k); P.tilt(0.1 * s); },
  salute(P, s, b, t, k = 1) { P.arm(s, 0.45, lerp(-0.2, 0.25, k), 0.45); P.elbow(s, 0.8, -1, 0); P.aim(s, 0.2, 1, 0.2, -0.3, 0, 1).grip(s, 0.6); P.bend(-0.05); },
  bow(P, s, b, t, k = 1) { P.mid(s, -0.2, -0.5, 0.15); P.elbow(s, 1, -0.3, 0); P.aim(s, -1, 0, 0, 0, 0, -1); P.arm(-s, lerp(0.3, 0.8, k), -0.3, 0.2); palmUp(P, -s); P.elbow(-s, 0, -1, -0.5); P.bend(0.3 * k); },
  reach(P, s, b, t, k = 1) { P.arm(s, 0, lerp(-0.4, -0.15, k), lerp(0.5, 0.85, k)); low(P, s); P.aim(s, 0, 0.2, 1, -0.3, 1, 0).grip(s, 0.15); P.bend(0.1 * k); P.twist(-s * 0.12 * k); },
  plead(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, 0.7, -0.35 - b * 0.08, lerp(0.4, 0.62, k)); low(P, i); P.aim(i, -0.1, 0.3, 1, -0.4, 1, 0).grip(i, 0.35); } P.bend(0.12 * k); P.shrug(0.12); P.nod(-0.08); },
  sing(P, s, b, t, k = 1) { heart(P, -s); P.arm(s, lerp(0.2, 0.65, k), lerp(-0.3, 0.3, k) + sin(t * 3) * 0.04, 0.5); P.elbow(s, 0.5, -1, 0); P.aim(s, 0.5, 0.5, 0.7, 0, 0.6, 0.8).open(s); P.bend(-0.1 * k); P.nod(-0.12 * k); },
  sway(P, s, b, t) { const w = sin(t * 3); for (const i of B2) { P.arm(i, 0.45 + w * 0.1 * i, -0.2 + w * 0.1 * i, 0.45); low(P, i); palmUp(P, i); } P.lean(w * 0.08); P.tilt(w * 0.1); },
  wipe(P, s, b, t) { cheek(P, s, 0.8 + sin(t * 5) * 0.1, 0.3, 0.3, -0.5, 1, 0, -0.3, 0, -1).grip(s, 0.6); P.nod(0.15); P.bend(0.08); },
  fan(P, s, b, t) { const w = sin(t * 16); P.face(s, 1.5, -0.6, 0.9); P.elbow(s, 0.6, -1, 0); P.aim(s, -0.3, 1, w * 0.5, -0.6, 0, -1).open(s); },
  flex(P, s, b, t, k = 1) { P.arm(s, 0.55, lerp(-0.2, 0.3, k), 0.2); P.elbow(s, 0.6, -1, 0); P.aim(s, -0.3, 1, 0, -1, 0, 0).fist(s); P.turn(0.2 * s); },
  dust(P, s, b, t) { P.mid(s, -0.6, -0.05 + sin(t * 10) * 0.05, 0.1); P.elbow(s, 0.5, -1, 0.5); P.aim(s, -0.8, 0.5, -0.3, 0, -0.5, -1).grip(s, 0.2); P.turn(-0.2 * s); },
  pat(P, s, b, t) { P.belly(s, 0.4, 0.35).nudge(s, 0.2, 0, 0.04 + Math.abs(sin(t * 8)) * 0.06); P.aim(s, -1, 0, 0.2, 0, 0, -1); P.elbow(s, 1, -0.3, -0.3); P.bend(-0.05); },
  frame(P, s, b, t, k = 1) { for (const i of B2) { P.mid(i, lerp(0.5, 1.1, k), -0.05, 0.6); P.elbow(i, 0.8, -0.8, 0); P.aim(i, -0.5, 0.8, 0.2, 0, 0, 1).open(i); } P.bend(-0.05); },
  level(P, s, b, t, k = 1) { P.mid(s, lerp(0.2, 1.6, k), -0.4, 0.5); P.elbow(s, 0.7, -0.6, -0.3); palmDn(P, s); },
  drop(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(0.4, P.B.hangOut + 0.1, k), lerp(-0.4, -0.85, k), lerp(0.4, 0.15, k)); P.elbow(i, 0.5, 0, -1); P.grip(i, 0.3); } P.shrug(lerp(0.15, -0.05, k)); P.bend(0.1 * k); P.nod(0.1 * k); },
  toss(P, s, b, t, k = 1) { for (const i of B2) { P.arm(i, lerp(0.2, 0.55, k), lerp(-0.5, 0.35, k), 0.35); P.elbow(i, 0.7, -1, 0); P.aim(i, 0.4, 1, 0.2, 0, 0.3, 1).open(i); } P.nod(-0.12 * k); P.bend(-0.06 * k); },
  // listening
  ponder(P, s) { G.chin(P, s); P.mid(-s, -0.3, -0.5, 0.2); P.elbow(-s, 0.6, -0.6, 0.3); P.aim(-s, -1, 0, 0, 0, 1, 0).grip(-s, 0.4); },
  ear(P, s) { cheek(P, s, 1.4, 0.5, -0.9, 0, 1, 0.2, -0.6, 0, 0.8).grip(s, 0.3); P.elbow(s, 1, -0.5, 0); P.turn(-0.3 * s); P.lean(0.06 * s); },
  collar(P, s) { P.mid(s, 0.3, -0.15, 0.1); low(P, s); P.aim(s, -0.5, 1, 0, 0, 0, -1).grip(s, 0.5); P.shrug(0.1); },
  onehip(P, s) { P.akimbo(s); P.lean(-0.04 * s); P.tilt(0.08 * s); },
  brace(P, s, b) { for (const i of B2) { P.arm(i, P.B.hangOut + 0.15, -0.45 - b * 0.06, 0.45); P.elbow(i, 0.8, -0.3, -0.6); P.aim(i, -0.2, 0.2, 1, -1, 0, 0).grip(i, 0.85); } },
  ready(P, s, b) { for (const i of B2) { P.mid(i, 0.75, -0.62 - b * 0.05, 0.28); low(P, i); palmIn(P, i); P.grip(i, 0.4); } },
};

// Gestures that use one arm only; the other keeps its stance.
export const ONE_ARM = new Set('offer self count point chop fist raise stop dismiss chin droop wag there present beckon sky ground pinch idea temple pump belly gasp ugh hush nails thumb over salute reach wipe fan flex dust pat level neck brow ear collar onehip'.split(' '));

export const SETS = {
  calm: ['offer', 'explain', 'level', 'chop', 'weigh', 'present', 'give'],
  warm: ['self', 'offer', 'open', 'hearts', 'give', 'reach', 'clasp'],
  bright: ['open', 'offer', 'wide', 'explain', 'raise', 'big', 'idea', 'present', 'toss'],
  smug: ['flourish', 'hip', 'dismiss', 'thumb', 'count', 'nails', 'steeple', 'dust', 'over'],
  grand: ['wide', 'raise', 'self', 'sweep', 'present', 'sing', 'frame', 'vow', 'thumb'],
  angry: ['jab', 'fist', 'fists', 'chop', 'slam', 'grab', 'toss', 'wag', 'point'],
  cross: ['chop', 'dismiss', 'hip', 'point', 'stop', 'fold', 'hips', 'level', 'drop'],
  urgent: ['chop', 'point', 'explain', 'pump', 'stop', 'beckon', 'roll', 'there', 'slam'],
  fear: ['guard', 'fret', 'clasp', 'stop', 'hug', 'calm', 'collar'],
  plead: ['clasp', 'self', 'plead', 'reach', 'hearts', 'give', 'vow'],
  sad: ['droop', 'self', 'hug', 'drop', 'give', 'collar'],
  shock: ['guard', 'open', 'wide', 'gasp', 'self', 'reach'],
  doubt: ['shrug', 'chin', 'weigh', 'stop', 'temple', 'toss', 'neck'],
  flat: ['droop', 'dismiss', 'level', 'fold', 'nails', 'drop'],
};
// Finer choices for single moods.
export const MOOD_SETS = {
  tender: ['hearts', 'reach', 'self', 'give', 'clasp'], amused: ['belly', 'point', 'dismiss', 'offer', 'pat'], joking: ['point', 'over', 'belly', 'flourish', 'thumb'],
  triumphant: ['cheer', 'pump', 'wide', 'flex', 'raise'], sly: ['steeple', 'rub', 'count', 'pinch', 'hush', 'offer'], sarcastic: ['dismiss', 'fold', 'weigh', 'toss', 'nails', 'frame', 'shrug', 'present'],
  flirty: ['fan', 'onehip', 'flourish', 'collar', 'beckon', 'dust'], singing: ['sing', 'wide', 'sway', 'hearts', 'reach'], commanding: ['point', 'there', 'chop', 'back', 'hips', 'fist'],
  menacing: ['steeple', 'rub', 'jab', 'grab', 'back'], cold: ['back', 'fold', 'dismiss', 'level', 'steeple'], determined: ['pump', 'fist', 'chop', 'vow', 'self', 'point'],
  panicked: ['flail', 'head', 'guard', 'grab', 'cheeks'], anxious: ['fret', 'neck', 'guard', 'toss', 'rub', 'calm', 'plead', 'shrug', 'offer'], desperate: ['plead', 'grab', 'reach', 'clasp', 'toss'],
  grieving: ['wipe', 'hug', 'hearts', 'droop'], weary: ['drop', 'droop', 'dismiss', 'shrug'], embarrassed: ['neck', 'fret', 'prim', 'shrug', 'collar'], pained: ['belly', 'self', 'hug', 'collar'],
  awed: ['wide', 'gasp', 'reach', 'hearts', 'frame'], disgusted: ['ugh', 'guard', 'dismiss', 'fan'], whisper: ['hush', 'beckon', 'pinch', 'calm'], shouting: ['jab', 'toss', 'point', 'slam', 'fists'],
};
export const FLAVOUR = {
  gruff: ['chop', 'fists', 'grab', 'toss', 'dismiss', 'slam', 'jab'], suave: ['flourish', 'hip', 'bow', 'vow', 'over', 'nails', 'present'], grand: ['flourish', 'wide', 'flex', 'thumb', 'frame', 'sing', 'dust'],
  prim: ['count', 'wag', 'steeple', 'offer', 'fan', 'sweep', 'prim'], fussy: ['fret', 'count', 'rub', 'toss', 'calm', 'pat', 'tally'], poised: ['self', 'offer', 'hip', 'hearts', 'prim', 'reach'],
  lively: ['open', 'raise', 'toss', 'cheer', 'big', 'roll', 'idea'], flat: ['droop', 'dismiss', 'drop', 'over'], plain: ['offer', 'explain', 'weigh', 'level'],
};
// What a telling word calls for, in a friendly and in a hostile mood.
export const CUES = {
  stop: [['stop', 'calm'], ['stop', 'guard']], no: [['deny', 'wag', 'dismiss'], ['deny', 'chop', 'level']], yes: [['offer', 'salute'], ['chop', 'fist']],
  self: [['self', 'thumb', 'hearts'], ['self', 'thumb']], you: [['offer', 'point', 'reach'], ['jab', 'point']], there: [['there', 'present', 'over'], ['there', 'point']],
  here: [['give', 'beckon', 'offer'], ['jab', 'ground']], up: [['sky', 'raise'], ['sky']], down: [['ground', 'calm'], ['ground', 'slam']],
  big: [['big', 'wide', 'sweep', 'frame'], ['toss', 'big']], small: [['pinch'], ['pinch', 'dismiss']], count: [['count', 'tally'], ['count', 'tally']],
  love: [['hearts', 'self', 'vow'], ['self', 'vow']], ask: [['shrug', 'weigh', 'open'], ['toss', 'shrug']], think: [['chin', 'idea', 'weigh'], ['temple', 'idea']],
  fight: [['pump', 'fist', 'roll'], ['fist', 'pump', 'slam']], laugh: [['belly', 'pat'], ['belly']], gasp: [['gasp', 'open', 'self'], ['guard', 'gasp']], gross: [['ugh'], ['ugh', 'dismiss']],
};
export const GESTURES = G;
