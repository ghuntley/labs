// Upper-body one-shots: reactions, small business, magic.
import { once, keys, hold, strike } from './clip.js';
import * as K from './shapes.js';
import { GESTURES } from './talk.js';
import { gripOf } from './hold.js';
import { bowAim, xbowAim } from './stances.js';

const { L, R, sin, cos, ease, seg, env, bump, lerp, TAU, palmUp, palmDown, palmFwd, lowElbows, vee, freeHand, heldHand, face } = K;
const M = {};
const both = [L, R];
// A held gesture with something moving on top.
const act = (fn, over, o = {}) => hold(fn, { over: (P, u, c) => over(P, u, c, c.mv?.hold ? ease(seg(u, 0.1, 0.25)) : env(u, 0.1, 0.95, 0.15, 0.2), c.mv?.hold ? c.t : secs(u, c)), ...o });
const low = (P, s) => P.elbow(s, 0.5, -0.8, -0.4);
const cup = (P, s) => P.blade(s, 0, 1, 0, -0.4, 0.1, 1).grip(s, 0.75);
const secs = (u, c) => u * (c.dur || 1);

// ------------------------------------------------------------ head
M.nod = once((P, u) => { const k = Math.max(0, sin(u * TAU * 1.5)) * (1 - u * 0.5); P.nod(k * 0.35 - 0.03); P.bend(k * 0.04); }, { in: 0.05 });
M.shake_head = once((P, u) => { P.turn(sin(u * TAU * 2.5) * 0.4 * (1 - u * 0.6)); P.nod(0.06); P.look(0.3); }, { face: 'sad', faceW: 0.3 });
M.look_around = once((P, u, c) => {
  const s = c.flip ? 1 : -1, k = ease(seg(u, 0.05, 0.25)) - 2 * ease(seg(u, 0.4, 0.65)) + ease(seg(u, 0.8, 1));
  P.turn(k * 0.95 * s); P.twist(k * 0.3 * s); P.nod(-0.05); P.look(0);
}, { face: 'confused', faceW: 0.4 });
M.wink = act(P => { P.tilt(0.15); P.turn(-0.12); P.nod(0.05); P.point(R); P.mid(R, 0.8, -0.4, 0.55); low(P, R); P.aim(R, -0.1, 0.1, 1, -1, 0, 0); }, (P, u, c, w) => { if (u > 0.2 && u < 0.75) face(c, 'wink', 1); }, { rise: 0.3 });
M.sniff = once((P, u, c) => {
  const k = Math.max(0, sin(secs(u, c) * 16)) * env(u, 0.15, 0.8, 0.1);
  P.nod(-0.25 + k * 0.07); P.bend(0.12); P.turn(sin(u * 5) * 0.2); P.shrug(0.05 + k * 0.05); P.look(0.2);
}, { face: 'focus', faceW: 0.6 });
M.sigh = once((P, u, c) => {
  const up = bump(u, 0, 0.45), dn = env(u, 0.35, 1, 0.2, 0.3);
  P.shrug(up * 0.22 - dn * 0.08); P.bend(-up * 0.08 + dn * 0.14); P.nod(-up * 0.12 + dn * 0.25); P.hunch(dn * 0.12); P.jaw(bump(u, 0.3, 0.7) * 0.3);
}, { face: 'sad', faceW: 0.6 });
M.yawn = act((P, c) => { const s = freeHand(c); P.atMouth(s, 0.2, -0.3, 0.7); P.grip(s, 0.3); P.arm(-s, 0.5, 0.5, 0.1); P.fist(-s); P.bend(-0.12); P.nod(-0.3); P.shrug(0.15); P.jaw(0.9); },
  (P, u, c, w) => { P.jaw(0.9 * w); }, { face: 'yawn', faceW: 1, rise: 0.3 });
M.sneeze = keys([[0, null],
  [0.45, P => { P.bend(-0.22); P.nod(-0.45); P.shrug(0.2); P.arms(0.35, -0.4, 0.4); P.jaw(0.5); }, 's'],
  [0.58, P => { P.bend(0.4); P.nod(0.4); P.mids(0.5, -0.2, 0.45); P.fists(); P.jaw(0.8); }, 'snap'],
  [0.75, P => { P.bend(0.25); P.nod(0.25); P.atMouth(R, 0.2, 0.3, 0.6); P.grip(R, 0.6); }, 'o'], [1, null]],
{ over: (P, u, c) => face(c, u < 0.5 ? 'surprise' : 'pain', 0.8) });
M.burp = keys([[0, null], [0.25, P => { P.shrug(0.2); P.bend(0.08); P.belly(L, 0.4); }, 'o'],
  [0.45, P => { P.bend(-0.12); P.nod(-0.2); P.jaw(0.8); P.belly(L, 0.4); }, 'snap'], [0.75, P => { P.bend(-0.08); P.nod(-0.1); P.jaw(0.4); P.belly(L, 0.4); }], [1, null]], { face: 'grin', faceW: 0.6 });
M.cough = act((P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, 0, 0.7, -0.5, 0.8, -0.2, -0.5, 0, -1); P.fist(s); P.bend(0.15); },
  (P, u, c, w, t) => { const k = Math.max(0, sin(t * 14)) * w; P.bend(k * 0.15); P.nod(k * 0.2); P.shrug(k * 0.15); P.jaw(k * 0.5); }, { face: 'pain', faceW: 0.6 });
M.laugh = act(P => { P.belly(L, 0.45, 0.35).belly(R, 0.45, 0.4); for (const s of both) P.nudge(s, 0.15, 0, 0.05).aim(s, -1, 0, 0.2, 0, 0, -1); P.elbows(1, -0.3, -0.3); P.bend(-0.1); P.nod(-0.2); },
  (P, u, c, w, t) => { const k = Math.abs(sin(t * 13)) * w; P.bend(k * 0.08 + env(u, 0.5, 1, 0.2) * 0.2); P.shrug(k * 0.15); P.nod(k * 0.06); P.jaw(0.3 + k * 0.4); }, { face: 'laugh', faceW: 1, rise: 0.15 });

// ------------------------------------------------------------ hands
M.shrug = hold((P, c) => { GESTURES.shrug(P, c.flip ? 1 : -1, 0.5); P.shrug(0.3); P.nod(0.05); }, { face: 'confused', faceW: 0.5, ease: 'b' });
M.point = hold((P, c) => {
  const s = c.prop && gripOf(c.prop) === 'wand' ? R : freeHand(c);
  P.arm(s, 0, -0.08, 0.95); P.elbow(s, 0.6, -1, 0); P.aim(s, -0.1, 0.05, 1, -0.7, -0.7, 0); P.point(s);
  if (c.prop && s === R) P.wield(s, -0.1, 0.1, 1, 0, -0.8, 0.6);
  K.lead(P, s, 0.25); P.bend(0.06);
}, { rise: 0.2, ease: 'b' });
M.wave = act((P, c) => { const s = freeHand(c); P.arm(s, 0.5, 0.55, 0.25); P.elbow(s, 1, -0.8, 0); palmFwd(P, s); P.open(s); P.lean(-0.05 * s); },
  (P, u, c, w, t) => { const s = freeHand(c), k = sin(t * 13) * w; P.nudge(s, k * 0.18, 0, 0); P.aim(s, k * 0.6, 1, 0.1, 0, 0, 1, w); }, { face: 'grin', faceW: 0.7, rise: 0.2 });
M.beckon = act((P, c) => { const s = freeHand(c); P.arm(s, 0.15, -0.35, 0.7); low(P, s); palmUp(P, s); P.grip(s, 0.3); P.nod(-0.05); },
  (P, u, c, w, t) => { const s = freeHand(c), k = (0.5 + 0.5 * sin(t * 12)) * w; P.nudge(s, 0, k * 0.15, -k * 0.25); P.aim(s, 0, 0.2 + k, 1 - k * 1.3, 0, 1 - k, -k, w); P.grip(s, 0.2 + k * 0.7); }, { face: 'smirk', faceW: 0.5 });
M.facepalm = keys([[0, null], [0.15, P => { P.nod(-0.15); }, 'o'],
  [0.3, (P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, 0.9, 0.3, -0.4, 1, -0.1); P.grip(s, 0.15); P.nod(0.2); P.bend(0.1); P.look(0); }, 'snap'],
  [0.8, (P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, 0.8, 0.3, -0.4, 1, -0.1); P.grip(s, 0.2); P.nod(0.25); P.bend(0.12); P.look(0); }], [1, null]],
{ face: 'pain', faceW: 0.6, over: (P, u, c) => P.turn(sin(secs(u, c) * 8) * 0.12 * env(u, 0.35, 0.8)) });
M.look_hands = act(P => { P.mids(0.7, -0.4, 0.45); lowElbows(P); P.aims(-0.3, 0.3, 1, -0.3, 1, -0.3); P.grips(0.2); P.nod(0.45); P.bend(0.12); P.look(0); },
  (P, u, c, w, t) => { const k = sin(t * 2.6); for (const s of both) { P.aim(s, -0.3, 0.3 + 0.3 * k, 1, -0.8 * Math.abs(cos(t * 2.6)), k, -0.3, w); P.grip(s, 0.2 + 0.3 * Math.max(0, sin(t * 5 + s))); } P.turn(sin(t * 1.7) * 0.2 * w); }, { face: 'awe', faceW: 0.8, rise: 0.2, fall: 0.85 });
M.gasp = hold((P, c) => { const s = freeHand(c); P.atMouth(s, 0.15, -0.2, 0.5); P.grip(s, 0.2); P.heart(-s, 0.3).nudge(-s, 0.2, -0.1, 0.1).aim(-s, -1, 0.3, 0, 0, 0, -1); P.elbow(-s, 0.8, -0.6, 0); P.bend(-0.12); P.shrug(0.2); P.jaw(0.6); }, { rise: 0.15, ease: 'b', face: 'shock' });
M.cheer = act(P => { vee(P); P.fists(); P.bend(-0.1); P.nod(-0.15); },
  (P, u, c, w, t) => { const k = sin(t * 12) * w; P.nudge(L, 0, k * 0.15 - 0.08 * w, 0).nudge(R, 0, -k * 0.15 - 0.08 * w, 0); P.twist(k * 0.1); if (!c.a.line) P.jaw(0.5 * w); }, { face: 'grin', rise: 0.15, ease: 'b' });
M.blow_kiss = keys([[0, null],
  [0.35, (P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, 0, 0.5); P.grip(s, 0.3); P.nod(0.05); }, 'o'],
  [0.5, (P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, 0, 0.5); P.grip(s, 0.3); P.nod(0.08); }],
  [0.68, (P, c) => { const s = freeHand(c); P.arm(s, 0.2, -0.05, 0.9); low(P, s); P.aim(s, 0.1, 0.2, 1, 0, 1, 0.3); P.open(s); P.bend(0.08); P.tilt(0.1 * s); }, 'o'],
  [0.82, (P, c) => { const s = freeHand(c); P.arm(s, 0.25, 0, 0.9); low(P, s); P.aim(s, 0.1, 0.3, 1, 0, 1, 0.3); P.open(s); P.bend(0.06); }], [1, null]],
{ over: (P, u, c) => face(c, u < 0.6 ? 'kiss' : 'smirk') });
M.flex = act(P => { P.arms(0.5, 0.42, 0.1); P.elbows(1, -0.6, 0); P.aims(-0.6, 0.8, 0, -0.5, -0.5, 0); P.fists(); P.bend(-0.1); P.nod(-0.1); },
  (P, u, c, w, t) => { const k = sin(t * 5) * w; P.twist(k * 0.35); P.nudge(L, 0, -Math.abs(k) * 0.08, 0).nudge(R, 0, -Math.abs(k) * 0.08, 0); }, { face: 'smirk', ease: 'b', rise: 0.2 });
M.hair_flip = keys([[0, null],
  [0.25, P => { P.nod(0.3); P.turn(0.4); P.tilt(0.2); P.bend(0.1); P.arm(R, 0.2, -0.4, 0.5); }, 's'],
  [0.45, P => { P.nod(-0.35); P.turn(-0.45); P.tilt(-0.3); P.bend(-0.12); P.atMouth(R, 0.8, 1.6, 0.3, -0.2, 0.6, -0.8, -0.3, -1, 0); P.elbow(R, 1, 0.3, 0.4); }, 'o'],
  [0.7, P => { P.nod(-0.12); P.turn(-0.2); P.tilt(-0.08); P.bend(-0.06); P.atMouth(R, 1.1, 1.2, -1.2, -0.2, 0.2, -1, -1, -0.3, 0); P.elbow(R, 1, 0.2, 0.2); P.akimbo(L); }], [1, null]], { face: 'smirk' });
const brim = (P, s) => { P.atMouth(s, 0.7, 1.9, 0.5, -0.3, 0.8, -0.5, -0.5, -0.5, -0.5); P.elbow(s, 1, -0.3, 0.3); P.grip(s, 0.6); P.nod(0.15); };
const hatDown = (P, s) => { P.mid(s, 0.6, -0.45, 0.35); low(P, s); P.aim(s, -0.6, 0.3, 0.7, -1, 0, -0.3); P.grip(s, 0.6); P.bend(0.12); P.nod(0.1); };
M.hat_off = keys([[0, null], [0.3, (P, c) => brim(P, freeHand(c)), 'o'], [0.6, (P, c) => hatDown(P, freeHand(c))], [0.85, (P, c) => hatDown(P, freeHand(c))], [1, null]],
  { over: (P, u, c) => { c.hat = u > 0.3 && (u < 0.85 || c.mv?.hold || c.pose === 'beg') ? 1 : 0; } });
M.hat_on = keys([[0, null], [0.2, (P, c) => hatDown(P, freeHand(c)), 'o'], [0.55, (P, c) => brim(P, freeHand(c))], [0.7, (P, c) => brim(P, freeHand(c))], [1, null]],
  { over: (P, u, c) => { c.hat = u < 0.45 ? 1 : 0; } });
M.stretch = act(P => { P.arms(0.15, 0.97, 0.05); P.elbows(1, 0, 0); P.aims(-0.6, 0.8, 0, 0, 1, 0.3); P.grips(0.5); P.bend(-0.2); P.nod(-0.25); P.jaw(0.5); },
  (P, u, c, w) => { const k = sin(u * TAU) * w; P.lean(k * 0.18); P.nudge(L, k * 0.2, 0, 0).nudge(R, -k * 0.2, 0, 0); }, { face: 'yawn', faceW: 0.7, rise: 0.3, ease: 's' });
M.shush = hold((P, c) => { const s = freeHand(c), B = P.B; P.atMouth(s, 0, -B.palm / B.headR * 1.1, 0.2, -0.1, 1, -0.1, -1, 0, -0.4); P.elbow(s, 0.4, -1, 0.3); P.point(s); P.bend(0.08); P.nod(0.05); }, { face: 'sly', faceW: 0.5 });
M.thumbs_up = hold((P, c) => { const s = freeHand(c); P.mid(s, 0.8, -0.25, 0.6); low(P, s); P.blade(s, 0, 1, 0, -0.4, 0, 1); P.grip(s, 1, 1, -0.3); P.tilt(0.08 * s); }, { face: 'grin', ease: 'b', rise: 0.25 });
M.whisper = act((P, c) => { const s = freeHand(c); P.atMouth(s, 0.6, 0, 0.6, 0, 1, 0.3, -1, 0, 0); P.grip(s, 0.2); P.bend(0.18); P.lean(0.12 * s); P.turn(0.3 * s); },
  (P, u, c, w, t) => { if (!c.a.line) P.jaw(Math.abs(sin(t * 10)) * 0.2 * w); }, { face: 'sly', faceW: 0.5 });
M.whistle = hold((P, c) => { const s = freeHand(c); P.atMouth(s, 0.1, -0.2, 0.5); P.grip(s, 0.6, 0.2); P.nod(-0.1); P.bend(0.05); }, { face: 'blow' });
M.pat = act((P, c) => { const s = freeHand(c); P.arm(s, 0, -0.45, 0.75); low(P, s); palmDown(P, s); P.open(s); P.bend(0.15); P.nod(0.15); },
  (P, u, c, w, t) => P.nudge(freeHand(c), 0, Math.abs(sin(t * 9)) * 0.18 * w, 0));
M.knock = act((P, c) => { const s = freeHand(c); P.mid(s, 0.7, -0.05, 0.65); P.elbow(s, 0.4, -1, 0); P.aim(s, 0, 1, 0.3, -1, 0, 0); P.fist(s); P.bend(0.06); },
  (P, u, c, w, t) => { const s = freeHand(c), k = Math.abs(sin(t * 11)) * w; P.nudge(s, 0, 0, -k * 0.15); P.aim(s, 0, 1, 0.6 - k * 0.8, -1, 0, 0, w); });
M.present = keys([[0, null], [0.12, (P, c) => { const s = c.prop ? R : freeHand(c); P.mid(s, 0.2, -0.4, 0.3); low(P, s); K.lead(P, s, 0.2); }, 'o'],
  [0.35, (P, c) => present(P, c, 1), 'b'], [0.8, (P, c) => present(P, c, 0.95)], [1, null]], { face: 'smile', faceW: 0.7 });
function present(P, c, k) {
  if (c.prop) { P.mid(R, 0.5, -0.2, 0.7 * k); low(P, R); P.arm(L, 0.5, -0.4, 0.4); palmUp(P, L); P.open(L); low(P, L); }
  else { const s = c.flip ? L : R; P.arm(s, 0.7 * k, -0.25, 0.5); low(P, s); P.aim(s, 0.8, 0.1, 0.6, 0, 1, 0.2); P.open(s); K.lead(P, s, -0.2); P.turn(0.25 * s); P.bend(0.08); }
}
M.give = keys([[0, null], [0.4, (P, c) => { const s = heldHand(c); P.mid(s, 0.5, -0.35, 0.75); low(P, s); palmUp(P, s); P.grip(s, 0.4); P.bend(0.12); }, 'o'],
  [0.65, (P, c) => { const s = heldHand(c); P.mid(s, 0.5, -0.33, 0.78); low(P, s); palmUp(P, s); P.open(s); P.bend(0.12); }], [1, null]]);
M.take = keys([[0, null], [0.4, (P, c) => { const s = heldHand(c); P.mid(s, 0.5, -0.35, 0.78); low(P, s); P.aim(s, -0.2, 0, 1, -0.6, -0.8, 0); P.open(s); P.bend(0.12); }, 'o'],
  [0.55, (P, c) => { const s = heldHand(c); P.mid(s, 0.5, -0.35, 0.75); low(P, s); P.aim(s, -0.2, 0, 1, -0.6, -0.8, 0); P.grip(s, 0.8); P.bend(0.1); }],
  [0.85, (P, c) => { const s = heldHand(c); P.mid(s, 0.6, -0.45, 0.35); low(P, s); P.grip(s, 0.8); }], [1, null]]);

// ------------------------------------------------------------ food and drink
const sip = (k, tilt) => (P, c) => {
  const s = heldHand(c), B = P.B, r = Math.max(B.headR, B.palm);
  // The cup's mouth meets the lips; the hand sits below and in front.
  P.palmAt(s, s * r * 0.35, B.mouth.y - r * lerp(0.9, 0.1, tilt), B.mouth.z + r * lerp(1.1, 1.3, tilt) + B.armR * 0.5, -0.8, 0.2 + tilt * 0.6, 0.6 - tilt * 0.3, -0.8, 0, -0.5);
  P.blade(s, -0.1, 1 - tilt * 1.1, -tilt * 1.2 + 0.01, -0.8, 0.2 + tilt * 0.6, 0.6 - tilt * 0.3);
  P.v[K.armAt(s) + K.A.hw] = 1;
  P.elbow(s, 0.7, -1 + tilt, 0.2); P.grip(s, 0.75); P.nod(-0.1 - tilt * 0.35); P.bend(-0.06 * k - tilt * 0.06); P.look(0);
};
M.drink = keys([[0, null], [0.25, sip(1, 0.25), 'o'], [0.7, sip(1, 0.85)], [0.8, sip(1, 0.6)], [1, null]],
  { over: (P, u, c) => { c.tilt = env(u, 0.1, 0.95, 0.15); if (u > 0.3 && u < 0.75) { face(c, 'blow', 0.7); P.nod(sin(secs(u, c) * 14) * 0.02); } } });
const bite = (k) => (P, c) => { const s = heldHand(c); P.atMouth(s, 0.15, -0.15, lerp(1.6, 0.7, k), -0.4, 0.8, -0.4, -0.3, 0, -1); P.grip(s, 0.7); P.jaw(k * 0.7); P.nod(0.1 * k); P.bend(0.05); };
M.eat = keys([[0, null], [0.25, bite(1), 'o'], [0.33, bite(0.8)], [0.45, bite(0.1)], [0.6, bite(1)], [0.68, bite(0.8)], [0.82, bite(0.1)], [1, null]],
  { over: (P, u, c) => { if ((u > 0.4 && u < 0.55) || u > 0.72) { P.jaw(Math.abs(sin(secs(u, c) * 12)) * 0.3); face(c, 'smile', 0.5); } } });
M.toast = keys([[0, null], [0.15, (P, c) => { const s = heldHand(c); P.mid(s, 0.7, -0.5, 0.35); low(P, s); cup(P, s); }],
  [0.35, (P, c) => { const s = heldHand(c); P.arm(s, 0.25, 0.4, 0.6); P.elbow(s, 0.8, -1, 0); cup(P, s); P.bend(-0.08); P.nod(-0.1); }, 'b'],
  [0.75, (P, c) => { const s = heldHand(c); P.arm(s, 0.25, 0.35, 0.65); P.elbow(s, 0.8, -1, 0); cup(P, s); P.bend(-0.06); P.nod(-0.08); }], [1, null]], { face: 'grin' });

// ------------------------------------------------------------ magic and weapons
const wand = (P, o, u, f, fo = 0, fu = -0.5, ff = 1) => P.wield(R, o, u, f, fo, fu, ff).grip(R, 0.85);
M.cast = keys([[0, null],
  [0.2, P => { P.arm(R, 0.5, 0.3, 0.2); P.elbow(R, 1, -0.5, 0); wand(P, 0.5, 1, -0.2, 0, 0.3, 1); P.twist(-0.3); P.bend(-0.1); P.arm(L, 0.4, -0.4, 0.4); P.open(L); }, 'o'],
  ['w', P => { P.arm(R, 0.1, 0.7, 0.1); P.elbow(R, 1, -0.3, 0); wand(P, -0.3, 1, -0.5, 0, 0.5, 1); P.twist(-0.35); P.bend(-0.12); P.arm(L, 0.3, -0.3, 0.5); P.open(L); }],
  ['h', P => { P.arm(R, -0.15, 0, 0.97); P.elbow(R, 0.6, -1, 0); wand(P, -0.1, 0.05, 1, 0, -0.8, 0.6); P.twist(0.3); P.bend(0.12); P.arm(L, 0.5, -0.5, -0.3); P.open(L); }, 'whip'],
  ['f', P => { P.arm(R, -0.1, 0.1, 0.93); P.elbow(R, 0.6, -1, 0); wand(P, -0.1, 0.2, 1, 0, -0.8, 0.6); P.twist(0.25); P.bend(0.08); P.arm(L, 0.5, -0.5, -0.2); P.open(L); }, 'o'], [1, null]], { strike: true, face: 'focus' });
M.flick = strike((P, c) => { const s = heldHand(c); P.arm(s, 0.3, 0.15, 0.4); P.elbow(s, 0.8, -0.8, 0); P.wield(s, 0.3, 1, -0.5, 0, 0.5, 1); P.grip(s, 0.8, 0.3); },
  (P, c) => { const s = heldHand(c); P.arm(s, 0.1, -0.15, 0.85); P.elbow(s, 0.6, -1, 0); P.wield(s, -0.1, -0.1, 1, 0, -0.9, 0.4); P.grip(s, 0.8, 0); K.lead(P, s, 0.15); }, null, { face: 'smirk', faceW: 0.6 });
const hilt = P => { const B = P.B; P.hand(R, B.wide * 0.9, B.hip.y + B.torso * 0.15, B.front * 0.6 + B.armR); P.elbow(R, 0.5, -0.5, 0.8); P.blade(R, -0.6, -0.6, -0.5, -0.5, 0.3, 0.8); P.fist(R); P.twist(0.3); };
const drawn = P => { P.arm(R, 0.4, 0.2, 0.6); P.elbow(R, 0.8, -0.8, 0); P.blade(R, 0.3, 1, 0.3, 0, -0.3, 1); P.fist(R); P.twist(-0.2); };
M.draw = keys([[0, null], [0.35, hilt, 'o'], [0.7, drawn, 'snap'], [1, null]]);
M.sheathe = keys([[0, null], [0.25, drawn, 'o'], [0.7, hilt], [1, null]]);
M.bow_fire = keys([[0, P => bowAim(P)], ['h', P => bowAim(P)], ['h+.15', P => { bowAim(P); P.nudge(R, 0.5, 0.05, -0.1); P.open(R); P.nudge(L, -0.05, -0.05, 0); }, 'snap'], [1, null]], { strike: true });
M.crossbow_fire = keys([[0, P => xbowAim(P)], ['h', P => xbowAim(P)], ['h+.2', P => xbowAim(P, 1), 'snap'], [1, P => xbowAim(P)]], { strike: true });

export default M;
