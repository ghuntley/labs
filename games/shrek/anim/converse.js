// Performed conversation: which takes each mood speaks with, the gestures laid on stressed syllables,
// and the small movements of head and body that follow the sound of a line.
import * as THREE from '../vendor/three.module.min.js';
import { B, ARM, Pose, sample, meanOf } from './pose.js';
import { clamp, sm, mix } from './poser.js';
import { REF } from './fit.js';
import { ACTING as A, BEATS, ONE_HAND, stressAt } from './acting.js';

const v = (n, k) => [n, ...Array.from({ length: k - 1 }, (_, i) => `${n}_${i + 2}`)];
export const TALK = { say: v('say', 4), sayCalm: v('sayCalm', 3), sayAngry: v('sayAngry', 3), sayExcited: v('sayExcited', 3), sayNervous: v('sayNervous', 2),
  sayProud: v('sayProud', 3), sayCool: v('sayCool', 2), saySad: v('saySad', 2), saySly: v('saySly', 2), sayCross: v('sayCross', 3), sayFirm: v('sayFirm', 2),
  host: v('host', 3), sitSay: v('sitSay', 3), tableSay: v('tableSay', 2) };
const FAMILY = { menace: ['saySly', 'sayCool'], hush: ['saySly', 'sayCalm'], dry: ['sayCool', 'say'], firm: ['sayFirm', 'sayProud'], cross: ['sayCross', 'sayAngry'],
  show: ['host', 'sayProud'], weary: ['saySad', 'sayCool'], puzzle: ['say', 'sayCross'] };

const COUNT = { offer: 3, beat: 3, explain: 3, open: 3, self: 3, spread: 3, brush: 3, shrug: 3, why: 3, chop: 3, jab: 3, chinup: 1, creep: 1, clutch: 1, plead: 1, hush: 1 };
const HEARD = { nodd: 3, nay: 3, flinch: 2, lean: 2, tilt: 2, chuckle: 2 };
// Gestures whose hand must arrive where it is going.
const TOUCH = new Set('self chinup clutch nape scratch fidget plead hush serenade'.split(' '));
const FACE = new Set('nape scratch hush'.split(' '));
// What a two-handed gesture becomes when only one hand is free.
const SINGLE = { explain: 'offer', open: 'offer', spread: 'sweep', raise: 'pump', shrug: 'offer', why: 'offer', slam: 'chop', shake: 'chop', halt: 'flat', gape: 'offer', clutch: 'self', fidget: 'drop', plead: 'reach', beg: 'reach', serenade: 'sweep' };
// Said lying on one's back, toward the sky.
const ALOFT = { self: 'self', clutch: 'self', plead: 'self', fidget: 'self', chinup: 'self', nape: 'self', scratch: 'self', hush: 'self', brush: 'brush', flat: 'brush', drop: 'reach', chop: 'jab', slam: 'jab', jab: 'jab', wag: 'wag', nudge: 'jab', sweep: 'sweep', spread: 'sweep', raise: 'sweep', serenade: 'sweep', open: 'sweep', why: 'sweep', explain: 'jab' };

// Definitions in the shape of performed.js.
export const GESTURES = {};
for (const n in BEATS) {
  const was = { keep: true, fn: BEATS[n] };
  GESTURES[n] = HEARD[n] ? { src: v('h_' + n, HEARD[n]), lay: 'A', legs: false, fit: false, perf: true, was, head: true }
    : { src: v('g_' + n, COUNT[n] || 2), lay: ONE_HAND.has(n) ? 'R' : 'B', legs: 0.5, amp: 1, perf: true, was, touch: TOUCH.has(n), fit: FACE.has(n) ? true : { head: 0.25 }, ...(n === 'jab' ? { aim: 'R' } : {}) };
}
export const single = n => SINGLE[n] || n;
export const aloft = n => ALOFT[n] || 'reach';

// Choose a take for a line and where in it to begin, so that one of its strokes meets the line's main stress.
export function chooseTalk(pup, L, fam) {
  const r = pup.acting, fams = FAMILY[fam.id] || [...new Set(fam.say.map(s => s.replace(/\d$/, '')))];
  let f = fams[fams.length > 1 && r() < 0.4 ? 1 : 0];
  if ((L.power ?? 0.6) > 0.8 && f === 'say') f = 'sayExcited';
  const all = TALK[f] || TALK.say, list = all.filter(n => n !== pup.talkClip || all.length < 2);
  const name = list[Math.floor(r() * list.length) % list.length];
  return [name, meet(pup, pup.clip(name), L)];
}
function meet(pup, c, L) {
  const r = pup.acting;
  return c?.s?.length ? c.s[Math.floor(r() * c.s.length) % c.s.length] - stressAt(L) + (L.t || 0) + c.d : r() * 6;
}
// The take for a stance that has its own kind of talk. Chosen once per line.
export function seatedTalk(pup, kind) {
  const l = TALK[kind]; if (!l) return pup.clip(kind);
  const S = pup.seat ||= { kind: null, turn: -1, c: null, off: 0 };
  if (S.kind !== kind || (S.turn !== pup.turns && pup.talkW < 0.5) || !S.c) {
    const r = pup.acting; S.kind = kind; S.turn = pup.turns;
    S.c = pup.clip(l[Math.floor(r() * l.length) % l.length]);
    S.off = pup.line ? meet(pup, S.c, pup.line) - pup.talkT : 0;
  }
  S.turn = pup.turns;
  return S.c;
}

// Follow the sound of the line being spoken.
export function listenTo(pup, L, dt) {
  const s = pup.voice ||= { stress: 0, pitch: 0, loud: 0, on: 0, side: 1, n: -1, tilt: 0, ask: 0, fresh: false, breath: 0 };
  const k = 1 - Math.exp(-A.accentRate * dt), q = 1 - Math.exp(-A.phraseRate * dt), lips = L?.speech && L.lips;
  let st = 0, pi = 0, lo = 0, on = 0, br = 0; s.fresh = false;
  if (lips) {
    st = lips.stress; pi = lips.pitch; lo = lips.loud;
    const P = L.speech.phrases; let i = 0; while (i < P.length - 1 && P[i].t1 + 0.15 < lips.t) i++;
    const p = P[i];
    on = !p || (lips.t > p.t0 - 0.25 && lips.t < p.t1 + 0.2) ? 1 : 0;
    if (p) br = sm(p.t0 - 0.4, p.t0, lips.t) * (1 - sm(p.t0, p.t0 + 0.6, lips.t));
    if (i !== s.n || s.line !== L) { s.n = i; s.line = L; s.fresh = true; s.side = pup.acting() < 0.6 ? -s.side : s.side; s.ask = p?.end === '?' ? 1 : 0; }
  } else if (L) { lo = pup.mouth; on = 1; st = Math.max(0, pup.mouth - 0.5); }
  s.stress += (st - s.stress) * k; s.pitch += (pi - s.pitch) * k; s.loud += (lo - s.loud) * q; s.on += (on - s.on) * q; s.breath += (br - s.breath) * q * 2;
  s.tilt += ((on ? s.side * (s.ask ? 1.4 : 0.7) : 0) - s.tilt) * q;
  return s;
}
// How fully the talk take shows: livelier inside phrases and when loud.
export const talkGain = s => (s ? mix(A.talkQuiet, A.talkLoud, clamp(s.on * 0.7 + s.loud * 0.5)) : 1);

// Nod on stresses, lift the chin with pitch, lean into loud phrases, draw breath before each.
export function accent(pup, O, e, lying = false) {
  const s = pup.voice; if (!s) return;
  const k = e * (1 - 0.4 * pup.S.chibi);
  const nod = (A.nodRad * s.stress - A.pitchRad * s.pitch) * k, tilt = A.tiltRad * s.tilt * k, lean = lying ? 0 : A.leanRad * (s.stress * 0.6 + s.loud * 0.6) * k;
  O.add(B.chest, lean * 0.5 - A.breathRad * s.breath * k).add(B.chest2, lean * 0.5);
  O.add(B.neck, nod * 0.4, 0, tilt * 0.4).add(B.head, nod * 0.6, s.tilt * 0.04 * k, tilt * 0.6);
  const sh = (A.shrugRad * s.stress + A.shrugRad * 0.8 * s.breath) * k; O.add(B.clavL, 0, 0, sh).add(B.clavR, 0, 0, -sh);
}

// Speakers look away now and then, mostly as a phrase begins, and come back before it ends.
export function wander(pup, L, dt) {
  const w = pup.away ||= { next: 1 + pup.seed * 3, left: 0, y: 0, p: 0, k: 0, go: false }, r = pup.acting;
  w.go = false;
  if (w.left > 0) w.left -= dt;
  else {
    w.next -= dt * (L ? 1.4 : 0.5);
    const s = pup.voice, opening = L && s?.fresh && (L.dur || 0) - (L.t || 0) > 1.2;
    if (w.next < 0 && (!L || opening || w.next < -2.5) && !(L && (L.dur || 9) - (L.t || 0) < 0.8)) {
      const low = /sad|shy|weary|beg/.test(pup.mood?.id || '');
      w.next = mix(...A.glanceAwaySec, r()); w.left = mix(...A.glanceAwayFor, r()); w.go = true;
      w.y = (r() < 0.5 ? -1 : 1) * A.glanceAwayRad * (0.5 + 0.5 * r()); w.p = low ? 0.15 + r() * 0.12 : (r() - 0.6) * 0.25;
    }
  }
  w.k += ((w.left > 0 ? 1 : 0) - w.k) * (1 - Math.exp(-7 * dt));
  return w;
}

// An expression gathers over the first moments of a line, swells on stresses and lingers after.
export function faceGain(pup, a) {
  const L = a.line;
  if (L && !L.bark) return mix(0.7, 1, sm(0, A.faceBuildSec, L.t || 0)) * (0.92 + A.faceAccent * (pup.voice?.stress || 0));
  return 1;
}
// What shows on a listener's face.
export const HEARD_FACE = { rage: 'worried', shock: 'surprise', joy: 'smile', play: 'smirk', smug: 'brow', dry: 'brow', cross: 'worried', menace: 'worried', fear: 'worried',
  shy: 'smile', puzzle: 'confused', ick: 'disgust', sad: 'sad', tender: 'smile', warm: 'smile', weary: 'worried', firm: 'determined', beg: 'worried', show: 'brow', hush: 'brow', sing: 'smile' };

// A small nod from a listener after some of the speaker's stresses.
export function backchannel(pup, H) {
  const B_ = H.speech?.beats; if (!B_) return 0;
  const t = H.t || 0, salt = Math.floor(pup.seed * 10);
  for (const b of B_) {
    const d = t - b[0] - A.nodLagSec; if (d < 0) break;
    if (d < A.nodSec && b[1] > 0.6 && (Math.floor(b[0] * 10) + salt) % 3 === 0) return Math.sin(d / A.nodSec * Math.PI);
  }
  return 0;
}

// Head motion gathered from layers laid under the gaze, to be put back over it.
export class Over {
  constructor() { this.q = [new THREE.Quaternion(), new THREE.Quaternion()]; this.on = false; }
  clear() { this.q[0].identity(); this.q[1].identity(); this.on = false; }
  add(i, delta, w, flip) { tq.identity().slerp(delta, Math.min(1, w)); if (flip) { tq.y = -tq.y; tq.z = -tq.z; } this.q[i].premultiply(tq); this.on = true; }
  put(O, k = 1) {
    for (let i = 0; i < 2; i++) {
      const a = 2 * Math.acos(Math.min(1, Math.abs(this.q[i].w))), m = A.headMostRad;
      O.q[B.neck + i].premultiply(tq.identity().slerp(this.q[i], a > 1e-4 ? k * m * Math.tanh(a / m) / a : k));
    }
  }
}
const tq = new THREE.Quaternion(), tr = new THREE.Quaternion(), D = new Pose(), hv = new THREE.Vector3();

// The nodding and turning of a talk take about its average, kept for over the gaze.
export function headLife(over, c, t, k) {
  const M = meanOf(c); sample(null, c, t, D, REF);
  for (let i = 0; i < 2; i++) over.add(i, tr.copy(M.q[B.neck + i]).invert().premultiply(D.q[B.neck + i]), k);
}

// Lying on one's back, turn the head toward whoever is beside you.
export function turnLying(pup, O, dt, on) {
  const S = pup.S, g = pup.c.gaze; let y = 0;
  if (on && g) {
    hv.subVectors(g, S.P[B.head]).applyQuaternion(tq.copy(S.W[B.chest2]).invert());
    if (hv.z > -0.2 * hv.length()) y = clamp(Math.atan2(hv.x, Math.max(hv.z, 0.3 * hv.length())), -A.lyingTurnRad, A.lyingTurnRad);
  }
  pup.lieY = (pup.lieY || 0) + (y - (pup.lieY || 0)) * (1 - Math.exp(-4 * dt));
  if (Math.abs(pup.lieY) > 0.005) { O.add(B.neck, 0, pup.lieY * 0.4).add(B.head, 0, pup.lieY * 0.6); S.fk(O, 4, 6); }
}

// Swing a gesturing arm part of the way round toward whoever is spoken to.
export function toward(pup, P, s, w) {
  const g = pup.c.gaze; if (!g || w < 0.02) return;
  const S = pup.S.fk(P, 0, 14), i = ARM[s][1];
  hv.set(0, 0, 1).applyQuaternion(S.W[B.chest2]);
  const cy = Math.atan2(hv.x, hv.z); let y = Math.atan2(g.x - S.P[i].x, g.z - S.P[i].z) - cy; y = Math.atan2(Math.sin(y), Math.cos(y));
  const out = s === 'L' ? y : -y;   // positive: away from the body's middle
  y = clamp(out, -0.3, 0.8) * (s === 'L' ? 1 : -1) * w;
  if (Math.abs(y) > 0.01) S.spin(P, i, tq.setFromAxisAngle(UP, y));
}
const UP = new THREE.Vector3(0, 1, 0);
