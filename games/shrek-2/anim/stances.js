// Looping poses for bipeds.
// walk: gait used when moving. upper: keep this pose's arms while walking. lock: legs stay put under one-shots.
// free: open to fidgets, props and full gestures. talk: share of gesturing allowed.
import { loop } from './clip.js';
import { ANIM as T } from './tuning.js';
import { Pose, ease, seg, env, frac } from './pose.js';
import { mix, legAt } from './body.js';
import { L, R, breathe, sway, palmDown, palmFwd, lowElbows, outElbows, crossed, clasped, behind, guardUp, vee, onKnees, together, seated, lap, floorSit, supine, prone, kneel, squat, sprawl, astride, clamp, lerp, sin, cos, nz, TAU, C } from './shapes.js';
import { GESTURES } from './talk.js';
import { chatter } from './act.js';
import { gripOf } from './hold.js';
import { slide, grasp } from './pairs.js';
import { clip, layer, play, MASK } from './motion.js';

const S = {};
const def = (names, fn, o) => { for (const n of names.split(' ')) S[n] = loop(fn, o); };
const STAND = { walk: 'walk', free: true, props: true, bear: true };
const UPPER = { walk: 'walk', upper: true };
const SEAT = { lock: true, slow: true, talk: 0.8 };

// ------------------------------------------------------------ idles
const IDLES = {
  plain(P) {},
  heavy(P) { P.hangs(0.06, 0.05); P.grips(0.45); },
  easy(P, t, c) { P.shift(0.03, 0, 0); P.pelvis(0, 0, -0.04); },
  poised(P) { P.hangs(0.06, 0); P.feet(-0.01, 0, 0); P.foot(R, 0, 0, 0.06); },
  swagger(P) { P.akimbo(L); P.shift(0.04, 0, 0); P.pelvis(0, 0.1, -0.06); P.foot(R, 0.08, 0, 0.12); P.twist(-0.1); },
  preen(P) { P.akimbo(R); P.foot(L, 0.1, 0, 0.1); P.shrug(-0.03); P.hunch(-0.08); },
  prim(P) { clasped(P, -0.55, 0.15); },
  regal(P) { clasped(P, -0.6, 0.1); },
  fussy(P) { clasped(P, -0.55, 0.14); P.belly(L, 0.35, 0.4); P.belly(R, 0.35, 0.42); P.aims(-1, 0, 0.3, 0, 0, -1); },
  perky(P) { P.hangs(0.05, 0.1); P.opens(); },
  loose(P) { P.hangs(0.1, 0.1); P.tilt(0.08); },
  slouch(P) { P.hangs(0.12, 0); P.hunch(0.12); P.drop(0.04); },
  attention(P) { behind(P); P.feet(0.14, 0, 0); },
};
export function idle(P, t, c) {
  const st = c.st;
  P.feet(st.wide, 0, 0); P.hangs(0, st.out); P.spine(st.stoop); P.head(st.chin);
  (IDLES[st.idle] || IDLES.plain)(P, t, c);
  if (c.prop || c.propL) { if (st.idle !== 'swagger' && st.idle !== 'preen') P.hangs(0, st.out); else P.hang(c.prop ? R : L, 0, st.out); }
  const life = clip(idleClip(c));
  if (life) {
    // Captured shifts of weight and small movements under the character's own stance.
    const loose = LOOSE.has(st.idle) && !c.prop && !c.propL;
    if (loose && st.idle === 'plain') play(P, life, t, 0.55, PLAIN);
    breathe(P, t, c, 0.6);
    IDLE_L.arms = loose ? 0.6 : 0.2; IDLE_L.upper = false;
    layer(P, life, t, T.idleLife * (1 - st.stiff * 0.5), IDLE_L);
    P.v[C.hy] = Math.min(P.v[C.hy], 0.01 * P.B.leg);
  } else sway(P, t, c);
  if (st.idle === 'perky') P.shift(0, Math.abs(sin(t * 2.2)) * 0.02, 0);
}
const LOOSE = new Set(['plain', 'heavy', 'easy', 'poised', 'perky', 'loose', 'slouch']);
const PLAIN = { mask: MASK.upper, neck: 0.5 }, IDLE_L = { neck: 0.6, lim: 0.25, cap: 0.25 };
const IDLE_OF = { ogre: 'idle_heavy', brute: 'idle_heavy', giant: 'idle_heavy', heavy: 'idle_heavy', king: 'idle_fussy', cookie: 'idle_lively', pig: 'idle_lively', mouse: 'idle_lively', small: 'idle_lively', puppet: 'idle_lively' };
const idleClip = c => IDLE_OF[c.st.name] || `idle_${c.st.fem ? 'f' : 'm'}${1 + (c.v % 3)}`;
const sexed = (n, c) => (c.st.fem && clip(n + '_f')) || clip(n);
// Movement from a captured loop over an authored pose.
export function live(P, t, c, name, w = 1, arms = 0.3, upper = false) {
  const k = sexed(name, c); if (!k) return false;
  LIVE.arms = arms; LIVE.upper = upper; layer(P, k, t, w, LIVE); return true;
}
const LIVE = { neck: 0.7, lim: 0.5, cap: 0.4 };

export const FIDGETS = {
  look(P, u, c) { P.turn(sin(u * TAU) * 0.7 * c.fs); P.look(0.2); },
  shift(P, u, c) { P.shift(0.06 * c.fs, -0.02, 0); P.lean(-0.05 * c.fs); P.tilt(0.06 * c.fs); },
  scratch(P, u, c) { const s = c.fs; P.face(s, 1.3, 1.2 + sin(u * 40) * 0.08, -0.9); P.elbow(s, 1, 0.2, 0.3); P.aim(s, -0.5, 0.8, -0.2, -1, -0.3, 0).grip(s, 0.5); P.tilt(-0.12 * s); },
  belly(P, u, c) { P.belly(c.fs, 0.4, 0.35).nudge(c.fs, 0.2, 0, 0.05 + Math.abs(sin(u * 18)) * 0.06); P.aim(c.fs, -1, 0, 0.2, 0, 0, -1); P.elbow(c.fs, 1, -0.3, -0.3); P.nod(0.15); },
  stretch(P, u) { P.arms(0.3, 0.9, 0); P.bend(-0.15); P.nod(-0.2); P.fists(); },
  hair(P, u, c) { const s = c.fs; P.face(s, 0.9, 1.5, 0.2 - u * 1.4); P.elbow(s, 1, 0.3, 0.5); P.aim(s, -0.3, 0.6, -0.8, -0.5, -1, 0); P.turn(0.2 * s); },
  clasp(P) { clasped(P); },
  hips(P) { P.akimbo(L).akimbo(R); },
  hat(P, u, c) { P.face(R, 0.8, 1.3, 0.5); P.elbow(R, 1, -0.3, 0.3); P.aim(R, -0.3, 1, -0.3, 0, 0, -1).grip(R, 0.6); P.nod(0.12); },
  claws(P, u, c) { P.mid(R, 0.5, -0.25, 0.45); P.aim(R, -0.3, 1, 0.2, 0, 0, -1).grip(R, 0.6); P.nod(0.2); P.turn(-0.25); },
  nails(P, u, c) { FIDGETS.claws(P, u, c); },
  fuss(P, u) { GESTURES.fret(P, 1, 0, u * 3); },
  hop(P, u) { const h = Math.abs(sin(u * TAU * 1.5)); P.shift(0, h * 0.15, 0); P.step(L, 0, h * 0.15, 0).step(R, 0, h * 0.15, 0); },
  yawn(P) { P.face(R, 0.3, -0.6, 0.6); P.aim(R, -0.3, 1, 0, 0, 0, -1); P.nod(-0.2); P.jaw(0.8); },
  sniff(P, u) { P.nod(-0.2 + sin(u * 30) * 0.04); P.bend(0.1); },
  face(P, u, c) { FIDGETS.scratch(P, u, c); },
  dust(P, u, c) { FIDGETS.belly(P, u, c); },
  shake(P, u) { P.hangs(sin(u * 50) * 0.08, 0.15); },
  knuckles(P) { together(P, -0.4, 0.3, 0.2); P.fists(); outElbows(P); },
};

export function air(P, t, c, vy) {
  const up = clamp(vy / 5, -1, 1);
  P.leg(L, lerp(0.5, 1.0, up * 0.5 + 0.5), 0.1, lerp(0.5, 1.3, up * 0.5 + 0.5), 0.5).leg(R, lerp(0.1, -0.2, up * 0.5 + 0.5), 0.1, lerp(0.4, 0.7, up * 0.5 + 0.5), 0.6);
  P.arms(0.5, lerp(0.3, -0.2, up * 0.5 + 0.5), 0.2); P.elbows(0.5, -0.5, -0.5); P.spine(0.1 * up); P.grips(0.4);
}

def('idle', idle, STAND);
def('idle_nervous', (P, t, c) => { idle(P, t, c); GESTURES.fret(P, 1, 0, t); if (live(P, t, c, 'idle_nervous', 1.3, 0.5)) { P.shrug(0.15); return; } P.turn(sin(t * 1.3) * 0.5 * (sin(t * 0.4) > 0 ? 1 : 0.3)); P.shift(sin(t * 2) * 0.03, 0, 0); P.shrug(0.15); }, { ...STAND, free: false, talk: 0.6, face: 'fear', faceW: 0.4 });
def('idle_proud', (P, t, c) => { P.feet(0.14, 0, 0); P.spine(-0.1); P.head(-0.12); P.hunch(-0.1); P.akimbo(L).akimbo(R); if (!live(P, t, c, 'idle_m2', 0.8, 0.1)) sway(P, t, c, 0.6); }, { walk: 'strut', props: true, bear: true, talk: 0.7 });
def('idle_sad', (P, t, c) => { P.spine(0.2); P.head(0.35); P.hunch(0.15); P.shrug(-0.05); P.hangs(0.15, -0.03); P.drop(0.04); if (!live(P, t, c, 'idle_sad', 1.5, 0.6)) sway(P, t, c, 0.7); P.look(0.5); }, { walk: 'sad', upper: true, talk: 0.4, props: true, face: 'sad', faceW: 0.6 });
def('idle_bored', (P, t, c) => { P.shift(0.07, -0.03, 0); P.pelvis(0, 0, -0.08); P.spine(0.1, 0, -0.06); P.head(0.1, 0.2 * sin(t * 0.3), 0.15); P.foot(R, 0.1, 0, 0.15); P.akimbo(L); P.hang(R, 0.05); breathe(P, t, c); live(P, t, c, 'idle_bored', 1.2, 0.15); }, { walk: 'walk', talk: 0.6, props: true, face: 'bored', faceW: 0.6 });

// ------------------------------------------------------------ gaits on the spot
for (const g of ['walk', 'jog', 'run', 'sprint', 'strut', 'skip', 'limp']) def(g, idle, { gait: g, props: true, talk: 0.5 });
const sneakArms = (P, t) => { P.mids(0.9, -0.35 + sin(t * 3) * 0.03, 0.4); P.elbows(0.8, -0.5, -0.3); P.aims(0, -0.5, 1, 0, -1, -0.3); P.grips(0.4); };
def('sneak', (P, t, c) => { sneakArms(P, t); P.head(-0.05); }, { gait: 'sneak', upper: true });
def('tiptoe', (P, t, c) => { P.arms(0.35, -0.25, 0.35); outElbows(P); P.aims(0.2, -0.8, 0.6, 0, -0.5, -1); P.grips(0.5); P.shrug(0.15); }, { gait: 'tiptoe', upper: true });
def('crouch_walk', (P, t, c) => { sneakArms(P, t); }, { gait: 'crouch_walk', upper: true });
def('crouch', (P, t, c) => { squat(P, 0.42); P.foot(L, 0.14, 0, 0.15).foot(R, 0.14, 0, -0.15); P.knees(0.4, 0, 1); onKnees(P); P.head(-0.1); breathe(P, t, c); }, { walk: 'crouch_walk', upper: true, talk: 0.5, props: false });

// ------------------------------------------------------------ off the ground
def('fall', (P, t) => { const w = sin(t * 14); P.leg(L, 0.5 + w * 0.3, 0.2, 0.8).leg(R, 0.3 - w * 0.3, 0.2, 0.9); P.arm(L, 0.6, 0.5 + w * 0.2, 0.1).arm(R, 0.6, 0.5 - w * 0.2, 0.1); P.opens(); P.spine(-0.1); }, { lock: true, face: 'fear' });
const hover = (P, t, c, k = 1) => {
  const b = sin(t * 2.2);
  P.shift(0, 0.04 + b * 0.03 * k, 0);
  P.leg(L, 0.12 + b * 0.04, 0.04, 0.25, 0.9).leg(R, 0.3 - b * 0.04, 0.06, 0.6, 0.9);
};
def('hover', (P, t, c) => {
  hover(P, t, c); const b = sin(t * 2.2 + 1);
  P.arms(0.4 + P.B.hangOut * 0.5, -0.62 + b * 0.04, 0.22); P.elbows(0.6, 0, -1); P.aims(0.5, -0.6, 0.4, 0.2, -1, 0.2); P.grips(0.2);
  P.spine(-0.03); P.tilt(sin(t * 0.7) * 0.05);
  if (c.pair?.kind === 'hands') holdHands(P, c);
}, { lock: true, talk: 0.9, props: true, bear: true });
def('fly', (P, t, c) => {
  const k = clamp(c.speed / (P.B.H * 2), 0.3, 1);
  hover(P, t, c); P.rot(0.55 * k); P.leg(L, -0.1, 0.08, 0.3, 1).leg(R, 0.1, 0.08, 0.7, 1);
  P.arm(R, 0.1, 0.75, 0.5).arm(L, 0.45, -0.7, -0.3); P.head(-0.5 * k); P.spine(-0.15);
}, { lock: true, talk: 0.3 });
def('swim', (P, t) => {
  const B = P.B, a = t * 5; P.hips(0, B.hip.y * 0.6, 0); P.rot(1.35, 0, sin(a) * 0.3);
  for (const s of [L, R]) { const p = a + (s > 0 ? 0 : Math.PI); P.arm(s, 0.25, cos(p) * 0.9, sin(p) * 0.7 + 0.1); P.elbow(s, 1, 0, -0.5); P.leg(s, sin(a * 2 * 1 + s) * 0.2, 0.08, 0.2, 1); }
  P.head(-0.8); P.look(0); P.opens();
}, { lock: true });
def('tread', (P, t) => { const a = t * 4; P.leg(L, 0.6 + sin(a) * 0.3, 0.2, 1).leg(R, 0.6 - sin(a) * 0.3, 0.2, 1); P.arms(0.7, -0.35, 0.3 + sin(a) * 0.25); P.aims(1, 0, 0.5, 0, -1, 0); P.opens(); P.shift(0, sin(a) * 0.03, 0); }, { lock: true, talk: 0.3 });

// Hanging by the hands from a point above.
function dangle(P, t, k = 1) {
  const w = sin(t * 1.8) * k;
  P.leg(L, 0.1 + w * 0.12, 0.06, 0.25, 0.8).leg(R, 0.15 - w * 0.12, 0.06, 0.4, 0.8);
  P.rot(0, 0, w * 0.03);
}
def('hang', (P, t, c) => {
  dangle(P, t);
  if (c.B.id === 'pinocchio') { // a marionette on strings
    const w = sin(t * 2.4);
    P.arms(0.45, -0.35 + w * 0.05, 0.25); P.elbows(0.6, 1, 0); P.aims(0.2, -1, 0.2, -0.5, 0, -1); P.grips(0.3);
    P.leg(L, 0.35 + w * 0.08, 0.1, 0.6, 0.8).leg(R, 0.25 - w * 0.08, 0.1, 0.5, 0.8); P.rot(0); P.shrug(0.1);
    // An arm held out level for someone small to stand on.
    if (c.a.data?.perch) { P.arm(R, 0.95, 0, 0.05).elbow(R, 0, 0, -1).aim(R, 1, 0, 0, 0, -1, 0); P.look(0.5); }
    return;
  }
  if (c.a.mount?.on?.char && c.B.id === 'puss') { // held up by the scruff
    P.arms(0.3, -0.6, 0.35); P.aims(0, -1, 0.3, 0, 0, -1); P.shrug(0.25); P.leg(L, 0.5, 0.15, 1).leg(R, 0.4, 0.15, 1.1); return;
  }
  P.arms(0.05, 0.97, 0.08); P.elbows(1, 0, 0); P.fists(); P.shrug(0.2); P.head(-0.1);
}, { lock: true, talk: 0 });
def('zipline', (P, t, c) => {
  const w = sin(t * 5);
  P.mids(0.25, 0.95, -0.05); P.elbows(1, 0, 0.2); P.fists(); P.shrug(0.2);
  P.rot(-0.2 + w * 0.03); P.leg(L, 0.7, 0.1, 0.9, 0.4).leg(R, 0.45, 0.1, 1.1, 0.4); P.head(0.1);
}, { lock: true, face: 'grin', faceW: 0.6 });
def('swing', (P, t) => { const w = sin(t * TAU / 1.4); P.arms(0.1, 0.97, 0.1); P.fists(); P.rot(-w * 0.5); P.legs(0.3 + w * 0.5, 0.08, 0.5 - w * 0.3); }, { lock: true });
const climbRate = c => (c.speed > 0.05 || c.life.raw > 0.1 || Math.abs(c.life.vy) > 0.1 ? 1 : 0.08);
def('climb', (P, t, c) => {
  const a = t * TAU / 1.2 * (c.a.data?.climb < 0 ? -1 : 1);
  for (const s of [L, R]) { const w = sin(a) * s; P.arm(s, 0.25, 0.45 + w * 0.35, 0.45); P.elbow(s, 1, -0.6, -0.2); P.fist(s); P.leg(s, 0.75 - w * 0.4, 0.25, 1.3 - w * 0.5, 0.1); }
  P.spine(0.05, sin(a) * 0.1, sin(a) * 0.05); P.head(-0.3);
}, { lock: true, rate: climbRate });
def('shimmy', (P, t) => { const w = sin(t * 5); P.arm(L, 0.3 + w * 0.2, 0.95, 0.15).arm(R, 0.3 + w * 0.2, 0.95, 0.15); P.fists(); P.elbows(1, 0, 0); dangle(P, t * 2); }, { lock: true });
def('balance', (P, t) => { const w = sin(t * 3.5), w2 = sin(t * 2.3); P.arm(L, 0.95, w * 0.3, 0.1).arm(R, 0.95, -w * 0.3, 0.1); P.opens(); P.spine(0.1, 0, w * 0.12); P.shift(w2 * 0.05, -0.08, 0); P.foot(L, -0.08, 0, 0.2).foot(R, -0.08, 0, -0.2); }, { walk: 'walk', upper: true, face: 'focus', faceW: 0.6 });

// ------------------------------------------------------------ conversation
// Cross-fade between successive variations of a pose.
let ALT;
function vary(P, t, every, fn, fade = 0.35) {
  const n = Math.floor(t / every), w = (t - n * every) / fade, i = n + 6000;
  if (w >= 1) return fn(P, i);
  ALT ||= new Pose(P.B); ALT.B = P.B; ALT.copy(P);
  fn(ALT, i - 1); fn(P, i); mix(P.v, ALT.v, P.v, ease(w));
}
const babble = t => Math.max(0, sin(t * 11) * sin(t * 3.1) + sin(t * 17) * 0.2) * 0.4;
const talker = (fam, set, rate, extra) => (P, t, c) => {
  idle(P, t, c); const b = Math.max(0, sin(t * 7)) * 0.8;
  if (c.a.line && c.me.act && T.on.talk) { extra?.(P, t, c); return; }   // a real line is performed by act.js
  if (!chatter(P, t, c, fam, Math.max(1.3, rate * 1.2))) { vary(P, t, rate, (Q, i) => GESTURES[set[i % set.length]](Q, i % 3 === 2 ? L : R, b, t, ease(frac(t / rate) / 0.3))); P.nod(b * 0.05); }
  P.jaw(c.a.line ? 0 : babble(t)); extra?.(P, t, c);
};
const TALK = { walk: 'walk', talk: 1, props: false };
def('talk', talker('calm', ['offer', 'explain', 'open', 'offer'], 1.6), TALK);
def('talk_calm', talker('warm', ['offer', 'self', 'rest'], 2.2), TALK);
def('talk_excited', talker('bright', ['wide', 'open', 'raise'], 1, (P, t) => P.shift(0, Math.abs(sin(t * 6)) * 0.04, 0)), { ...TALK, face: 'grin', faceW: 0.7 });
def('talk_angry', talker('angry', ['point', 'fist', 'chop'], 1, P => P.bend(0.1)), { ...TALK, face: 'angry', faceW: 0.8 });
def('talk_explain', talker('urgent', ['explain', 'count', 'chop', 'open'], 1.5), TALK);
def('listen', (P, t, c) => { idle(P, t, c); if (!c.life.listen) P.nod(Math.max(0, sin(t * 2.5)) * 0.08 * (sin(t * 0.8) > 0.3 ? 1 : 0)); P.tilt(0.06); }, { ...STAND, free: false, talk: 1, listen: true });
def('arms_crossed', (P, t, c) => { P.feet(0.1, 0, 0); crossed(P); P.spine(-0.05); P.head(-0.05); if (!live(P, t, c, idleClip(c), 1, 0)) sway(P, t, c, 0.6); }, { ...UPPER, talk: 0, bear: true });
def('hands_hips', (P, t, c) => { P.feet(0.12, 0, 0); P.akimbo(L).akimbo(R); P.spine(-0.05); if (!live(P, t, c, idleClip(c), 1, 0)) sway(P, t, c, 0.6); }, { ...UPPER, talk: 0.5 });
// A stroke down the cheek, alternating sides.
export const shaveAt = c => { const u = c.mv ? c.u : frac(c.t / 0.9), n = c.mv ? c.n || 0 : Math.floor(c.t / 0.9); return { s: n % 3 === 1 ? L : R, chin: n % 3 === 2, k: ease(seg(u, 0.15, 0.7)) }; };
def('think', (P, t, c) => {
  if (c.a.data?.shave) { const { s, chin, k } = shaveAt(c); P.atMouth(s, chin ? 0.1 : 0.9, lerp(0.6, -0.5, k), chin ? 0.4 : 0.1, -0.6, 0.6, -0.5, -1, 0, -0.5); P.grip(s, 0.8); P.elbow(s, 0.8, -0.8, 0.2); P.akimbo(-s); P.head(-0.15, -s * 0.3, -s * 0.15); P.look(0); return; }
  GESTURES.chin(P, R, 0, t); P.mid(L, -0.3, -0.5, 0.2); P.elbow(L, 0.6, -0.6, 0.3); P.aim(L, -1, 0, 0, 0, 1, 0); P.head(-0.1, 0.2, 0.1); P.look(0.2); sway(P, t, c, 0.5); }, { ...UPPER, face: 'focus', faceW: 0.5 });
def('lean', (P, t, c) => { P.shift(0.12, -0.03, 0); P.rot(0, 0, 0.1); P.foot(R, -0.15, 0, 0.1); crossed(P); P.spine(0, 0, -0.05); breathe(P, t, c); }, { talk: 0.4, walk: 'walk' });
def('read', (P, t, c) => {
  P.mids(0.55, -0.42, 0.42); lowElbows(P); P.aims(-0.5, 0.5, 0.7, -0.4, 0.6, -0.7); P.grips(0.4);
  P.spine(0.08); P.head(0.35, sin(t * 1.5) * 0.08, 0); P.look(0.3); breathe(P, t, c);
}, { ...UPPER, face: 'focus', faceW: 0.4 });

// ------------------------------------------------------------ sitting
const sitAlt = (c, a) => (!a.mount && (a.data?.seat ?? 1) < c.B.leg * 0.3 ? 'sit_floor' : null);
function chair(P, t, c, o, life = 'listen_seat') {
  seated(P, c.seat, c.mounted ? { dangle: false, floor: -P.B.legs[0].l2 * 0.9, ...o } : o); lap(P); breathe(P, t, c, 0.8);
  c.seatLife = life;
}
// Captured shifts of a seated body, added after the pose is set.
const settle = (P, t, c, w = 0.8, arms = 0.12) => { if (c.seatLife && !c.life.listen) live(P, t, c, c.seatLife === 'listen_seat' && c.v % 2 ? 'listen_seat2' : c.seatLife, w, arms, true); };
def('sit', (P, t, c) => { chair(P, t, c); P.spine(0.04 + c.st.stoop * 0.5); settle(P, t, c); }, { ...SEAT, alt: sitAlt });
def('sit_talk', (P, t, c) => { chair(P, t, c); if (c.a.line && c.me.act && T.on.talk) return; if (!chatter(P, t, c, 'calm', 2)) talkArms(P, t); P.jaw(c.a.line ? 0 : babble(t)); }, { ...SEAT, talk: 1 });
function talkArms(P, t) { vary(P, t, 1.7, (Q, i) => GESTURES[['offer', 'explain', 'open'][i % 3]](Q, R, Math.max(0, sin(t * 7)), t)); }
const table = (P, c, k = 0) => { P.mids(0.85, -0.5, 0.42 + k); P.elbows(0.7, -0.6, -0.2); P.aims(-0.3, 0, 1, 0, -1, 0); P.grips(0.35); };
def('sit_table', (P, t, c) => { chair(P, t, c, undefined, 'listen_table'); table(P, c); P.spine(0.1); settle(P, t, c, 0.7, 0.1); }, SEAT);
def('sit_eat', (P, t, c) => { chair(P, t, c); table(P, c); const u = frac(t / 3), k = env(u, 0.2, 0.7, 0.2); if (k > 0) { P.face(R, 0.3, lerp(-2.5, -0.5, k), lerp(1.8, 0.7, k)); P.aim(R, -0.3, 0.6, 0.6, -0.5, 0.3, -1); P.grip(R, 0.7); } P.spine(0.15); P.jaw(u > 0.5 ? Math.abs(sin(t * 10)) * 0.3 : k * 0.5); }, { ...SEAT, talk: 0.3 });
def('sit_slump', (P, t, c) => { chair(P, t, c, { fwd: 0.15, spread: 0.18 }); P.rot(-0.18); P.spine(0.3); P.head(0.25); P.hunch(0.15); P.shrug(-0.05); P.arms(0.15, -0.8, 0.4); settle(P, t, c, 0.5); }, { ...SEAT, props: true, talk: 0.6 });
def('sit_throne', (P, t, c) => { chair(P, t, c, { spread: 0.14 }); P.arms(0.3, -0.55, 0.4); P.elbows(0.6, -0.3, -1); P.aims(0, -0.2, 1, 0, -1, 0); P.spine(-0.06); P.head(-0.06); settle(P, t, c, 0.5, 0.05); }, { ...SEAT, talk: 0.7 });
def('sit_drive', (P, t, c) => { chair(P, t, c, { fwd: 0.1 }); const j = sin(t * 9) * 0.015 * clamp(c.speed / 4); P.mids(0.6, -0.42 + j, 0.55); lowElbows(P); P.aims(0, 0, 1, -1, 0, 0); P.fists(); P.spine(0.12); P.v[C.hy] += j * P.B.leg; }, { ...SEAT, talk: 0.3 });
def('sit_floor', (P, t, c) => {
  floorSit(P, c.mounted ? 0 : c.seat); P.spine(0.15);
  P.arms(0.25, -0.8, -0.25); P.elbows(0.3, 0, -1); P.aims(0.3, -0.3, -1, 0, -1, 0); P.opens();
  if (c.B.stout > 0.4 || c.st.lead === 0) { P.rot(-0.05); P.spine(0.2); onKnees(P); P.arms(0, -0.6, 0.6); }
  breathe(P, t, c);
}, { ...SEAT, floor: true });

// ------------------------------------------------------------ riding
function reins(P, k = 0) { P.mids(0.55, -0.55 + k, 0.5); P.elbows(0.5, -0.6, -0.6); P.aims(0, 0, 1, -1, 0, 0); P.fists(); }
def('ride', (P, t, c) => {
  astride(P, c.mountW); reins(P, sin(t * 8) * 0.02 * clamp(c.speed / 3));
  if (c.a.mount?.seat === 'saddle2') { P.mids(1.1, -0.45, 0.55); P.aims(-0.5, 0, 1, -1, 0, 0); }
  P.spine(0.05 + clamp(c.speed / 10) * 0.15); breathe(P, t, c);
}, { lock: true, talk: 0.7, props: false });
def('ride_gallop', (P, t, c) => {
  astride(P, c.mountW); const w = sin(t * TAU / 0.5);
  P.v[C.hy] += (0.06 + w * 0.05) * P.B.leg; P.rot(0.25); P.spine(0.25 - w * 0.06); reins(P, w * 0.05); P.nudge(L, 0, 0, 0.15).nudge(R, 0, 0, 0.15); P.head(-0.25);
}, { lock: true, talk: 0.3 });
def('ride_shoulder', (P, t, c) => {
  const B = P.B, on = c.a.mount?.on, big = on && on.height > c.a.height * 5;
  if (big && on.height > c.a.height * 20) { // small enough to stand on the shoulder
    P.feet(0.15, 0, 0); P.drop(0.08); P.arms(0.5, -0.5, 0.2); P.spine(0.1); breathe(P, t, c);
  } else if (big || c.a.mount?.seat === 'head') { // perched on something broad: sit with legs over the edge
    seated(P, 0, { dangle: true, back: 0.05, spread: 0.15 });
    const w = sin(t * 3) * 0.06; P.step(L, 0, 0, w).step(R, 0, 0, -w);
    P.arm(L, 0.35, -0.8, 0.1).arm(R, 0.35, -0.8, 0.1); P.aims(0.3, -0.5, 0.5, 0, -1, 0); P.spine(0.1 + clamp(c.speed / 10) * 0.1);
  } else {
    seated(P, 0, { dangle: true, back: 0, spread: 0.2 });
    const inner = c.a.mount?.seat === 'shoulder_r' ? L : R;
    P.arm(inner, 0.6, -0.3, 0.1); palmDown(P, inner); lap(P); P.arm(inner, 0.55, -0.45, 0.15); P.spine(0.08);
  }
  breathe(P, t, c);
}, { lock: true, talk: 0.9 });

// ------------------------------------------------------------ lying and kneeling
const LIE = { lock: true, slow: true, down: true, floor: true };
def('lie', (P, t, c) => {
  supine(P, c.seat); breathe(P, t, c);
  if (c.st.float || c.B.id === 'godmother') { // lounging on one elbow
    P.rot(-1.25, 0, 0.5); P.spine(0.35, 0, 0.2); P.arm(R, 0.5, -0.5, -0.3); P.face(L, 1, 0.8, -0.6); P.leg(L, 0.5, 0.1, 0.9).leg(R, 0.1, 0.1, 0.2); P.head(0.2, -0.4, 0); P.look(0.6);
  } else { P.belly(L, 0.4, 0.4); P.belly(R, 0.4, 0.45); P.elbows(1, 0, -0.3); P.aims(-1, 0, 0, 0, 0, -1); P.look(0.4); }
}, LIE);
def('sleep', (P, t, c) => { supine(P, c.seat); breathe(P, t * 0.7, c, 1.5); P.belly(L, 0.4, 0.45); P.elbow(L, 1, 0, -0.3); P.aim(L, -1, 0, 0, 0, 0, -1); P.arm(R, 0.35, -0.8, -0.1); P.head(0.12, 0.35, 0); P.jaw(0.1 + sin(t * 1.2) * 0.08); }, { ...LIE, face: 'sleep', faceW: 1 });
def('lie_front', (P, t, c) => { prone(P, c.seat); P.arms(0.2, 0.5, 0.45); P.spine(-0.3); P.head(-0.6); breathe(P, t, c); }, { ...LIE, front: true });
def('knocked_out', (P, t, c) => { sprawl(P); breathe(P, t, c); }, { ...LIE, face: 'sleep', faceW: 1 });
def('kneel', (P, t, c) => { kneel(P); P.spine(0.12); P.arm(L, -0.05, -0.7, 0.5); palmDown(P, L); P.hang(R, 0.1, 0.05); P.head(0.05); breathe(P, t, c); }, { lock: true, slow: true, talk: 0.7, props: true });
def('cower', (P, t, c) => { const w = sin(t * 40) * 0.01; squat(P, 0.5); P.spine(0.5, w * 3, 0); P.head(0.2); P.atMouth(L, 1.0, 0.8, 1.0, -0.3, 1, 0, 0, 0, 1).atMouth(R, 1.0, 0.8 + w * 5, 1.0, -0.3, 1, 0, 0, 0, 1); P.opens(); P.shrug(0.25); P.look(0.4); }, { lock: true, face: 'fear' });
def('beg', (P, t, c) => { together(P, -0.22 + sin(t * 5) * 0.02, 0.35, 0.12); P.aims(0, 1, 0.3, -1, 0, 0); P.spine(0.08); P.head(-0.18, 0, 0.12); P.drop(0.06); P.shrug(0.1); breathe(P, t, c); }, { ...UPPER, face: 'pleading' });
def('cry', (P, t, c) => { const w = Math.max(0, sin(t * 9)) * (0.5 + 0.5 * sin(t * 1.3)); P.atMouth(L, 0.7, 0.5, 0.3, -0.3, 1, -0.1).atMouth(R, 0.7, 0.5, 0.3, -0.3, 1, -0.1); P.elbows(0.3, -1, 0.2); P.grips(0.3); P.spine(0.25 + w * 0.04); P.head(0.3); P.shrug(0.1 + w * 0.12); P.look(0); }, { ...UPPER, face: 'cry', faceW: 1 });

// ------------------------------------------------------------ music and dance
// Four grooves, eight beats each. b counts beats.
const GROOVES = [
  (P, b, s, h) => { // step touch with a pump
    P.shift(s * 0.12, -0.08 + h * 0.06, 0); P.spine(0.08, s * 0.25, -s * 0.1); P.step(s > 0 ? R : L, 0, Math.abs(s) * 0.12, 0.05);
    P.arm(L, 0.3, -0.3 + s * 0.35, 0.45).arm(R, 0.3, -0.3 - s * 0.35, 0.45); P.fists(); lowElbows(P); P.head(h * 0.12 - 0.05, s * 0.2, 0);
  },
  (P, b, s, h) => { // disco point
    const k = ease(seg(frac(b / 2), 0.35, 0.6)) - ease(seg(frac(b / 2), 0.85, 1));
    P.shift(-0.1 + k * 0.2, -0.06, 0); P.pelvis(0, 0, 0.1 - k * 0.2); P.spine(0, -0.2 + k * 0.3, 0.1 - k * 0.2);
    P.arm(R, lerp(0.55, -0.6, k), lerp(0.75, -0.6, k), lerp(0.2, 0.5, k)); P.point(R); P.akimbo(L); P.head(lerp(-0.25, 0.25, k), lerp(-0.4, 0.3, k), 0);
  },
  (P, b, s, h) => { // hands in the air
    P.shift(s * 0.1, -0.05 + h * 0.08, 0); P.spine(-0.05, 0, s * 0.15); vee(P, 1); P.nudge(L, s * 0.25, 0, 0).nudge(R, -s * 0.25, 0, 0); P.opens(); P.head(-0.1, 0, s * 0.1);
    P.step(L, 0, Math.max(0, -s) * 0.1, 0).step(R, 0, Math.max(0, s) * 0.1, 0);
  },
  (P, b, s, h) => { // the twist
    const w = sin(b * Math.PI);
    P.shift(0, -0.18 + h * 0.05, 0); P.pelvis(0, w * 0.5, 0); P.spine(0.1, -w * 0.4, 0);
    P.arm(L, 0.25, -0.5, 0.4 + w * 0.25).arm(R, 0.25, -0.5, 0.4 - w * 0.25); P.fists(); P.elbows(0.5, -0.3, -1);
    P.ankle(L, 0, 0.1 + w * 0.5).ankle(R, 0, 0.1 - w * 0.5);
  },
  (P, b, s, h) => { // rolling arms and kicks
    const a = b * Math.PI * 2;
    P.shift(s * 0.06, -0.06, 0); P.mid(L, 0.3, -0.35 + sin(a) * 0.1, 0.4 + cos(a) * 0.1).mid(R, 0.3, -0.35 - sin(a) * 0.1, 0.4 - cos(a) * 0.1); P.fists(); outElbows(P);
    P.step(s > 0 ? L : R, 0.05, Math.abs(s) * 0.25, Math.abs(s) * 0.35); P.spine(-0.08, 0, 0);
  },
  (P, b, s, h) => { // shoulder shimmy
    const w = sin(b * Math.PI * 4);
    P.shift(s * 0.08, -0.1, 0); P.spine(0.12, w * 0.3, 0); P.shrug(w * 0.15, -w * 0.15);
    P.arms(0.4, -0.45, 0.35); P.elbows(1, 0, -0.5); P.opens(); palmFwd(P, L); palmFwd(P, R); P.head(-0.05, 0, s * 0.12);
  },
];
function groove(P, c, set, k = 1) {
  const b = c.beat, s = sin(b * Math.PI), h = Math.abs(cos(b * Math.PI));
  P.feet(0.12, 0, 0); vary(P, b, 8, (Q, i) => GROOVES[set[(i + c.v) % set.length]](Q, b, s * k, h * k), 0.8); P.look(0.4);
}
def('dance', (P, t, c) => groove(P, c, [0, 3, 4, 5]), { walk: 'skip', face: 'grin', faceW: 0.7 });
def('dance_party', (P, t, c) => groove(P, c, [1, 2, 0, 4, 5, 3]), { walk: 'skip', face: 'grin', faceW: 0.8 });

function holdHands(P, c) {
  const p = c.pair;
  if (p?.beside) { const s = p.ux > 0 ? L : R; P.hangs(0.03, 0.02); P.arm(s, 0.35, -0.8, 0.15); P.grip(s, 0.6); P.turn(s * 0.2); return; }
  P.mids(0.7, -0.55, 0.6); if (p) grasp(P, p);
  P.elbows(0.5, -1, 0); P.aims(0, 0, 1, -0.5, -0.5, 0); P.grips(0.5);
}
def('hold_hands', (P, t, c) => { holdHands(P, c); P.spine(0.06); P.head(0.05, 0, 0.06); breathe(P, t, c); if (c.pair) slide(P, c.pair.ux * c.pair.close, c.pair.uz * c.pair.close); }, { ...UPPER, face: 'love', faceW: 0.6 });

const BOX = [[0, 0], [0, 0.22], [0.2, 0.22], [0.2, 0.22], [0.2, 0], [0, 0]];
function couple(P, t, c, lively) {
  const p = c.pair, b = c.beat * (lively ? 1 : 0.5), w = sin(b * Math.PI * 0.5), h = Math.abs(sin(b * Math.PI * 0.5));
  const lead = p ? p.lead : c.st.lead > 0;
  P.shift(w * 0.06 * (lead ? 1 : -1), -0.03 - h * (lively ? 0.05 : 0.02), 0);
  P.step(L, 0.05, Math.max(0, w) * 0.06, w * 0.12).step(R, 0.05, Math.max(0, -w) * 0.06, -w * 0.12);
  if (p?.live) {
    // A box step: forward, side, together, the follower mirroring the leader.
    const n = (b % 6 + 6) % 6, dir = lead ? 1 : -1, amp = lively ? 1 : 0.5, B = P.B;
    const i = Math.floor(n), f = ease(seg(n - i, 0, 0.7)), A0 = BOX[i], A1 = BOX[(i + 1) % 6];
    const bx = lerp(A0[0], A1[0], f) * amp, bz = lerp(A0[1], A1[1], f) * amp;
    const rise = lively ? (n % 3 < 1 ? -0.05 : 0.0) * (1 - f * 0.5) : -0.02;
    P.move(bx * dir * 0.5 + w * 0.03 * dir, rise - 0.03, bz * dir * 0.5);
    for (const s of [L, R]) {
      const mine = (i % 2 === 0) === (s === L) === lead, k = mine ? f : 0, prev = BOX[(i + 5) % 6];
      const from = mine ? prev : A0, to = mine ? A1 : A0;
      P.foot(s, 0.03, mine ? Math.sin(k * Math.PI) * 0.05 * amp : 0, 0);
      P.step(s, s * lerp(from[0], to[0], k) * dir * 0.5, 0, lerp(from[1], to[1], k) * dir * 0.5);
      if (B.skirt) P.v[legAt(s) + 2] *= 0.6;
    }
    slide(P, p.ux * p.close, p.uz * p.close);
  } else if (p) slide(P, p.ux * p.close, p.uz * p.close);
  if (lively) {
    const out = lead ? L : R, inn = -out;
    P.arm(out, 0.6, 0.05, 0.45); P.elbow(out, 0.5, -1, 0);
    P.arm(inn, 0.05, lead ? -0.35 : 0.05, 0.75); P.elbow(inn, 1, -0.4, 0);
    if (p) grasp(P, p);
    P.aim(out, 0.2, 0.8, 0.5, 0, 0, 1).aim(inn, -0.6, 0, 0.8, 0, lead ? 0 : -1, lead ? -1 : 0); P.grips(0.4);
    P.spine(-0.06, 0, w * 0.04); P.head(0, 0.15 * out, 0);
    if (p?.live) { P.spine(-0.1, -0.12 * out, 0.05 * out); P.head(-0.05, -0.25 * out, -0.08 * out); }
  } else {
    for (const s of [L, R]) {
      P.arm(s, 0.1, lead ? -0.5 : 0.1, 0.75); P.elbow(s, 1, -0.5, 0); P.aim(s, -0.7, 0, 0.7, 0, 0, -1);
    }
    if (p) grasp(P, p);
    P.grips(0.3); P.spine(0.04, 0, w * 0.05); P.head(0.05, 0.2, 0.12);
  }
}
def('dance_slow', (P, t, c) => couple(P, t, c, false), { face: 'smile', faceW: 0.5, talk: 0 });
def('dance_ball', (P, t, c) => couple(P, t, c, true), { face: 'smile', faceW: 0.5, talk: 0 });

def('sing', (P, t, c) => {
  if (c.aloft) hover(P, t, c);
  const ph = frac(t / 6), w = sin(t * 2);
  const k = ease(seg(ph, 0.1, 0.3)) * (1 - ease(seg(ph, 0.6, 0.8)));
  // One hand to the heart, then both flung wide.
  P.arm(L, lerp(0.3, 0.75, k), lerp(-0.5, 0.25, k) + w * 0.05, 0.4); P.arm(R, lerp(0.1, 0.7, k), lerp(-0.1, 0.35, k) - w * 0.05, lerp(0.55, 0.4, k));
  P.elbows(0.6, -1, 0); P.aims(0.5, 0.5, 0.6, 0, 0.5, 1); P.opens();
  P.spine(-0.08 - k * 0.08, w * 0.15, w * 0.06); P.head(-0.12 - k * 0.1, w * 0.15, w * 0.08);
  if (!c.a.line) P.jaw(0.25 + 0.35 * Math.abs(sin(t * 3.3)) * (0.6 + 0.4 * sin(t * 0.9)));
}, { walk: 'strut', upper: true, face: 'smile', faceW: 0.6 });
def('play_piano', (P, t, c) => {
  if (c.a.data?.seat !== undefined) seated(P, c.seat, { spread: 0.15 });
  const run = sin(t * 0.9) * 0.5;
  for (const s of [L, R]) { P.mid(s, 0.9 + run * s, -0.48 + Math.abs(sin(t * 9 + s * 2)) * 0.05, 0.5); P.elbow(s, 0.7, -0.5, -0.4); P.aim(s, -0.1, -0.1, 1, 0, -1, 0); P.grip(s, 0.35 + sin(t * 13 + s) * 0.15, 0.3 - sin(t * 11) * 0.2); }
  P.spine(0.15 + sin(t * 2) * 0.05, run * 0.2, sin(t * 1.3) * 0.08); P.head(0.15 + sin(t * 4) * 0.06, run * 0.3, 0); P.look(0.5);
}, { lock: true });
def('play_trumpet', (P, t, c) => {
  const B = P.B, w = sin(t * 3);
  P.hand(R, -B.palm * 0.3, B.mouth.y - B.palm * 0.9, B.mouth.z + B.palm * 1.3); P.hand(L, B.palm * 0.4, B.mouth.y - B.palm * 1.1, B.mouth.z + B.palm * 2.2);
  P.aim(R, 0, 0.15, 1, -1, 0, 0).aim(L, -0.3, 0.1, 1, -1, 0.3, 0); P.elbows(0.8, -0.8, 0); P.grips(0.7);
  P.spine(-0.1 + w * 0.05, sin(t * 1.1) * 0.2, w * 0.05); P.head(-0.1); P.shift(0, -0.03 + Math.abs(w) * 0.03, 0); P.look(0.2);
}, { walk: 'march', upper: true, face: 'blow', faceW: 0.8 });
def('play_drum', (P, t, c) => {
  for (const s of [L, R]) { const h = Math.max(0, sin(t * 12.5 + (s > 0 ? 0 : 2.2))); P.mid(s, 0.8 + sin(t * 1.7 + s) * 0.3, -0.55 + h * 0.22, 0.5); P.elbow(s, 0.7, -0.5, -0.5); P.wield(s, -0.3, -0.2 + h * 0.6, 1, 0, -1, 0.2); P.fist(s); }
  P.spine(0.12); P.head(0.1 + Math.abs(sin(t * 6.28)) * 0.1, sin(t) * 0.2, 0); P.look(0.4);
}, { ...UPPER });
def('clap', (P, t, c) => { const k = Math.abs(sin(t * 9)); together(P, -0.25, 0.4, 0.12 + k * 0.6); P.aims(-0.2, 0.6, 0.8, -1, 0, 0); P.opens(); P.spine(0.02); breathe(P, t, c); }, { ...UPPER, face: 'grin', faceW: 0.7 });
def('cheer_loop', (P, t, c) => {
  const a = t * 7 + c.seed, h = Math.abs(sin(a * 0.5 * 1.4));
  P.shift(0, h * 0.1 - 0.05, 0); P.step(L, 0, Math.max(0, h - 0.5) * 0.15, 0).step(R, 0, Math.max(0, h - 0.5) * 0.15, 0);
  if (c.v % 2) { vee(P, 1, sin(a) * 0.1); P.nudge(L, 0, sin(a) * 0.12, 0).nudge(R, 0, -sin(a) * 0.12, 0); }
  else { P.arm(R, 0.3, 0.75 + sin(a) * 0.18, 0.2); P.elbow(R, 1, -0.5, 0); P.arm(L, 0.3, -0.4, 0.4); }
  P.fists(); P.spine(-0.08, sin(a * 0.5) * 0.1, 0); P.head(-0.15); if (!c.a.line) P.jaw(0.4);
}, { ...UPPER, face: 'grin' });

// ------------------------------------------------------------ distress
def('shackled', (P, t, c) => {
  // Wrists held at fixed points either side, matching the prison chains.
  const B = P.B, small = B.H < 1.2, x = small ? B.H * 0.32 : B.H * 0.33, y = small ? B.H * 0.86 : B.H * 1.09, w = sin(t * 1.5);
  const dx = Math.max(0, x - B.sh.x), r = B.arm * 0.95, need = y - B.sh.y - Math.sqrt(Math.max(0, r * r - dx * dx));
  if (need > 0) P.v[C.hy] = Math.min(need, B.H * 0.2);
  P.arms(0.5, 0.8, 0); P.reach(L, x, y, 0.02 * B.H).reach(R, -x, y, 0.02 * B.H); P.elbows(1, -0.5, 0); P.grips(0.6);
  P.leg(L, 0.08 + w * 0.05, 0.1, 0.2, 0.8).leg(R, 0.12 - w * 0.05, 0.1, 0.3, 0.8); P.shrug(0.2); P.head(0.1); breathe(P, t, c);
}, { lock: true, still: true });
def('struggle', (P, t, c) => {
  const a = t * 11, w = sin(a), w2 = sin(a * 0.73 + 1);
  P.spine(0.05, w * 0.4, w2 * 0.15); P.shrug(0.15 + w * 0.1, 0.15 - w * 0.1); P.head(-0.1 + w2 * 0.1, -w * 0.4, 0);
  if (c.aloft) { P.leg(L, 0.5 + w * 0.5, 0.2, 0.9).leg(R, 0.5 - w * 0.5, 0.2, 0.9); P.arm(L, 0.5, 0.1 + w * 0.4, 0.5).arm(R, 0.5, 0.1 - w * 0.4, 0.5); P.fists(); }
  else { P.stance(L, 0.2, 0.15, 0.1); P.shift(w2 * 0.06, 0, 0); P.arms(0.55, -0.45, -0.15 + w * 0.1); P.elbows(0.5, 0.5, -1); P.fists(); }
  P.look(0.3);
}, { lock: true, face: 'effort' });
def('trapped', (P, t, c) => {
  const w = sin(t * 6) * (0.4 + 0.6 * Math.max(0, sin(t * 1.1)));
  if (c.aloft) { P.shift(0, -0.3, 0); P.leg(L, 1.6, 0.3, 1.9).leg(R, 1.5, 0.3, 1.8); } else squat(P, 0.3);
  P.spine(0.3, w * 0.25, 0); P.arm(L, 0.45, 0.1 + w * 0.15, 0.55).arm(R, 0.45, 0.1 - w * 0.15, 0.55); palmFwd(P, L); palmFwd(P, R); P.opens(); outElbows(P);
}, { lock: true, face: 'angry', faceW: 0.6 });
def('panic', (P, t, c) => { const a = t * 16; P.arm(L, 0.5 + sin(a) * 0.15, 0.7 + cos(a) * 0.15, 0.15).arm(R, 0.5 + cos(a) * 0.15, 0.7 + sin(a * 1.1) * 0.15, 0.15); P.opens(); P.aims(0.3, 1, 0, 0, 0, 1); P.shift(sin(a * 0.4) * 0.06, -0.05, 0); P.head(-0.1, sin(a * 0.4) * 0.4, 0); P.jaw(0.6); }, { walk: 'panic', upper: true, face: 'fear', faceW: 1 });
def('writhe', (P, t) => { supine(P); const w = sin(t * 8); P.rot(-1.5, 0, w * 0.25); P.leg(L, 0.6 + w * 0.3, 0.2, 1.1).leg(R, 0.6 - w * 0.3, 0.2, 1.1); P.belly(L, 0.4).belly(R, 0.4); P.spine(0.3, w * 0.3, 0); }, { lock: true, down: true, face: 'pain' });
def('dizzy', (P, t, c) => {
  const a = t * 3.5;
  if (c.aloft) hover(P, t, c); else { P.feet(0.15, 0, 0); P.shift(cos(a) * 0.08, -0.08, sin(a) * 0.06); }
  P.spine(0.1 + sin(a) * 0.12, 0, cos(a) * 0.15); P.head(0.1 + sin(a + 1) * 0.15, 0, cos(a + 1) * 0.25);
  P.arms(0.4, -0.7, 0.15 + sin(a) * 0.1); P.grips(0.2); P.look(0);
}, { walk: 'limp', upper: true, face: 'dizzy', faceW: 1 });

// ------------------------------------------------------------ work
const carryArms = (P, k = 0) => { P.mids(1.0, -0.55 + k, 0.42); P.elbows(0.5, -0.6, -0.6); P.aims(0, 0.1, 1, -1, 0.4, 0); P.grips(0.5); };
def('carry', (P, t, c) => {
  carryArms(P); P.spine(-0.06); breathe(P, t, c);
  if (c.carrying) holdLoad(P, c);
}, { walk: 'carry', upper: true });
function holdLoad(P, c) {
  const B = P.B, q = c.load ? { x: c.load[0], y: c.load[1], z: c.load[2] } : B.carry, w = Math.min(c.carrying, B.arm * 0.6);
  for (const s of [L, R]) P.hand(s, q.x + s * w, q.y - B.armR, q.z + B.arm * 0.05);
  P.elbows(0.6, -1, -0.2); P.aims(-0.3, 0.2, 1, -0.3, 1, 0); P.grips(0.4); P.spine(-0.1);
}
def('carry_person', (P, t, c) => { const k = c.carrying; c.carrying ||= P.B.H * 0.2; holdLoad(P, c); c.carrying = k; breathe(P, t, c); }, { walk: 'carry', upper: true });
def('carried', (P, t, c) => {
  const B = P.B, on = c.a.mount?.on, small = on && on.height > c.a.height * 1.8;
  if (small) { // cradled upright
    P.hips(0, B.seatUp + (B.hip.y - B.thigh.y), 0); P.rot(-0.35, 0.5, 0); P.legs(1.4, 0.15, 0.9, 0.3); P.arms(0.2, -0.5, 0.5); P.grips(0.4); P.head(0.1, -0.3, 0);
  } else if (T.on.contact) { // across the arms, head to the carrier's left, turned out toward the room
    const sw = sin(t * 2.1) * 0.03;
    P.hips(0.01 * B.H, B.lieUp * 0.75, B.wide * 0.3); P.rot(-1.05, -Math.PI / 2 + 0.2, -0.2); P.spine(0.45, 0.5, 0); P.head(0.1, 0.3, 0);
    // Knees together over the carrier's forearm, so a skirt hangs in one piece.
    const open = B.skirt ? 0 : 0.08;
    P.leg(L, 0.7 + sw, -0.12, 1.45, 0.5).leg(R, 0.7 - sw - open, -0.12, 1.45 + open, 0.5);
    P.arm(R, 0.5, 0.35, -0.3); P.elbow(R, 0.6, -0.6, 0); P.arm(L, -0.1, -0.65, 0.35); P.elbow(L, 0.6, -0.5, -0.3); P.grips(0.35); P.v[C.level] = 0.3;
  } else { // across the arms
    P.hips(0, B.lieUp * 0.8, B.wide * 0.3); P.rot(-1.15, -Math.PI / 2, 0); P.spine(0.5); P.head(0.25, -0.6, 0);
    P.leg(L, 0.6, 0.05, 1.5, 0.5).leg(R, 0.5, 0.05, 1.6, 0.5);
    P.arm(R, 0.6, 0.6, -0.2); P.arm(L, 0, -0.6, 0.4); P.v[C.level] = 0.5;
  }
  breathe(P, t, c); P.look(0.5);
}, { lock: true });
def('push', (P, t, c) => { const w = sin(t * 5) * 0.02; P.stance(L, 0.4, 0.1, 0.15); P.spine(0.45); P.mids(0.9, -0.15, 0.6 + w); P.elbows(0.6, -0.8, 0); palmFwd(P, L); palmFwd(P, R); P.opens(); P.head(-0.2); }, { walk: 'push', upper: true, face: 'effort', faceW: 0.7 });
function haul(P, t, c, k, high = 0) {
  const w = sin(t * 4 * k) * 0.5 + 0.5, j = sin(t * 23) * 0.008;
  P.stance(L, 0.4, 0.12, 0.16 + w * 0.04); P.shift(0, 0, -0.15 - w * 0.06); P.rot(-0.15 - w * 0.06); P.spine(-0.05, 0.25, 0);
  P.mid(L, 0.1, -0.4 + high, 0.7 - w * 0.12 + j).mid(R, 0.1, -0.45 + high, 0.4 - w * 0.12 + j); P.elbows(0.8, -0.6, -0.3); P.aims(0, 0, 1, -1, -0.3, 0); P.fists();
  if (c.pair?.kind === 'tug') slide(P, c.pair.ux * c.pair.close, c.pair.uz * c.pair.close);
  if (c.pair?.kind === 'tug') for (const s of [L, R]) { const q = c.pair.hands[s > 0 ? 0 : 1]; P.reach(s, q[0], q[1], q[2] - w * 0.05 * P.B.arm, 0.8); }
}
def('pull', (P, t, c) => {
  if (c.B.H > 8) { // a giant hauling on something overhead
    const w = sin(t * 2.5) * 0.5 + 0.5; P.stance(L, 0.3, 0.15, 0.1); P.rot(-0.12 - w * 0.08); P.arms(0.15, 0.45, 0.8 - w * 0.1); P.elbows(1, -0.5, 0); P.fists(); P.head(-0.2); return;
  }
  haul(P, t, c, 0.8, 0.1);
}, { walk: 'carry', upper: true, face: 'effort', faceW: 0.7 });
def('tug', (P, t, c) => haul(P, t, c, 1.6), { walk: 'carry', upper: true, face: 'effort' });
def('stir', (P, t, c) => { const a = t * 5; for (const s of [L, R]) { P.mid(s, 0.3 + cos(a) * 0.35 * s, -0.45 + (s > 0 ? 0.12 : 0), 0.45 + sin(a) * 0.12); P.fist(s); } P.elbows(0.8, -0.5, -0.3); P.spine(0.18 + sin(a) * 0.04, cos(a) * 0.12, 0); P.head(0.2); P.look(0.4); }, { ...UPPER });
def('sweep_floor', (P, t, c) => { const w = sin(t * 4.5); P.mid(R, 0.5 + w * 0.2, -0.3, 0.3).mid(L, -0.1 - w * 0.6, -0.7, 0.5); P.wield(R, 0.3 - w * 0.4, 1, -0.4, -0.5, 0, 1); P.fists(); lowElbows(P); P.spine(0.25, w * 0.3, 0); P.head(0.25); P.drop(0.05); }, { ...UPPER });
def('work', (P, t, c) => {
  const k = gripOf(c.prop || '');
  if (c.prop && (k === 'club' || k === 'blade')) { // hammering
    const u = frac(t * 1.6), h = u < 0.7 ? ease(u / 0.7) : 1 - ease((u - 0.7) / 0.15);
    P.mid(R, 0.7, -0.5 + h * 0.6, 0.55 - h * 0.2); P.wield(R, 0, lerp(-0.2, 1, h), lerp(1, -0.2, h), 0, -1 * (1 - h), h + 0.01); P.fist(R); P.elbow(R, 0.6, -0.6, -0.3);
    P.mid(L, 0.5, -0.6, 0.5); palmDown(P, L); P.spine(0.25 - h * 0.08); P.head(0.25);
  } else if (c.prop) { P.arm(R, 0.2, 0.3 + sin(t * 2) * 0.1, 0.7); P.fist(R); P.akimbo(L); P.head(-0.2); }
  else if (c.v % 2) { // kneading, sorting
    const a = t * 5; for (const s of [L, R]) { P.mid(s, 0.6, -0.6 + Math.max(0, sin(a + s)) * 0.08, 0.45 + sin(a) * 0.08); palmDown(P, s); } P.elbows(0.7, -0.4, -0.4); P.grips(0.3); P.spine(0.25 + sin(a) * 0.05); P.head(0.25);
  } else { // tinkering
    const a = t * 3; P.mid(L, 0.4, -0.5, 0.45); P.mid(R, 0.4 + sin(a) * 0.2, -0.45 + cos(a * 1.3) * 0.08, 0.5); lowElbows(P); P.aims(-0.4, -0.3, 1, -0.5, -1, 0); P.grips(0.5); P.spine(0.2, sin(t * 0.7) * 0.15, 0); P.head(0.3);
  }
  P.look(0.3); breathe(P, t, c, 0.5);
}, { ...UPPER });
def('search', (P, t, c) => { const w = sin(t * 2); squat(P, 0.2); P.spine(0.4, w * 0.4, 0); P.face(R, 0.6, 1.0, 0.6); P.aim(R, -1, 0, 0.3, 0, -1, 0); P.elbow(R, 1, 0, 0); P.arm(L, 0.2, -0.6, 0.5); P.head(0, w * 0.5, 0); P.look(0); }, { walk: 'sneak', upper: true });
def('bang_door', (P, t) => { for (const s of [L, R]) { const h = Math.abs(sin(t * 7 + (s > 0 ? 0 : 1.6))); P.mid(s, 0.8, 0.15, 0.75 - h * 0.3); P.fist(s); P.aim(s, 0, 1, 0.2, -1, 0, 0); } P.elbows(0.6, -1, 0); P.spine(0.15); P.stance(L, 0.2, 0.1, 0.06); }, { face: 'angry' });

// ------------------------------------------------------------ fighting stances
export function fightStance(P, t, c) {
  const b = sin(t * TAU / 0.8), big = c.st.weight > 1.3;
  if (c.aloft) hover(P, t, c); else { P.stance(L, big ? 0.25 : 0.3, 0.14, 0.12 + b * 0.025); P.rot(0, -0.35, 0); fixStance(P, -0.35); }
  P.spine(big ? 0.2 : 0.12, 0.1, 0); P.head(0.05, c.aloft ? 0 : 0.3, 0);
  if (big) { P.arms(0.35, -0.4 + b * 0.03, 0.5); P.elbows(1, -0.3, -0.3); P.aims(-0.4, 0.2, 1, -0.5, -1, 0); P.grips(0.7); }
  else { guardUp(P); P.nudge(L, 0, b * 0.03, 0).nudge(R, 0, -b * 0.03, 0); }
  if (c.st.name === 'ogress' || c.st.name === 'lady') { P.arm(L, 0.1, -0.1, 0.8); P.arm(R, 0.3, 0.25, -0.1); P.aim(L, 0, 0.3, 1, -1, 0, 0).aim(R, 0, 0.5, 1, 0, -1, 0); P.opens(); P.elbow(R, 1, 0, -0.5); }
}
// Keep the feet under a body that has turned.
function fixStance(P, a) { const y = P.v[C.yaw]; P.v[C.yaw] = 0; P.spin(a); P.v[C.yaw] = y; }
function fenceStance(P, t, c) {
  const b = sin(t * 5), k = gripOf(c.prop || 'sword');
  if (c.aloft) hover(P, t, c); else { P.stance(R, 0.32, 0.08, 0.14 + b * 0.02); P.rot(0, 0.6, 0); fixStance(P, 0.6); }
  P.spine(0.08, -0.2, 0); P.head(0, c.aloft ? 0 : -0.4, 0);
  if (k === 'pole') { P.mid(R, 0.9, -0.6, 0.05).mid(L, -0.2, -0.45, 0.55); P.wield(R, -0.9, 0.25, 0.8, -0.5, -0.5, 0); P.fists(); P.elbows(0.6, -1, 0); return; }
  P.arm(R, 0.05, -0.35 + b * 0.03, 0.62); P.elbow(R, 0.5, -1, 0); P.wield(R, 0.6, 0.45, 1, 0, -0.6, 0.6); P.fist(R);
  if (k === 'club') { P.arm(R, 0.3, -0.1, 0.35); P.blade(R, 0.1, 1, -0.1, 0, 0, 1); P.arm(L, 0.1, -0.3, 0.6); P.fist(L); }
  else { P.arm(L, 0.45, 0.25, -0.35); P.elbow(L, 1, -0.2, 0); P.aim(L, 0, 1, 0.3, 0, 0, 1); P.grip(L, 0.4); }
}
def('fight_idle', fightStance, { walk: 'walk', upper: true, face: 'focus', faceW: 0.5, alt: c => (/^(blade|club|pole)$/.test(gripOf(c.prop || '')) ? 'fence_idle' : null) });
def('fence_idle', fenceStance, { walk: 'walk', upper: true, face: 'focus', faceW: 0.5 });
def('guard', (P, t, c) => { fightStance(P, t, c); P.mids(0.35, 0.05, 0.4); P.elbows(0.2, -1, 0.3); P.aims(0, 1, 0.1, -0.5, 0, -1); P.fists(); P.bend(0.15); }, { walk: 'walk', upper: true });
export function bowAim(P, pull = 1) {
  P.stance(L, 0.25, 0.1, 0.05); P.rot(0, -1.2, 0); fixStance(P, -1.2); P.head(0, 1.15, 0); P.look(0);
  // In the turned chest frame the target lies to the left.
  P.arm(L, 0.97, 0.05, 0.1); P.blade(L, 0, 1, 0, 1, 0, 0); P.fist(L); P.elbow(L, 0, -1, 0);
  const B = P.B; P.hand(R, lerp(B.sh.x + B.arm * 0.5, B.sh.x * 0.6, pull), B.sh.y + B.arm * 0.12, B.front * 0.8 + B.armR);
  P.elbow(R, 1, 0.3, -0.6); P.grip(R, 0.7);
}
def('bow_aim', (P, t) => { bowAim(P); P.nudge(L, 0, sin(t * 3) * 0.01, 0); }, { walk: 'walk', upper: true, face: 'focus' });
export function xbowAim(P, kick = 0) {
  P.stance(L, 0.22, 0.1, 0.06); P.spine(0.08 - kick * 0.1, -0.3, 0); P.head(0.12, 0.3, 0);
  P.mid(R, 0.55, -0.12 + kick * 0.08, 0.22 - kick * 0.1); P.aim(R, 0.3, kick * 0.3, 1, -1, 0, 0.3); P.elbow(R, 1, -0.4, -0.3);
  P.mid(L, -0.15, -0.14 + kick * 0.1, 0.62 - kick * 0.1); P.aim(L, -0.6, 0.1, 1, 0, 1, 0); P.elbow(L, 0.4, -1, 0); P.grips(0.8);
}
def('crossbow_aim', (P, t, c) => { xbowAim(P); breathe(P, t, c, 0.5); }, { walk: 'walk', upper: true, face: 'focus' });

export default S;
