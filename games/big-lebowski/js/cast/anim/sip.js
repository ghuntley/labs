// Bringing things to the mouth. A drink leaves its rest upright, rises on an arc, meets the lips and tips about
// them while the head goes back with it; then it comes away, levels and is set down again. The body and head are
// posed with the gesture and the arm is solved afterwards, once the head has turned, so that the rim stays on the
// lips and the drinker need not look away from company.
import { B } from './skeleton.js';
import { clamp, lerp, qnlerp } from './math.js';
import { norm, add, sub, perp, cross, heldAs, holding, put, fwdFor, onProp, propNow, heading, before } from './holding.js';
import { mix, poleTo, shoulder } from './rest.js';

export const SIP = {
  // shares of the gesture spent lifting and lowering
  liftShare: 0.38, lowerShare: 0.34, liftMaxSec: 0.7,
  // how far each vessel tips from upright as it meets the lips and at the end of the swallow, and how far the head goes back
  // `most` is the furthest it tips against the face before the far rim meets the nose.
  glass: { meet: 0.35, tip: 0.85, head: 0.24, side: 0.25, most: 0.62, follow: 0.25 },
  bottle: { meet: 0.9, tip: 1.6, head: 0.28, side: 0.45, most: 9, follow: 0.7 },
  straw: { meet: 0.1, tip: 0.3, head: -0.1, side: 0.2, most: 9, follow: 0.4 },
  keepLook: 0.6,     // share of the turn toward company kept while drinking
  approachM: 0.07,   // the vessel comes in to the lips from this far below and before them
};

const c01 = v => clamp(v, 0, 1);
const glide = u => { u = c01(u); return u * u * u * (10 + u * (6 * u - 15)); };
// gentler in its peak speed than `glide`
const ease = u => { u = c01(u); return u * u * (3 - 2 * u); };
const kindOf = h => (h.lip ? 'straw' : h.top > 0.09 ? 'bottle' : 'glass');
const _q = new Float32Array(12);

/** The course of a drink at time t of d: `up` 0..1 to the lips, `sip` 0..1 through the swallow, `on` while at the lips. */
export function course(t, d) {
  const a = Math.min(SIP.liftMaxSec, d * SIP.liftShare), b = Math.min(SIP.liftMaxSec, d * SIP.lowerShare), end = d - b;
  const up = ease(t / a) * (1 - ease((t - end) / b));
  const u = c01((t - a * 0.85) / (end - a * 0.85 + b * 0.15));
  const sip = glide(u / 0.6) * (1 - glide((u - 0.75) / 0.25));
  return { up, sip, u, a, b, end, back: t > end, on: glide((t - a * 0.6) / (a * 0.5)) * (1 - glide((t - end + b * 0.1) / (b * 0.5))) };
}

function bend(P, pitch, yaw = 0, roll = 0) {
  const [s] = heading(P), x = pitch * s[0] - roll * s[2], z = pitch * s[2] + roll * s[0];
  P.turn(B.spine, x * 0.3, yaw * 0.3, z * 0.3); P.turn(B.chest, x * 0.35, yaw * 0.35, z * 0.35); P.turn(B.upperChest, x * 0.35, yaw * 0.35, z * 0.35);
}

/** What the body does while drinking. Leaves the arm to `reach`. */
export function drink(P, t, d, A) {
  const g = A.g, h = heldAs(A, 'cup'), kind = kindOf(h), K = SIP[kind], C = course(t, d);
  const deep = 0.92 + g.v * 0.16;
  // the head dips to meet the glass, goes back with it and settles with a swallow
  const meet = glide(t / C.a) * (1 - glide((t - C.a) / 0.3)), after = Math.sin(Math.PI * c01((t - C.end) / C.b));
  g.head[0] += 0.1 * meet - K.head * deep * C.sip + 0.05 * after;
  g.head[1] -= g.yaw * (1 - SIP.keepLook) * C.up;
  g.head[2] += 0.03 * C.sip;
  bend(P, 0.03 * meet - (kind === 'straw' ? -0.05 : 0.04) * C.sip, 0.05 * C.up);
  P.shoulder(1, 0.04 * C.up + 0.03 * C.sip, 0.08 * C.up);
  P.emote('weary', 0.35 * C.sip).emote(kind === 'straw' ? 'pout' : 'gasp', 0.25 * meet);
  g.late = { kind: 'drink', t, d, deep };
}

/** Where the hold point of vessel h goes for its rim to touch `lip`, with axis `up` and `away` leading out from the face. */
function seated(h, kind, lip, up, fwd, away) {
  if (h.lip) return sub(lip, onProp([0, 0, 0], up, fwd, h.lip));
  const r = kind === 'bottle' ? Math.min(0.012, h.r * 0.4) : h.r * 0.95;
  return add(add(lip, perp(away, up), r), up, -h.top);
}
/** The point of a vessel that meets the lips, as it is held now. */
export function rimNow(P, h) {
  const now = propNow(P, h), kind = kindOf(h);
  if (h.lip) return onProp(now.at, now.up, now.fwd, h.lip);
  const r = kind === 'bottle' ? Math.min(0.012, h.r * 0.4) : h.r * 0.95, away = awayOf(P, SIP[kind]);
  return add(add(now.at, now.up, h.top), perp(away, now.up), -r);
}
export const lipOf = (P, h) => (h && kindOf(h) === 'glass' ? P.F('mouth', 0, -0.012, 0.008) : P.F('mouth', 0, -0.004, 0.006));
/** Level frame of the head: [left, ahead]. */
function face(P) { const f = P.dir(B.head, 0, 0, 1), l = Math.hypot(f[0], f[2]) || 1, z = [f[0] / l, 0, f[2] / l]; return [[z[2], 0, -z[0]], z]; }
const inFace = (F, x, y, z) => [F[0][0] * x + F[1][0] * z, y, F[0][2] * x + F[1][2] * z];
/** The way out from the lips along which the vessel lies: ahead and a little to the right. */
function awayOf(P, K) { return norm(inFace(face(P), -Math.sin(K.side), 0, Math.cos(K.side))); }

/** A point on the way from a to b that bows out through c. */
const bow = (a, c, b, u) => mix(mix(a, c, u), mix(c, b, u), u);

/** Lays the solved arm over the one in P by w. */
function over(P, w, fn) {
  if (w <= 0.001) return;
  const q = P.pose.q; _q.set(q.subarray(44, 56));
  fn();
  if (w < 0.999) { for (let j = 0; j < 12; j += 4) qnlerp(q, 44 + j, _q, j, q, 44 + j, w); P.dirty = true; }
}

function drinkArm(P, A, L) {
  const h = heldAs(A, 'cup'), kind = kindOf(h), K = SIP[kind], C = course(L.t, L.d);
  if (C.up <= 0.001) return;
  const now = propNow(P, h), f0 = P.dir(B.handR, -1, 0, 0), e0 = P.at(B.foreArmR), sh = shoulder(P, 1);
  const F = face(P), away = awayOf(P, K), lip = lipOf(P, h);
  // tipping begins late in the lift and is undone early on the way down
  const lean = glide((C.up - 0.45) / 0.55), back = Math.asin(clamp(P.dir(B.head, 0, 0, 1)[1], -1, 1));
  const tip = Math.min(lerp(K.meet, K.tip * L.deep, C.sip), K.most + back) * lean;
  const up = norm(add(add([0, Math.cos(tip), 0], away, -Math.sin(tip)), sub(now.up, [0, 1, 0]), 1 - lean));
  // fingers run across the front of the vessel and rise as it tips
  const across = norm(cross([0, 1, 0], away));
  let f1 = kind === 'bottle' ? norm(add(add([0, 0, 0], across, 0.75), away, 0.55)) : norm(add(add([0, 0, 0], across, 0.85), away, 0.5));
  f1 = norm(add(f1, [0, 1, 0], 0.3 + tip));
  // the elbow stays low and in front, lifting only as far as the tip demands
  const e1 = add(sh, inFace(F, -0.14 - tip * 0.06, -0.32 + tip * 0.06, 0.1 + tip * 0.05)), el = mix(e0, e1, glide(C.up * 1.3));
  const place = f1 => {
    const f = norm(mix(f0, f1, glide(C.up * 1.2))), fwd = fwdFor(h, up, f), at1 = seated(h, kind, lip, up, fwd, away);
    // travel: straight up off the rest, then in from below the chin
    const near = add(add(at1, away, SIP.approachM), [0, 1, 0], -SIP.approachM * 0.8);
    const mid = mix(now.at, near, 0.5); mid[1] = lerp(now.at[1], near[1], 0.7);
    const at = bow(now.at, mix(mid, near, 0.45), at1, C.up);
    put(P, h, at, up, fwd, { e: poleTo(P, 1, at, el), soft: 0.005 });
  };
  over(P, glide(C.up * 6), () => {
    place(f1);
    // turn the vessel in the hand until the fingers follow the forearm, sparing the wrist
    const along = norm(sub(P.at(B.handR), P.at(B.foreArmR)));
    place(norm(mix(f1, along, K.follow)));
  });
}

/** A bite: the food comes up, the head goes to meet it, and chewing follows. */
export function eat(P, t, d, A) {
  const g = A.g, C = course(t, Math.min(d, 1.1)), chew = glide((t - C.end) / 0.15) * (1 - glide((t - d + 0.2) / 0.2));
  g.head[0] += 0.14 * C.up + 0.02 * Math.sin(t * 18) * chew;
  g.head[1] -= g.yaw * (1 - SIP.keepLook) * C.up;
  bend(P, 0.06 * C.up);
  P.shoulder(1, 0.03 * C.up, 0.08 * C.up);
  P.emote('gasp', 0.5 * glide((t - C.a * 0.6) / 0.15) * (1 - glide((t - C.a - 0.1) / 0.15))).emote('puff', (0.35 + 0.25 * Math.sin(t * 18)) * chew);
  g.late = { kind: 'eat', t, d };
}
function eatArm(P, A, L) {
  const C = course(L.t, Math.min(L.d, 1.1)); if (C.up <= 0.001) return;
  const F = face(P), sh = shoulder(P, 1), e0 = P.at(B.foreArmR), lip = lipOf(P);
  const e1 = add(sh, inFace(F, -0.1, -0.3, 0.15));
  if (holding(A, 'food')) {
    const h = A.held, now = propNow(P, h);
    const up1 = norm(inFace(F, 0, 1, -0.4)), fwd1 = perp(inFace(F, 0.5, 0, -1), up1);
    const at1 = add(add(lip, inFace(F, -0.2, 0, 1), h.r * 0.8), up1, -h.top * 0.45);
    const k = glide(C.up), up = norm(mix(now.up, up1, k)), fwd = perp(mix(now.fwd, fwd1, k), up);
    const at = bow(now.at, add(mix(now.at, at1, 0.6), inFace(F, 0, 0.02, 0.06)), at1, C.up);
    over(P, glide(C.up * 6), () => put(P, h, at, up, fwd, { e: poleTo(P, 1, at, mix(e0, e1, k)), soft: 0.005 }));
  } else {
    const at = add(lip, inFace(F, -0.015, -0.03, 0.06));
    over(P, C.up, () => P.hand(1, at, { f: inFace(F, 0.4, 0.6, -0.6), p: inFace(F, 0.5, 0.5, -0.7), e: poleTo(P, 1, at, e1), g: 'pinch' }));
  }
}

/** Raising a glass to someone. */
export function toast(P, t, d, A) {
  const g = A.g, k = glide(t / 0.35) * (1 - glide((t - d + 0.4) / 0.4));
  g.head[0] += 0.12 * Math.sin(Math.PI * c01((t - 0.4) / 0.5));
  bend(P, -0.03 * k, 0.06 * k); P.shoulder(1, 0.04 * k, 0.1 * k);
  P.emote('smile', 0.6 * k);
  g.late = { kind: 'toast', t, d };
}
function toastArm(P, A, L) {
  const h = heldAs(A, 'cup'), { t, d } = L, k = glide(t / 0.35) * (1 - glide((t - d + 0.4) / 0.4)); if (k <= 0.001) return;
  const now = propNow(P, h), f0 = P.dir(B.handR, -1, 0, 0), e0 = P.at(B.foreArmR), sh = shoulder(P, 1), F = face(P);
  const push = Math.sin(Math.PI * c01((t - 0.25) / 0.5));
  const at1 = add(sh, inFace(F, 0.04, -0.06 - Math.max(0, h.top - 0.08) * 0.5 + 0.03 * push, 0.36 * P.reach + 0.05 * push));
  const up = norm(mix(now.up, norm(inFace(F, 0, 1, 0.12 * push)), k)), f = norm(mix(f0, inFace(F, 0.6, 0, 1), k));
  const at = bow(now.at, add(mix(now.at, at1, 0.5), [0, 0.06, 0]), at1, k);
  over(P, glide(k * 6), () => put(P, h, at, up, fwdFor(h, up, f), { e: poleTo(P, 1, at, mix(e0, add(sh, inFace(F, -0.12, -0.3, 0.1)), k)) }));
}

export const LATE_ARMS = { drink: drinkArm, eat: eatArm, toast: toastArm };
/** Solves the arm for the gesture L begun this frame. `w` fades it. */
export function reach(P, A, L, w = 1) {
  const fn = LATE_ARMS[L.kind];
  if (w >= 0.999) return fn(P, A, L);
  if (w <= 0.01) return;
  const o = L.i === 0 ? 28 : 44, q = P.pose.q, keep = q.slice(o, o + 12); fn(P, A, L);
  for (let j = 0; j < 12; j += 4) qnlerp(q, o + j, keep, j, q, o + j, w); P.dirty = true;
}

/** A drink carried standing: low before the ribs, elbow in, riding a little with the talk. */
export function carry(P, t, A) {
  const h = heldAs(A, 'cup', 'small'), c = A.carry, [s, f] = heading(P);
  const D = (x, y, z) => [s[0] * x + f[0] * z, y, s[2] * x + f[2] * z];
  const low = (c.low ?? 0.5), talk = c.talk || 0, sway = Math.sin(t * 0.9) * 0.006 + Math.sin(t * 0.37) * 0.006;
  const at = before(P, -0.17 - low * 0.03, -0.27 - low * 0.07 + talk * 0.05 - Math.max(0, h.top - 0.08) * 0.4 + sway - (c.beat || 0) * 0.015, 0.27 + talk * 0.03);
  const up = norm(D(0.03 * Math.sin(t * 0.5), 1, 0.04 + talk * 0.04));
  put(P, h, at, up, fwdFor(h, up, D(0.5, 0, 1)), { e: D(-0.35, -1, -0.6) });
}
