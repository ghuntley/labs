// Conversational gestures, chosen by mood.
import { clamp } from '../../../../../games/shrek-2/core/math.js';
import { sin, cos } from './pose.js';

const palmUp = (P, s) => P.aim(s, 0.2, 0.1, 1, -0.3, 1, 0).grip(s, 0.2, 0.15);
const palmIn = (P, s) => P.aim(s, -0.2, 0.2, 1, -1, 0.1, 0).grip(s, 0.25, 0.15);
const palmOut = (P, s) => P.aim(s, 0, 1, 0.2, 0, 0, 1).open(s);
const low = (P, s) => P.elbow(s, 0.45, -0.8, -0.5);

// Each gesture poses the arms; s is the leading side, b the current beat.
const G = {
  offer(P, s, b) { P.mid(s, 1.0, -0.5 - b * 0.08, 0.5); low(P, s); palmUp(P, s); },
  explain(P, s, b) { for (const k of [1, -1]) { P.mid(k, 0.75 + b * 0.1, -0.48 - b * 0.08, 0.42); low(P, k); palmIn(P, k); } },
  open(P, s, b) { for (const k of [1, -1]) { P.arm(k, 0.35 + b * 0.08, -0.5, 0.5); low(P, k); palmUp(P, k); } P.shrug(0.06); },
  self(P, s, b) { P.heart(s, 0.25).nudge(s, 0.25, -0.1, 0.12); P.elbow(s, 0.8, -0.6, 0); P.aim(s, -1, 0.2, 0, 0, 0, -1).grip(s, 0.15); P.bend(0.04); },
  count(P, s, b) { P.mid(s, 0.7, -0.25 - b * 0.1, 0.45); low(P, s); P.aim(s, 0, 1, 0.3, -0.5, 0, 1).point(s); },
  point(P, s, b) { P.arm(s, -0.05, -0.2 - b * 0.06, 0.85); low(P, s); P.aim(s, -0.1, 0.05, 1, -0.6, -1, 0).point(s); P.bend(0.06); },
  chop(P, s, b) { P.mid(s, 0.6, -0.35 - b * 0.18, 0.5); low(P, s); P.aim(s, -0.1, 0.3, 1, -1, 0, 0).open(s); },
  fist(P, s, b) { P.mid(s, 0.9, -0.2 - b * 0.15, 0.45); low(P, s); P.aim(s, 0, 0.8, 0.6, -1, 0, 0).fist(s); P.bend(0.08); },
  fists(P, s, b) { for (const k of [1, -1]) { P.arm(k, P.B.hangOut + 0.15, -0.6 - b * 0.05, 0.3); P.elbow(k, 0.8, 0, -0.6); P.fist(k); } P.bend(0.12); P.shrug(0.12); },
  wide(P, s, b) { for (const k of [1, -1]) { P.arm(k, 0.65, 0.15 + b * 0.1, 0.4); P.elbow(k, 0.5, -1, 0); P.aim(k, 0.6, 0.6, 0.4, 0, 0.3, 1).open(k); } P.bend(-0.08); },
  raise(P, s, b) { P.arm(s, 0.4, 0.55 + b * 0.08, 0.35); P.elbow(s, 1, -0.5, 0); P.aim(s, 0.3, 1, 0.2, 0, 0, 1).open(s); P.bend(-0.05); },
  flourish(P, s, b, t) { P.arm(s, 0.45 + cos(t * 5) * 0.05, -0.2 + sin(t * 5) * 0.06, 0.5); low(P, s); palmUp(P, s); P.akimbo(-s); },
  hip(P, s, b) { P.akimbo(-s); G.offer(P, s, b); },
  shrug(P, s, b) { for (const k of [1, -1]) { P.arm(k, 0.4, -0.5, 0.4); low(P, k); palmUp(P, k); } P.shrug(0.22); P.tilt(0.12 * s); },
  clasp(P, s, b) { for (const k of [1, -1]) { P.mid(k, 0.18, -0.3 - b * 0.06, 0.3); low(P, k); P.aim(k, -0.3, 0.8, 0.5, -1, 0, 0).grip(k, 0.5); } P.bend(0.06); },
  guard(P, s, b) { for (const k of [1, -1]) { P.mid(k, 0.8, -0.2 + b * 0.05, 0.45); low(P, k); palmOut(P, k); } P.bend(-0.08); P.shrug(0.15); },
  fret(P, s, b, t) { for (const k of [1, -1]) { P.mid(k, 0.2, -0.5 + sin(t * 9 + k) * 0.03, 0.25); low(P, k); P.aim(k, -1, 0.1, 0.4, -0.3, -0.5, -1).grip(k, 0.5); } P.shrug(0.12); },
  stop(P, s, b) { P.mid(s, 0.8, -0.2, 0.6 + b * 0.08); low(P, s); palmOut(P, s); },
  dismiss(P, s, b) { P.arm(s, 0.5 + b * 0.1, -0.3, 0.45); low(P, s); P.aim(s, 0.6, 0.3, 0.6, 0, -1, 0.3).grip(s, 0.2); P.turn(-0.1 * s); },
  chin(P, s, b) { P.face(s, 0.3, -1.1, 0.5); P.elbow(s, 0.3, -1, 0.3); P.aim(s, -0.2, 1, -0.2, -0.3, 0, -1).grip(s, 0.7, 0.4); P.tilt(0.1 * s); },
  droop(P, s, b) { P.mid(s, 0.8, -0.7, 0.3); low(P, s); palmUp(P, s); P.bend(0.08); },
  rest() {},
};

const SETS = {
  calm: ['offer', 'explain', 'rest', 'chop', 'offer'],
  warm: ['self', 'offer', 'open', 'rest', 'clasp'],
  bright: ['open', 'offer', 'wide', 'explain', 'raise', 'count'],
  smug: ['flourish', 'hip', 'dismiss', 'self', 'count'],
  grand: ['wide', 'raise', 'self', 'open', 'point'],
  angry: ['point', 'fist', 'fists', 'chop', 'wide'],
  cross: ['chop', 'dismiss', 'hip', 'point', 'stop'],
  urgent: ['chop', 'point', 'explain', 'fist', 'stop'],
  fear: ['guard', 'fret', 'clasp', 'stop'],
  plead: ['clasp', 'self', 'open', 'offer'],
  sad: ['droop', 'rest', 'self', 'rest'],
  shock: ['guard', 'open', 'wide', 'self'],
  doubt: ['shrug', 'chin', 'dismiss', 'stop'],
  flat: ['rest', 'droop', 'rest', 'dismiss'],
};
const FLAVOUR = { gruff: ['chop', 'fists'], suave: ['flourish', 'hip'], grand: ['flourish', 'wide'], prim: ['count', 'offer'], fussy: ['fret', 'count'], poised: ['self', 'offer'], lively: ['open', 'raise'], flat: ['rest', 'droop'] };

// Pose the gesture for this moment. Returns its strength.
export function gesture(P, c, L, amt) {
  const set = SETS[L.mood.f] || SETS.calm, n = L.gest;
  let name = set[(n * 7 + Math.floor(c.seed)) % set.length];
  const fl = FLAVOUR[c.st.talk];
  if (fl && n % 4 === 3 && L.mood.f !== 'sad') name = fl[(n >> 2) % fl.length];
  if (c.prop && !c.propL) L.side = 1; else if (c.propL && !c.prop) L.side = -1;
  G[name](P, L.side || -1, L.beat, L.t);
  return clamp(0.45 + L.energy * c.st.energy * 0.6) * amt;
}
export const GESTURES = G;
