// Standing about: whole-body idles under each resting pose, shifting weight, breathing and small business.
import * as THREE from '../vendor/three.module.min.js';
import { BONES, B, Pose, sample, meanOf } from './pose.js';
import { clamp, sm, mix } from './poser.js';
import { REF, unlike } from './fit.js';
import { REST } from './acting.js';

export const IDLE = {
  body: 0.85,            // share of a take's stance adopted
  skirtLegs: 0.4,
  authored: [0.25, 1],   // share of the authored hand placement on like and unlike bodies
  life: 1.2,             // restlessness added to authored hands
  stagger: 0.25,         // how far one hand trails the other into a pose
  shiftSec: [4, 9], shiftRate: 1.8, shift: 0.035, shiftRollRad: 0.05,
  breathHz: 0.26, breathRad: 0.018, breathShrugRad: 0.02,
  fidgetW: 0.9, fidgetSec: [5, 11], seatFidgetSec: [7, 14],
};

const v = (n, k = 2) => [n, ...Array.from({ length: k - 1 }, (_, i) => `r_${n}_${i + 2}`)].map((s, i) => (i ? s : 'r_' + s));
// authored: extra pull toward the authored hands. Hands that must meet the body lean on it.
const TAKES = {
  free: { src: v('free', 4) }, akimbo: { src: v('akimbo'), a: 0.3 }, hipL: { src: v('hipL'), a: 0.3 }, hipR: { src: v('hipR'), a: 0.3 },
  clasp: { src: v('clasp') }, wring: { src: v('wring'), life: 1.6 }, fold: { src: v('fold'), a: 0.2 }, behind: { src: v('behind'), a: 0.3 },
  belt: { src: v('belt'), a: 0.4 }, lapels: { src: v('lapels'), a: 0.5 }, belly: { src: v('belly'), a: 0.6 }, fists: { src: v('fists'), a: 0 },
  chin: { src: v('chin'), a: 0.3 }, hug: { src: v('hug'), a: 0.2 }, heart: { src: v('heart'), a: 0.3 }, slump: { src: v('slump') },
  braced: { src: v('braced'), a: 0.3 }, ready: { src: v('ready'), a: 0.3 },
};
export const REST_TAKES = TAKES;
// How some characters stand when their hands are free.
const CARRIAGE = { farquaad: 'lofty', captain: 'lofty', hood: 'lofty', oldwoman: 'stoop', geppetto: 'stoop', witch: 'stoop' };

export function takeFor(pup, name, n = 0) {
  const T = TAKES[name]; if (!T) return null;
  const list = name === 'free' && CARRIAGE[pup.c.who] ? v(CARRIAGE[pup.c.who]) : T.src;
  return pup.clip(list[(n + Math.floor(pup.seed * 13)) % list.length]);
}

const D = new Pose(), E = new Pose(), M_ = new Pose(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const mask = BONES.map(() => 0), ARMS_ONLY = BONES.map((b, i) => (i >= 6 && i < 14 ? 1 : 0));
const fl = new THREE.Vector3(), fr = new THREE.Vector3(), pole = new THREE.Vector3(), FWD = new THREE.Vector3(0, 0, 1);
const FIT = { head: 0.8 }, NOHEAD = { head: 0 };

// Evaluate one resting pose over P into out.
function pose(pup, name, n, P, out) {
  const R = REST[name], T = TAKES[name], c = takeFor(pup, name, n), S = pup.S, t = pup.t + n * 3.1;
  out.copy(P);
  if (!c) { if (R.arms) R.fn(pup.poser.begin(out, pup.c), t, pup.c); return out; }
  pup.take(c, t, D, R.arms ? (name === 'chin' ? FIT : NOHEAD) : false);
  const legs = S.legless ? 0 : S.skirt ? IDLE.skirtLegs : IDLE.body;
  for (let i = 0; i < BONES.length; i++) mask[i] = i === 0 || i >= 14 ? legs : i < 6 ? IDLE.body : R.arms ? (R.arms & (i < 10 ? 1 : 2) ? 1 : 0.6) : 1;
  out.blend(D, 1, mask);
  if (R.arms) {
    const k = clamp(mix(...IDLE.authored, sm(0.1, 0.7, unlike(S))) + (T.a || 0) * 0.5);
    if (k > 0.02) {
      E.copy(out); R.fn(pup.poser.begin(E, pup.c), t, pup.c);
      const am = ARMS_MASK(R.arms); out.blend(E, k, am);
      // Keep the take's restlessness in authored hands.
      const M = meanOf(c); sample(null, c, t, M_, REF); const s = (T.life || IDLE.life) * k;
      for (let i = 7; i < 14; i++) {
        if (!am[i] || i === 10) continue;
        q1.copy(M.q[i]).invert().premultiply(M_.q[i]);
        const a = 2 * Math.acos(Math.min(1, Math.abs(q1.w))); if (a < 1e-4) continue;
        out.q[i].premultiply(q2.identity().slerp(q1, Math.min(1, s * 0.15 * Math.tanh(a / 0.15) / a)));
      }
    }
  }
  return out;
}
const AM = [1, 2, 3].map(b => ARMS_ONLY.map((w, i) => (w && b & (i < 10 ? 1 : 2) ? 1 : 0)));
const ARMS_MASK = b => AM[b - 1];

const O1 = new Pose(), O2 = new Pose();
// Lay the current resting pose over P, crossing over from the one before.
export function restOver(pup, P, w) {
  const R = pup.rest, k = sm(0, 1, R.w) * w; if (k < 0.01) return;
  pose(pup, R.name, R.n || 0, P, O1);
  if (R.was && R.x < 1) {
    pose(pup, R.was, R.wasN || 0, P, O2);
    const s = IDLE.stagger, lead = R.n & 1 ? 6 : 10;
    for (let i = 0; i < BONES.length; i++) {
      const arm = i >= 6 && i < 14, late = arm && (i < 10 ? 6 : 10) !== lead;
      mask[i] = arm ? sm(late ? s : 0, late ? 1 : 1 - s, R.x) : sm(0, 1, R.x);
    }
    O2.blend(O1, 1, mask); O1.copy(O2);
    // Hands pass round the body on their way behind the back.
    if ((R.was === 'behind') !== (R.name === 'behind')) {
      const S = pup.S.fk(O1, 0, 14), e = Math.sin(R.x * Math.PI);
      for (const s of 'LR') {
        fl.copy(S.P[s === 'L' ? B.handL : B.handR]); fl.x += (s === 'L' ? 1 : -1) * e * (S.wide * 0.9 + S.arm * 0.2);
        S.reach(O1, 'arm' + s, fl, pole.set(s === 'L' ? 1 : -1, -0.5, -0.5), 1, true, true);
      }
    }
  }
  P.blend(O1, k);
}

// Move on to another resting pose.
export function changeRest(pup, name) {
  const R = pup.rest;
  if (R.w > 0.05 && !pup.fresh) { R.was = R.name; R.wasN = R.n || 0; R.x = 0; } else { R.was = null; R.x = 1; R.w = 0; }
  R.name = name; R.n = (R.n || 0) + 1; R.next = null;
}

// Weight wanders from foot to foot.
const RESTLESS = { rage: 1.6, cross: 1.3, fear: 1.8, shy: 1.6, joy: 1.5, shock: 1.3, sad: 0.6, weary: 0.7, tender: 0.7, firm: 0.8 };
export function shiftWeight(pup, P, dt, w) {
  const S = pup.S, r = pup.acting, W = pup.weight ||= { at: 0, to: (pup.seed - 0.5) * 1.6, left: mix(...IDLE.shiftSec, r()) };
  const busy = RESTLESS[pup.mood?.id] || 1;
  if ((W.left -= dt * busy) < 0) { W.left = mix(...IDLE.shiftSec, r()); W.to = (W.to > 0 ? -1 : 1) * (0.4 + 0.6 * r()); }
  W.at += (W.to - W.at) * (1 - Math.exp(-IDLE.shiftRate * dt));
  const k = W.at * w * (S.skirt ? 0.6 : 1); if (Math.abs(k) < 0.01 || S.legless) return;
  S.fk(P); fl.copy(S.P[B.footL]); fr.copy(S.P[B.footR]);
  P.h.x += k * IDLE.shift * S.leg; P.h.y -= Math.abs(k) * 0.008 * S.leg;
  // The loaded hip rises and the shoulders answer.
  const roll = k * IDLE.shiftRollRad;
  P.add(0, 0, 0, roll); P.add(B.spine, 0, 0, -roll * 0.7); P.add(B.chest, 0, 0, -roll * 0.6); P.add(B.head, 0, 0, roll * 0.3);
  S.fk(P);
  S.reach(P, 'legL', fl, S.bend(pole, 'legL').add(FWD), 1, true, true);
  S.reach(P, 'legR', fr, S.bend(pole, 'legR').add(FWD), 1, true, true);
}

// [rate, depth] of breathing by mood.
const BREATH = { rage: [1.7, 1.8], cross: [1.3, 1.4], fear: [2, 1.5], shy: [1.4, 1.1], shock: [1.5, 1.4], joy: [1.3, 1.2], sad: [0.8, 1.5], weary: [0.8, 1.7], tender: [0.85, 1.1], firm: [1.1, 1.2] };
export function breathe(pup, O, dt) {
  const b = pup.breath ||= { ph: pup.seed * 6, rate: 1, depth: 1 }, [rate, depth] = BREATH[pup.mood?.id] || (pup.exert > 0.1 ? [1 + pup.exert, 1 + pup.exert] : [1, 1]);
  const k = 1 - Math.exp(-1.5 * dt); b.rate += (rate - b.rate) * k; b.depth += (depth - b.depth) * k;
  b.ph += dt * IDLE.breathHz * (pup.style === 'ogre' ? 0.8 : pup.style === 'short' ? 1.2 : 1) * b.rate * 6.283;
  // In a little quicker than out.
  const s = Math.sin(b.ph + 0.35 * Math.sin(b.ph)) * b.depth;
  O.add(B.chest, -IDLE.breathRad * 0.6 * s); O.add(B.chest2, -IDLE.breathRad * 0.4 * s); O.add(B.neck, IDLE.breathRad * 0.5 * s);
  O.add(B.clavL, 0, 0, IDLE.breathShrugRad * s); O.add(B.clavR, 0, 0, -IDLE.breathShrugRad * s);
  pup.exert = clamp((pup.exert || 0) + (pup.speed / pup.S.stride > 3.5 ? dt * 0.15 : -dt * 0.08));
}

// Small business. `arms`: needs free hands.
const F = (n, lay, o) => ({ src: n, lay, perf: true, legs: 0.6, arms: lay !== 'A', ...o });
export const FIDGET = {
  glance: F(['f_glance', 'f_glance_2'], 'A'), neck: F('f_neck', 'A'), shift: F('f_shift', 'A', { legs: 1 }),
  loosen: F('f_loosen', 'B'), rub: F('f_rub', 'R'), dust: F('f_dust', 'R', { fit: { head: 0.3 } }), cough: F('f_cough', 'R', { face: ['effort', 0.5] }),
  pat: F('f_pat', 'R', { fit: { head: 0 }, face: ['smile', 0.6] }), knuckles: F('f_knuckles', 'B', { fit: { head: 0 } }),
  sglance: F('f_sglance', 'A'), srub: F('f_srub', 'R'), shair: F('f_shair', 'R'), sshrug: F('f_sshrug', 'B', { fit: NOHEAD }),
  syawn: F('f_syawn', 'R', { face: u => ['sleep', 0.7, Math.sin(u * Math.PI) * 0.8] }),
};
export const FIDGETS = {
  m: 'glance neck loosen rub dust shift cough scratch stretch sigh shrug', f: 'glance glance shift rub dust fix_hair sigh neck',
  ogre: 'pat knuckles loosen neck scratch burp stretch sniff yawn glance', short: 'dust rub glance neck scoff fix_hair loosen', stiff: 'glance neck',
  seat: 'sglance srub shair sshrug syawn sglance',
};
for (const k in FIDGETS) FIDGETS[k] = FIDGETS[k].split(' ');

// Feet stay where they were set down while the body shifts above them, and step over when left behind.
// Works in world space so that turning on the spot steps too.
export const FEET = { stepAt: 0.16, turnAt: 0.6, stepSec: 0.32, lift: 0.08, snap: 0.8, inRate: 8, outRate: 10 };
export function lockFeet(pup, O, a, scale, dt, on) {
  const S = pup.S, L = pup.locks ||= { w: 0, f: [0, 1].map(() => ({ x: 0, z: 0, yaw: 0, fx: 0, fz: 0, fy: 0, u: 1 })) };
  const was = L.w; L.w = clamp(L.w + (on ? dt * FEET.inRate : -dt * FEET.outRate));
  if (L.w <= 0 || S.legless) return;
  const cs = Math.cos(a.yaw), sn = Math.sin(a.yaw), leg = S.leg * scale;
  for (let i = 0; i < 2; i++) {
    const s = i ? 'R' : 'L', F = L.f[i], other = L.f[1 - i], p = S.P[LEG_[i]];
    const wx = a.pos[0] + (p.x * cs + p.z * sn) * scale, wz = a.pos[2] + (-p.x * sn + p.z * cs) * scale;
    let d = Math.hypot(wx - F.x, wz - F.z) / leg;
    if (was <= 0 || d > FEET.snap) { F.x = wx; F.z = wz; F.yaw = a.yaw; F.u = 1; d = 0; }
    const tw = Math.atan2(Math.sin(a.yaw - F.yaw), Math.cos(a.yaw - F.yaw));
    if (on && F.u >= 1 && other.u >= 1 && (d > FEET.stepAt || Math.abs(tw) > FEET.turnAt || (L.settle && d > FEET.stepAt * 0.4))) {
      const od = Math.hypot(other.wx - other.x, other.wz - other.z) / leg;
      if (!(od > d * 1.2)) { F.fx = F.x; F.fz = F.z; F.fy = F.yaw; F.u = 0; L.settle = true; }
    }
    F.wx = wx; F.wz = wz;
    let lift = 0;
    if (F.u < 1) {
      F.u = Math.min(1, F.u + dt / FEET.stepSec); const e = sm(0, 1, F.u);
      F.x = mix(F.fx, wx, e); F.z = mix(F.fz, wz, e); F.yaw = F.fy + Math.atan2(Math.sin(a.yaw - F.fy), Math.cos(a.yaw - F.fy)) * e; lift = Math.sin(F.u * Math.PI) * FEET.lift * S.leg;
    }
    const dx = (F.x - a.pos[0]) / scale, dz = (F.z - a.pos[2]) / scale;
    fl.set(dx * cs - dz * sn, p.y + lift, dx * sn + dz * cs);
    if (fl.distanceToSquared(p) > 1e-8) S.reach(O, 'leg' + s, fl, S.bend(pole, 'leg' + s).add(FWD), L.w, true, true);
  }
  if (L.settle && L.f.every(F => F.u >= 1 && Math.hypot(F.wx - F.x, F.wz - F.z) / leg < FEET.stepAt * 0.4)) L.settle = false;
}
const LEG_ = [B.footL, B.footR];
