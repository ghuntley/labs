// The gestures scenes call for most in conversation, performed the way people make them: the torso leads and the
// hand follows on an arc, the wrist trails, one side does more than the other, and a point goes where the eyes go.
// These stand in for the plainer versions in gestures.js whenever the acting layer runs.
import { B, Pose } from './skeleton.js';
import { clamp, lerp, qnlerp } from './math.js';
import { MOVES } from './lib.js';
import { bank, sample, meanPose } from './clips.js';
import { sway } from './blend.js';
import { setHand } from './hands.js';
import { add, heading } from './holding.js';
import { skinOf } from './skin.js';
import { palm, shoulder, LIE, DRAPE, lap, mix, poleTo, dist } from './rest.js';
import { edgeAt } from './contact.js';
import { chuckle } from './acting.js';
import { drink, eat, toast, LATE_ARMS } from './sip.js';

export const BEAT = {
  aimMaxRad: 0.9,     // furthest a point turns off the chest toward someone
  nodRad: 0.2, shakeRad: 0.26,
  lagSec: 0.06,       // how far the hand trails the torso
  slamSec: 0.25,      // when a slammed fist lands; scenes play the sound as the gesture starts
};

const _p = new Pose(), _k = new Pose();
const sg = i => (i ? -1 : 1);
const c01 = v => clamp(v, 0, 1);
/** Minimum-jerk travel from 0 to 1. */
const glide = u => { u = c01(u); return u * u * u * (10 + u * (6 * u - 15)); };
/** In over `a`, held, out over the last `b` of `d`. */
const hold = (t, d, a, b, at = 0) => glide((t - at) / a) * (1 - glide((t - (d - b)) / b));
/** A strike that lands at `at` and dies away. */
const strike = (t, at, pre = 0.12, post = 0.3) => { const x = t - at; return x < -pre ? 0 : x < 0 ? (1 + x / pre) ** 2 : Math.exp(-x / post * 2.5); };

/** Moves arm i toward a pose set by `fn`, travelling through joint angles so that the hand takes an arc. */
function arc(P, i, w, fn) {
  if (w <= 0.001) return;
  if (w >= 0.999) return fn();
  _k.copy(P.pose); fn();
  const b = 7 + i * 4;
  for (let j = b; j < b + 3; j++) qnlerp(P.pose.q, j * 4, _k.q, j * 4, P.pose.q, j * 4, w);
  for (let j = i * 7; j < i * 7 + 7; j++) P.pose.c[j] = lerp(_k.c[j], P.pose.c[j], w);
  P.dirty = true;
}
/** A level frame about the chest, turned `yaw` to the left. */
function frame(P, yaw = 0) {
  const [s] = heading(P), c = Math.cos(yaw), n = Math.sin(yaw), sx = s[0] * c + s[2] * n, sz = s[2] * c - s[0] * n;
  const D = (i, x, y, z) => { x *= sg(i); return [x * sx - z * sz, y, x * sz + z * sx]; };
  const at = (i, x, y, z) => { const o = shoulder(P, i), d = D(i, x * P.reach, y * P.reach, z * P.reach + P.deep * 0.5); return add(o, d); };
  return { D, at };
}
/** Turns the torso in model space. */
function bend(P, pitch, yaw = 0, roll = 0) {
  // pitch about the chest's side axis, roll about its heading
  const [s] = heading(P), x = pitch * s[0] - roll * s[2], z = pitch * s[2] + roll * s[0];
  P.turn(B.spine, x * 0.3, yaw * 0.3, z * 0.3); P.turn(B.chest, x * 0.35, yaw * 0.35, z * 0.35); P.turn(B.upperChest, x * 0.35, yaw * 0.35, z * 0.35);
}
/** Head motion that survives looking at someone. */
const nodTo = (A, p, y = 0, r = 0) => { const h = A.g.head; h[0] += p; h[1] += y; h[2] += r; };
function weight(P, x, y, z) { if (P.over) return; P.keepFeet(); P.shift(x, y, z); P.putFeet(); }

const POINT = [0.85, 0.07, 0.92, 0.97, 1, 0, 1], OPEN = [0.2, 0.14, 0.22, 0.31, 0.4, 0.3, 0.3], CUPPED = [0.2, 0.1, 0.1, 0.12, 0.15, 0.05, 0.4];

/** How far the look target lies off the chest's heading. */
function off(P, A) {
  const g = A.g; if (!g.look) return 0;
  const [s] = heading(P), a = Math.atan2(-s[2], s[0]);
  let d = g.yaw - a; d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(d, -BEAT.aimMaxRad, BEAT.aimMaxRad);
}

const HOT = /angry|irked|firm|cold|proud|frantic/;

const BEATS = {
  point(P, t, d, A) {
    const g = A.g, i = 1, aim = off(P, A), hot = HOT.test(g.style) || g.me.space === 'forth', soft = g.me.space === 'loose' && !hot;
    const body = hold(t, d, 0.3, 0.4), arm = hold(t, d, 0.3, 0.36, BEAT.lagSec);
    const jab = hot ? strike(t, 0.36) + strike(t, 0.68) * 0.7 : strike(t, 0.4, 0.2, 0.5) * 0.5;
    bend(P, (hot ? 0.07 : 0.03) * body + jab * 0.03, aim * 0.4 * body + 0.1 * body);
    P.shoulder(i, 0.03 * arm, 0.12 * arm + jab * 0.05);
    nodTo(A, 0.05 * jab);
    const F = frame(P, aim * 0.6 * (aim > 0 ? 0.7 : 1));
    const lift = clamp(-g.pitch, A.seated ? -0.3 : -0.12, 0.3) * 0.3;
    const reach = (soft ? 0.36 : 0.42) + jab * 0.07, y = (soft ? -0.14 : -0.05) + (A.seated ? 0 : 0.08) + lift - (1 - arm) * 0.05;
    // the finger trails the wrist on the way out and settles after
    const drag = (1 - arm) * 0.5 + strike(t, 0.42, 0.1, 0.2) * 0.12;
    arc(P, i, arm, () => P.hand(i, F.at(i, -0.08, y, reach), { f: F.D(i, -0.12, 0.08 + lift - drag * 0.4, 1), p: F.D(i, -1, -0.6, 0), e: F.D(i, 0.6, -1, -0.1), g: POINT, wrist: true, soft: 0.04 }));
    P.emote('browDown', 0.5 * body);
  },

  fist(P, t, d, A) {
    const g = A.g, i = 1, glad = !g.style || /lively|mirth|warm/.test(g.style);
    const body = hold(t, d, 0.2, 0.35), arm = hold(t, d, 0.2, 0.3, 0.03);
    if (glad) {
      // a pump of triumph: up, then snatched down
      const pull = glide((t - 0.18) / 0.16) * (1 - 0.15 * glide((t - 0.34) / 0.3));
      bend(P, 0.1 * pull * body, -0.12 * body, 0.04 * pull * body);
      weight(P, 0, -0.035 * pull * body, 0);
      P.shoulder(i, 0.08 * arm * (1 - pull));
      nodTo(A, 0.12 * pull * body);
      const F = frame(P);
      arc(P, i, arm, () => P.hand(i, F.at(i, 0.1, lerp(0.06, -0.22, pull), lerp(0.26, 0.22, pull)), { f: F.D(i, -0.2, 1, 0.4), p: F.D(i, -0.7, 0, -0.7), e: F.D(i, 0.4, -1, -0.5), g: 'fist', wrist: true }));
      P.emote('grin', 0.8 * body).emote('effort', 0.3 * body);
    } else {
      // emphasis: the fist comes down on the words
      const aim = off(P, A), hit = strike(t, 0.3) + strike(t, 0.58) * 0.8;
      bend(P, 0.06 * body + 0.04 * hit, aim * 0.35 * body + 0.08 * body);
      weight(P, 0, -0.012 * hit, 0.015 * body);
      P.shoulder(i, 0.05 * arm, 0.08 * arm);
      nodTo(A, 0.07 * hit);
      const F = frame(P, aim * (aim > 0 ? 0.25 : 0.5));
      const y = A.seated ? -0.08 - 0.12 * hit : 0.0 - 0.07 * hit;
      arc(P, i, arm, () => P.hand(i, F.at(i, 0.0, y, 0.3 + 0.05 * hit), { f: F.D(i, -0.3, 0.8 - 0.5 * hit, 1), p: F.D(i, -1, -0.2, 0), e: F.D(i, 0.5, -1, -0.2), g: 'fist', wrist: true }));
      P.emote('effort', 0.5 * body).emote('browDown', 0.5 * body);
    }
  },

  shrug(P, t, d, A) {
    const g = A.g, one = g.me.both < 0.6 || g.busy[1], lead = g.busy[1] ? 0 : g.busy[0] ? 1 : g.v < 0.5 ? 1 : 0;
    const size = g.me.space === 'loose' ? 0.85 : 1;
    const body = hold(t, d, 0.28, 0.5), side = sg(lead);
    bend(P, -0.04 * body, 0, 0.03 * side * body);
    P.shoulder(lead, 0.26 * body * size, 0.04 * body); P.shoulder(1 - lead, 0.18 * hold(t, d, 0.3, 0.5, 0.05) * size, 0.03 * body);
    nodTo(A, -0.03 * body + 0.04 * strike(t, 0.7, 0.2, 0.4), 0, -0.13 * side * hold(t, d, 0.35, 0.5, 0.05));
    const F = frame(P);
    for (let i = 0; i < 2; i++) {
      if (g.busy[i]) continue;
      const main = i === lead; if (!main && g.me.both < 0.4) continue;
      const k = main ? 1 : one ? 0.55 : 0.85, at = main ? 0.04 : 0.1, arm = hold(t, d, 0.32, 0.42, at);
      // the wrist turns over after the arm has lifted, and the fingers open last
      const turn = hold(t, d, 0.3, 0.4, at + 0.08), drop = strike(t, 0.5, 0.2, 0.5);
      const p = F.D(i, lerp(-1, -0.55, turn), lerp(0, 0.85, turn), 0.15 * turn);
      if (A.seated) {
        // from where the hand lay: the forearm lifts about the elbow and rolls outward
        const L = P.S.limbs[i], w0 = P.at(L.e), e0 = P.at(L.l);
        const lift = (g.table ? 0.12 : 0.14) * size * k + 0.03 * drop;
        const sh = shoulder(P, i), to = add(w0, F.D(i, 0.03 * k, lift, g.table ? 0.0 : 0.02));
        // a hand that lay high on the belly comes out from it instead
        const home = F.at(i, 0.04, -0.26, 0.27), far = c01((w0[1] - (sh[1] - 0.36 * P.reach)) / 0.12);
        if (!g.table) for (let j = 0; j < 3; j++) to[j] = lerp(to[j], home[j] + (j === 1 ? 0.03 * drop : 0), far);
        const el = add(e0, F.D(i, 0.03, 0.03, 0));
        arc(P, i, arm, () => P.hand(i, to, { f: F.D(i, 0.2 + 0.2 * turn, 0.3 + 0.2 * drop, 1), p, e: [el[0] - sh[0], el[1] - sh[1] - 0.1, el[2] - sh[2]], g: 'relaxed', wrist: true }));
      } else {
        // elbows stay near the ribs and the forearms turn out
        arc(P, i, arm * k, () => P.hand(i, F.at(i, 0.1 + 0.07 * size, -0.25 + 0.04 * drop, 0.23), { f: F.D(i, 0.6, 0.15 + 0.25 * drop, 0.9), p, e: F.D(i, 0.35, -1, -0.4), g: 'relaxed', wrist: true }));
      }
      setHand(P.pose.c, i, OPEN, turn * k * arm);
    }
    P.emote('browUp', body).emote('frown', 0.5 * body);
  },

  nod(P, t, d, A) {
    const g = A.g, n = g.v < 0.4 ? 1 : 2, per = n === 1 ? 0.6 : 0.4, u = (t - 0.05) / per;
    let v = 0;
    if (u > 0 && u < n) { const k = Math.floor(u), f = u - k; v = (f < 0.4 ? glide(f / 0.4) : 1 - glide((f - 0.4) / 0.6)) * (k ? 0.65 : 1); }
    const amp = BEAT.nodRad * (0.8 + g.v * 0.4) * (g.me.space === 'loose' ? 0.85 : 1);
    nodTo(A, v * amp, 0, v * 0.03 * (g.v - 0.5));
    bend(P, v * 0.025);
  },
  no(P, t, d, A) {
    const g = A.g, u = c01((t - 0.04) / (d - 0.1)), s = g.v < 0.5 ? 1 : -1;
    // two and a half swings, each smaller than the last
    const env = Math.sin(Math.PI * Math.min(1, u * 1.6) / 2) * (1 - u) ** 0.8;
    const v = Math.sin(u * Math.PI * 4.5) * env * 1.5 * s;
    nodTo(A, 0.05 * Math.sin(Math.PI * u), v * BEAT.shakeRad, v * 0.03);
    bend(P, 0, -v * 0.03);
  },

  clap(P, t, d, A) {
    const g = A.g, body = hold(t, d, 0.22, 0.28), F = frame(P);
    const rate = 3.6 + g.v, ph = (t - 0.15) * rate, f = ph - Math.floor(ph);
    // quick together, slower apart
    const gap = ph < 0 ? 1 : f < 0.6 ? glide(f / 0.6) : 1 - ((f - 0.6) / 0.4) ** 2;
    const mid = F.at(0, -P.sh[0] / P.reach, -0.2, 0.3);
    const K = skinOf(P), sep = 0.012 + gap * 0.1;
    bend(P, 0.03 * body + (1 - gap) * 0.01 * body);
    for (let i = 0; i < 2; i++) {
      const o = add(mid, F.D(i, sep * (i ? 1.3 : 0.7) - K.grip, i ? 0.01 : -0.01, 0));
      arc(P, i, body, () => P.hand(i, o, { f: F.D(i, -0.15, i ? 0.8 : 0.45, 1), p: F.D(i, -1, i ? -0.3 : 0.3, 0), e: F.D(i, 0.7, -1, -0.2), g: CUPPED, soft: 0.01 }));
    }
    P.emote('grin', 0.6 * body);
  },

  laughOnce(P, t, d, A) {
    const g = A.g, body = hold(t, d, 0.2, 0.45), L = bank(A.sex, 'do.laugh'), c = L[0];
    // thrown back, then folding forward
    const u = t / d, rock = u < 0.3 ? -glide(u / 0.3) : lerp(-1, 0.8, glide((u - 0.3) / 0.35));
    const k = A.seated ? 0.6 : 1;
    if (c) { sample(c, 0.2 + t, _p, P.hip0, 1, false); sway(P.pose, _p, meanPose(c), 0.3 * body * k, 0, 0.2); P.dirty = true; }
    bend(P, 0.12 * rock * body * k, 0.05 * (g.v - 0.5) * body);
    chuckle(P, t, 1.3 * body);
    nodTo(A, 0.2 * rock * body + Math.max(0, Math.sin(t * 27)) * 0.03 * body, 0, 0.05 * body);
    if (!g.busy[1] && !g.table) {
      const q = skinOf(P).front(P, 'spine', 0.6, -0.05);
      arc(P, 1, hold(t, d, 0.35, 0.4, 0.15), () => palm(P, 1, q.p, q.n, P.dir(B.spine, 1, 0.1, 0), { e: P.dir(B.spine, -1, -0.6, -0.2), g: LIE }));
    }
    P.emote('laugh', body);
  },

  offerUp(P, t, d, A) {
    const g = A.g, body = hold(t, d, 0.3, 0.4), aim = off(P, A);
    bend(P, 0.06 * body, aim * 0.3 * body); nodTo(A, 0.06 * body);
    const F = frame(P, aim * 0.5);
    for (let i = 0; i < 2; i++) {
      if (g.busy[i]) continue;
      const arm = hold(t, d, 0.35, 0.38, i ? 0.05 : 0.11), give = strike(t, 0.5, 0.2, 0.6);
      arc(P, i, arm, () => P.hand(i, F.at(i, -0.08, -0.24 - 0.02 * give, 0.32 + 0.05 * give), { f: F.D(i, -0.2, 0.15, 1), p: F.D(i, -0.65, 0.8, 0), e: F.D(i, 0.5, -1, -0.2), g: OPEN, wrist: true }));
    }
  },
};
/** What a fist brought down by hand i lands on: { p, n, on }. */
export function landing(P, A, i) {
  const S = A.seat, s = sg(i), sh = shoulder(P, i), F = frame(P);
  if (S) {
    const T = S.table, E = S.env, R = E.rest[i];
    if (T) {
      // far enough out that the elbow need not wing sideways
      const q = S.spot(P, s * 0.16, T.z + 0.14), drop = Math.max(0, sh[1] - q[1] - 0.05), out = Math.sqrt(Math.max(0, (P.armLen * 0.85) ** 2 - drop * drop));
      q[2] = Math.max(q[2], edgeAt(T, q[0]) + 0.1, Math.min(sh[2] + out, edgeAt(T, q[0]) + 0.4));
      return { p: q, n: [0, 1, 0], on: 'table' };
    }
    if (S.name === 'drive') return { p: add(P.grip(i), [0, 0.6, -0.8], -0.045), n: [0, 0.6, -0.8], on: 'wheel' };
    if (R && R.x - Math.abs(sh[0]) < 0.25) return { p: [s * R.x, R.y, clamp(sh[2] + 0.22, (R.z0 ?? -0.2) + 0.05, (R.z1 ?? 0.2) - 0.04)], n: [0, 1, 0], on: 'rest' };
    let q = lap(P, i, 0.7, 0.1);
    for (let u = 0.6; u > 0.3 && dist(sh, q.p) > P.armLen; u -= 0.1) q = lap(P, i, u, 0.1);
    return { p: q.p, n: q.n, on: 'thigh' };
  }
  const G = A.g.ground;
  if (G) return { p: G, n: [0, 1, 0], on: 'table' };
  return { p: F.at(i, -0.05, -0.4, 0.36), n: [0, 1, 0], on: null };
}

Object.assign(BEATS, {
  slam(P, t, d, A) {
    const g = A.g, i = g.busy[1] ? 0 : 1, hitAt = BEAT.slamSec, top = hitAt * 0.6;
    const up = glide(t / top), fall = c01((t - top) / (hitAt - top)) ** 2, out = 1 - glide((t - (d - 0.4)) / 0.4);
    const jolt = strike(t, hitAt, 0.06, 0.35), body = glide(t / hitAt) * out;
    const L = landing(P, A, i), far = clamp(dist(shoulder(P, i), L.p) - P.armLen * (A.seat ? 0.85 : 0.95), 0, A.seat ? 0.2 : 0.16);
    bend(P, -0.08 * up * (1 - fall) + (0.14 + far * 1.5) * fall * out + 0.06 * jolt, -0.12 * sg(i) * body);
    weight(P, 0, -0.02 * jolt - far * 0.3 * body, 0.02 * body);
    P.shoulder(i, 0.1 * up * (1 - fall) - 0.04 * jolt, 0.1 * body);
    nodTo(A, 0.1 * jolt + (A.seat ? 0.05 : -far) * body);
    const F = frame(P), M = L.on === 'wheel' ? L : landing(P, A, i);
    // the little-finger edge of the fist meets the surface
    const to = add(M.p, M.n, 0.045), from = M.on === 'wheel' ? add(to, M.n, 0.14) : add(add(to, [0, 1, 0], 0.42), F.D(i, 0.04, 0, -0.08));
    const bounce = t > hitAt ? Math.sin(Math.PI * c01((t - hitAt) / 0.14)) * 0.015 : 0;
    const at = add(mix(from, to, fall), [0, 1, 0], bounce);
    arc(P, i, glide(t / (top * 0.9)) * out, () => P.hand(i, at, { f: F.D(i, -0.3, 0.9 * (1 - fall) - 0.1, 1), p: F.D(i, -1, M.on === 'thigh' || M.on === 'wheel' ? -0.8 : -0.15, 0), e: F.D(i, 0.4, -1, -0.3), g: 'fist', soft: 0.005 }));
    P.emote('rage', 0.7 * body);
  },

  flinch(P, t, d, A) {
    const g = A.g, away = g.look ? -Math.sign(g.yaw) || 1 : g.v < 0.5 ? 1 : -1;
    // the shoulders jump first, the head ducks away after, and it all ebbs slowly
    const k = (1 - (1 - c01(t / 0.09)) ** 3) * (1 - glide((t - 0.3) / (d - 0.3)));
    const h = (1 - (1 - c01((t - 0.03) / 0.12)) ** 3) * (1 - glide((t - 0.35) / (d - 0.35)));
    const size = (g.me.space === 'forth' ? 0.7 : 1) * (0.8 + g.v * 0.4);
    weight(P, 0.02 * away * k, -0.03 * k * size, -0.03 * k);
    bend(P, (A.seat ? -0.08 : 0.1) * k * size, 0.18 * away * k * size, -0.08 * away * k);
    P.shoulders(0.26 * k * size, 0.12 * k);
    nodTo(A, 0.16 * h * size, 0.4 * away * h * size, 0.1 * away * h);
    // the nearer hand comes partway up
    const i = g.busy[1] ? 0 : g.busy[0] ? 1 : away > 0 ? 1 : 0;
    if (!g.busy[i] && A.base !== 'drive') {
      const F = frame(P), w0 = P.at(P.S.limbs[i].e), to = mix(w0, F.at(i, -0.04, -0.06, 0.28), Math.min(1, 0.95 * size));
      arc(P, i, h, () => P.hand(i, to, { f: F.D(i, -0.3, 0.8, 0.6), p: F.D(i, -0.3, -0.2, 1), e: F.D(i, 0.5, -1, -0.2), g: [0.25, 0.2, 0.27, 0.35, 0.42, 0.4, 0.3], wrist: true }));
    }
    P.emote('grimace', 0.6 * k).emote('squint', 0.6 * k);
  },

  gasp(P, t, d, A) {
    const g = A.g, k = (1 - (1 - c01(t / 0.15)) ** 3) * (1 - glide((t - (d - 0.45)) / 0.45));
    bend(P, -0.1 * k); P.shoulders(0.14 * k, -0.03 * k); weight(P, 0, 0, -0.02 * k);
    nodTo(A, -0.08 * k);
    // a hand to the mouth, or now and then to the chest
    const i = g.busy[1] ? 0 : 1, arm = hold(t, d, 0.28, 0.4, 0.06);
    if (!g.busy[i]) {
      // someone speaking keeps the mouth clear
      if (!g.says && (/frantic|nervous|low/.test(g.style || '') || g.v < 0.65)) g.late = { kind: 'mouth', i, w: arm };
      else {
        const q = skinOf(P).front(P, 'upperChest', 0.45, sg(i) * 0.04);
        arc(P, i, arm, () => palm(P, i, q.p, q.n, P.dir(B.upperChest, -sg(i), 0.6, 0), { e: P.dir(B.upperChest, sg(i) * 0.6, -1, 0), g: LIE }));
      }
    }
    P.emote('gasp', 0.8 * k).emote('wide', 0.7 * k);
  },

  facepalm(P, t, d, A) {
    const g = A.g, i = g.busy[1] ? 0 : 1, body = hold(t, d, 0.35, 0.4), arm = hold(t, d, 0.35, 0.38, 0.03);
    const rub = Math.sin((t - 0.4) * 9) * hold(t - 0.4, Math.max(0.3, d - 0.8), 0.1, 0.15);
    bend(P, 0.1 * body); P.shoulders(-0.04 * body, 0.08 * body);
    nodTo(A, 0.28 * body, -g.yaw * 0.6 * body + rub * 0.05, 0);
    g.late = { kind: 'brow', i, w: arm, rub };
    P.emote('grimace', 0.5 * body).emote('weary', 0.6 * body);
  },
});

/** Lays hand i on the face once the head has turned. */
export function touchFace(P, A, L) {
  const i = L.i, s = sg(i), D = (x, y, z) => P.dir(B.head, x * s, y, z), sh = shoulder(P, i), F = frame(P);
  const el = add(sh, F.D(i, 0.0, -0.3, 0.2));
  if (L.kind === 'mouth') {
    const at = P.F('mouth', s * 0.01, -0.01, 0.035);
    return arc(P, i, L.w, () => P.hand(i, at, { f: D(-0.6, 0.8, -0.1), p: D(0, 0, -1), e: poleTo(P, i, at, el), g: [0.3, 0.25, 0.3, 0.36, 0.42, 0.15, 0.4], soft: 0.005 }));
  }
  // the heel of the hand on the brow, fingers over the forehead
  const b = P.m.face.brow, at = P.on(B.head, s * 0.015 + (L.rub || 0) * 0.006, b[1] - 0.035, b[2] + 0.012);
  arc(P, i, L.w, () => palm(P, i, at, D(0.15, 0.1, 1), D(-0.45, 1, -0.15), { at: el, g: DRAPE, gap: 0.004 }));
}

BEATS.yes = BEATS.nod;
Object.assign(BEATS, { drink, eat, toast });
LATE_ARMS.mouth = LATE_ARMS.brow = touchFace;
BEATS.headshake = (P, t, d, A) => { BEATS.no(P, t, d, A); P.emote('weary', 0.5 * hold(t, d, 0.25, 0.3)); };

// Gestures that keep their plainer form when something is in hand.
const keeps = (n, H, A) => (!!H && H.kind !== 'worn' && (n === 'offerUp' || (n === 'point' && H.kind === 'wand') || ((n === 'drink' || n === 'toast') && H.kind !== 'cup') || (n === 'eat' && H.kind !== 'food')))
  || ((LATE.has(n) || OWN.has(n)) && !A.g.free) || (n === 'slam' && !!H && H.kind !== 'worn' && H.kind !== 'cup');
// Gestures whose arm is solved after the head has turned.
const LATE = new Set(['drink', 'eat', 'toast']);
// and those that need a body of our own beneath them
const OWN = new Set(['slam', 'flinch', 'gasp', 'facepalm']);

for (const n in BEATS) {
  const mv = MOVES[n]; if (!mv?.fn) continue;
  const old = mv.fn, d = mv.dur; mv.beat = true; mv.late = LATE.has(n); mv.picks = OWN.has(n);
  mv.fn = (P, t, p, A) => {
    if (!A.g || keeps(n, A.held, A)) return old(P, t, p, A);
    // a drink fills the time the scene gave it
    if (LATE.has(n)) return BEATS[n](P, Math.min(t, A.g.sec || d), A.g.sec || d, A);
    // and a blow or a start cut short still finishes
    const D = OWN.has(n) && A.g.sec && A.g.sec < d ? Math.max(0.8, A.g.sec) : d;
    BEATS[n](P, Math.min(t, D), D, A);
  };
}
