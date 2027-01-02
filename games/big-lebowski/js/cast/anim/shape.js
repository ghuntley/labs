// Fitting captured gestures to the person and the place: how wide they may go, where they are centred, which way
// they are aimed, and the strokes (a jab, a chop, a raised finger) laid over them on stressed words.
import { B, REF, Pose } from './skeleton.js';
import { clamp, lerp, smooth, qrot, qmul, qaxis, qalign, qinvmul } from './math.js';
import { cascade, setHand } from './hands.js';
import { sample, extra } from './clips.js';

const _p = new Pose(), _v = new Float64Array(3), _q = new Float64Array(4), _q2 = new Float64Array(4);

/**
 * What a phrase does with each hand, measured once: for each, the mean place of the wrist from its shoulder while
 * engaged ([out, up, ahead], reference metres), how far it strays, and how much of the time both hands work together.
 */
export function measure(c) {
  if (c.gm) return c.gm;
  const n = Math.max(8, Math.min(40, Math.round(c.dur * 8))), H = [[], []]; let both = 0, any = 0;
  for (let k = 0; k < n; k++) {
    const t = (k + 0.5) / n * c.dur; sample(c, t, _p, REF.off[1], 1, false); REF.fk(_p, 0, 14);
    const e = [extra(c, t, 0), extra(c, t, 1)];
    if (e[0] > 0.5 && e[1] > 0.5) both++; if (e[0] > 0.5 || e[1] > 0.5) any++;
    qrot(_v, 0, REF.wq, 12, 1, 0, 0); const l = Math.hypot(_v[0], _v[2]) || 1, sx = _v[0] / l, sz = _v[2] / l;
    for (let i = 0; i < 2; i++) {
      if (e[i] < 0.5) continue;
      const L = REF.limbs[i], w = REF.wp, x = w[L.e * 3] - w[L.u * 3], y = w[L.e * 3 + 1] - w[L.u * 3 + 1], z = w[L.e * 3 + 2] - w[L.u * 3 + 2];
      H[i].push([(x * sx + z * sz) * L.s, y, z * sx - x * sz]);
    }
  }
  const gm = { both: any ? both / any : 0, hand: H.map(A => {
    if (!A.length) return null;
    const m = [0, 0, 0], sd = [0, 0, 0]; let wide = -1, far = 0;
    for (const a of A) { for (let j = 0; j < 3; j++) m[j] += a[j] / A.length; wide = Math.max(wide, a[0]); far = Math.max(far, a[2]); }
    for (const a of A) for (let j = 0; j < 3; j++) sd[j] += (a[j] - m[j]) ** 2 / A.length;
    return { m, sd: sd.map(Math.sqrt), wide, far };
  }) };
  return (c.gm = gm);
}
/** The share of an idle in which a hand is up off the side, and the moment both hang lowest. */
export function fuss(c) {
  if (c.fuss) return c.fuss;
  const n = 40; let up = 0, low = 9, at = 0;
  for (let k = 0; k < n; k++) {
    const t = k / n * c.dur; sample(c, t, _p, REF.off[1], 1, false); REF.fk(_p, 0, 14);
    const y = Math.max(REF.wp[B.handL * 3 + 1], REF.wp[B.handR * 3 + 1]) - REF.wp[B.upperChest * 3 + 1];
    if (y > -0.25) up++; if (y < low) { low = y; at = t; }
  }
  return (c.fuss = { up: up / n, at });
}
/** The same for hand i of a phrase that may be mirrored. */
export const handOf = (c, i, flip) => measure(c).hand[flip ? 1 - i : i];

// Regions gestures are drawn into. at: centre of the wrist from the shoulder [out, up, ahead]. pull: how strongly.
// size: scale of the motion about its centre. wide, high, low: soft limits.
export const SPACES = {
  open: { at: [0.0, -0.26, 0.3], pull: 0.3, size: 1, wide: 0.24, high: 0.06, low: -0.46 },
  seat: { at: [-0.02, -0.24, 0.3], pull: 0.6, size: 0.9, wide: 0.16, high: 0.02, low: -0.4 },
  table: { at: [-0.06, -0.2, 0.32], pull: 0.75, size: 0.8, wide: 0.1, high: 0.0, low: -0.32 },
  car: { at: [-0.06, -0.2, 0.28], pull: 0.75, size: 0.75, wide: 0.08, high: 0.02, low: -0.34 },
  // loose and economical: low, close, from the elbow
  loose: { at: [-0.02, -0.3, 0.27], pull: 0.8, size: 0.65, wide: 0.1, high: -0.12, low: -0.42 },
  lap: { at: [-0.03, -0.25, 0.29], pull: 0.8, size: 0.7, wide: 0.1, high: -0.08, low: -0.34 },
  shrug: { at: [0.1, -0.27, 0.24], pull: 0.85, size: 0.8, wide: 0.18, high: -0.1, low: -0.42 },
  // emphatic: out in front, toward whoever is addressed
  forthUp: { at: [-0.03, -0.05, 0.34], pull: 0.85, size: 0.8, wide: 0.16, high: 0.1, low: -0.17, dip: 0.05 },
  // strong delivery standing, high enough to read in a medium close-up
  raised: { at: [0.0, -0.1, 0.32], pull: 0.75, size: 0.9, wide: 0.22, high: 0.1, low: -0.22, dip: 0.05 },
  forth: { at: [-0.06, -0.17, 0.36], pull: 0.7, size: 0.9, wide: 0.12, high: 0.02, low: -0.34 },
};

const soft = (v, max, k = 0.08) => (v < max - k ? v : max - k + k * Math.tanh((v - max + k) / k));

/** Heading of the chest on the ground: [sx, sz] of its left axis. */
function side(S) { qrot(_v, 0, S.wq, B.upperChest * 4, 1, 0, 0); const l = Math.hypot(_v[0], _v[2]) || 1; return [_v[0] / l, _v[2] / l]; }

/** Keeps a wrist placed [out, up, ahead] of its shoulder inside `sp`, short of the far side of the body and below the chin. */
function bound(o, sp, across = 0.17) {
  o[0] = -soft(-soft(o[0], sp.wide), across);
  // the nearer the middle of the body, the lower the hand stays, clear of the face
  const high = sp.high - (sp.dip ?? 0.1) * smooth(clamp(-o[0] / 0.16, 0, 1));
  o[1] = -soft(-soft(o[1], high), -sp.low);
  o[2] = -soft(-o[2], -0.12);
  return o;
}
/** Turns an offset [out, up, ahead] about the vertical toward a listener. Turning across the body goes less far. */
function aimed(o, aim, s) {
  if (!aim) return o;
  const a = aim * s * (aim * s < 0 ? 0.45 : 1), c = Math.cos(a), n = Math.sin(a), x = o[0];
  o[0] = x * c + o[2] * n; o[2] = o[2] * c - x * n;
  return o;
}

/** Lets a raised elbow settle down and out, as elbows do in talk. */
function lower(P, i, w, k) {
  const S = P.S, L = S.limbs[i], wp = S.wp, [sx, sz] = side(S);
  const ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  let ex = wp[L.l * 3] - ox, ey = wp[L.l * 3 + 1] - oy, ez = wp[L.l * 3 + 2] - oz;
  const l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l;
  const t = w * k * smooth(clamp((ey + 0.75) / 0.5, 0, 1)); if (t < 0.01) return;
  const o = 0.45 * L.s;
  S.ik(P.pose, i, wp[L.e * 3], wp[L.e * 3 + 1], wp[L.e * 3 + 2], lerp(ex, o * sx + 0.1 * sz, t), lerp(ey, -1, t), lerp(ez, o * sz - 0.1 * sx, t), true, 1, 0);
}

/**
 * Redraws the gesture arm i is making into `sp`. mean: the phrase's centre for this hand. aim: radians to turn it
 * toward the listener. push: [out, up, ahead] added in reference metres. w: weight.
 */
export function reshape(P, i, sp, mean, w, aim = 0, size = 1, push = null) {
  if (w <= 0.01) return;
  const S = P.fk(), L = S.limbs[i], wp = S.wp, r = P.reach;
  const [sx, sz] = side(S), ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  const dx = wp[L.e * 3] - ox, dy = wp[L.e * 3 + 1] - oy, dz = wp[L.e * 3 + 2] - oz;
  const x = (dx * sx + dz * sz) * L.s / r, y = dy / r, z = (dz * sx - dx * sz) / r;
  const m = mean || sp.at, k = sp.size * size;
  const cx = lerp(m[0], sp.at[0], sp.pull), cy = lerp(m[1], sp.at[1], sp.pull), cz = lerp(m[2], sp.at[2], sp.pull);
  const o = [cx + (x - m[0]) * k, cy + (y - m[1]) * k, cz + (z - m[2]) * k];
  if (push) { o[0] += push[0]; o[1] += push[1]; o[2] += push[2]; }
  bound(aimed(bound(o, sp), aim, L.s), sp, 0.2);
  const X = lerp(x, o[0], w), Y = lerp(y, o[1], w), Z = lerp(z, o[2], w);
  // clear of a deep belly
  const mx = X * r * L.s, my = Y * r, mz = Z * r + P.deep * 0.7 * w * smooth(clamp(-X / 0.15 + 0.4, 0, 1));
  S.ikSwing(P.pose, i, ox + mx * sx - mz * sz, oy + my, oz + mx * sz + mz * sx, true);
  lower(P, i, w, sp.elbow ?? 0.6);
  const turn = aim ? aim * (aim * L.s < 0 ? 0.45 : 1) * w : 0;
  if (turn) { qaxis(_q, 0, 0, 1, 0, turn); qmul(_q2, 0, _q, 0, S.wq, L.e * 4); S.setWorld(P.pose, L.e, _q2); S.fkLimb(P.pose, L); }
}

/**
 * A gesture made from a forearm that rests on a knee or a table: the elbow stays near where it lay and the hand
 * swings up about it. rest: [x, y, z] of the resting elbow. The arm in P holds the gesture to follow.
 */
export function pivot(P, i, rest, mean, w, aim = 0, size = 1, s = 0) {
  if (w <= 0.01) return;
  const S = P.fk(), L = S.limbs[i], wp = S.wp, r = P.reach;
  let [sx, sz] = side(S);
  const ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  const dx = wp[L.e * 3] - ox, dy = wp[L.e * 3 + 1] - oy, dz = wp[L.e * 3 + 2] - oz;
  const m = mean || SPACES.seat.at, k = size * 4;
  const vx = clamp(((dx * sx + dz * sz) * L.s / r - m[0]) * k, -0.6, 0.6), vy = clamp((dy / r - m[1]) * k, -0.5, 0.6), vz = clamp(((dz * sx - dx * sz) / r - m[2]) * k, -0.5, 0.5);
  const a = aim * (aim * L.s < 0 ? 0.4 : 0.8), c = Math.cos(a), n = Math.sin(a), t = sx * c + sz * n; sz = sz * c - sx * n; sx = t;
  const D = (x, y, z) => [x * L.s * sx - z * sz, y, x * L.s * sz + z * sx];
  let d = D(-0.15 + vx, 0.55 + vy - s * 0.35, 1 + vz), l = Math.hypot(d[0], d[1], d[2]); d = d.map(v => v / l);
  // the elbow lifts a little off its rest
  let e = [rest[0] - ox, rest[1] - oy + 0.02, rest[2] - oz]; l = Math.hypot(e[0], e[1], e[2]) || 1; e = e.map(v => v / l * L.la);
  const to = [ox + e[0] + d[0] * L.lb * 0.99, oy + e[1] + d[1] * L.lb * 0.99, oz + e[2] + d[2] * L.lb * 0.99];
  P.hand(i, to, { f: [d[0], d[1] + 0.25, d[2]], p: D(-0.9, 0.45, 0), e, g: 'offer', wrist: true, w, soft: 0.01 });
}

/**
 * Eases the wrist of a gesturing hand: it follows the forearm more closely, and a palm turned flat to the ceiling
 * rolls partway back toward the body. `droop` lets the hand fall a little under its own weight.
 */
export function ease(P, i, w, roll = 0.5, follow = 0.35, droop = 0) {
  if (w <= 0.01) return;
  const S = P.fk(), L = S.limbs[i], wp = S.wp, e = L.e, l = L.l;
  let ax = wp[e * 3] - wp[l * 3], ay = wp[e * 3 + 1] - wp[l * 3 + 1], az = wp[e * 3 + 2] - wp[l * 3 + 2];
  const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al;
  qrot(_v, 0, S.wq, e * 4, L.s, 0, 0);
  const k = follow * w;
  let fx = lerp(_v[0], ax, k), fy = lerp(_v[1], ay, k) - droop * w, fz = lerp(_v[2], az, k);
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  qrot(_v, 0, S.wq, e * 4, 0, -1, 0);
  let px = _v[0], py = _v[1], pz = _v[2];
  const r = roll * w * smooth(clamp((py - 0.3) / 0.6, 0, 1));
  if (r > 0) { const [sx, sz] = side(S); px -= sx * L.s * r * 1.5; pz -= sz * L.s * r * 1.5; py -= r; }
  qalign(_q, 0, L.s, 0, 0, 0, -1, 0, fx, fy, fz, px, py, pz);
  // share the twist with the forearm
  qinvmul(_q2, 0, S.wq, l * 4, _q, 0);
  let tw = Math.atan2(_q2[0], _q2[3]) * 2; if (tw > Math.PI) tw -= 2 * Math.PI; else if (tw < -Math.PI) tw += 2 * Math.PI;
  qaxis(_q2, 0, L.db[0], L.db[1], L.db[2], tw * 0.5); qmul(P.pose.q, l * 4, P.pose.q, l * 4, _q2, 0); S.fkLimb(P.pose, L);
  S.setWorld(P.pose, e, _q); S.fkLimb(P.pose, L);
}

// ------------------------------------------------------------ strokes
// Each stroke: where the wrist is held [out, up, ahead], the way it travels into the beat, fingers, palm, shape.
// Directions are [out, up, ahead]. `rest` and `g0` are the palm and fingers between beats, for strokes that open
// only as they land. `firm` strokes take their finger shape whole.
const POINT = [0.85, 0.07, 0.92, 0.97, 1, 0, 1];
export const STROKES = {
  jab: { at: [-0.08, -0.12, 0.36], go: [0, -0.02, 0.1], f: [-0.15, 0.1, 1], p: [-1, -0.5, 0], g: POINT, firm: 1 },
  finger: { at: [-0.02, -0.2, 0.34], go: [0, -0.06, 0.05], f: [-0.1, 1, 0.45], p: [-0.9, 0, 0.7], g: POINT, firm: 1 },
  chop: { at: [-0.1, -0.18, 0.32], go: [0, -0.12, 0.03], f: [-0.2, 0.15, 1], p: [-1, 0, 0], g: 'blade', firm: 1 },
  pound: { at: [-0.08, -0.2, 0.3], go: [0, -0.11, 0.02], f: [-0.3, 0.1, 1], p: [-1, -0.3, 0], g: 'fist', firm: 1 },
  press: { at: [-0.06, -0.24, 0.32], go: [0, -0.08, 0.02], f: [-0.2, 0, 1], p: [-0.2, -1, 0], g: 'palmDown', g0: 'relaxed' },
  halt: { at: [-0.02, -0.18, 0.34], go: [0, 0, 0.07], f: [0, 1, 0.2], p: [-0.15, 0, 1], g: [0.1, 0.08, 0.1, 0.14, 0.2, 0.45, 0.15] },
  offer: { at: [-0.04, -0.26, 0.32], go: [0.02, -0.04, 0.07], f: [0, 0.15, 1], p: [-0.7, 0.75, 0.1], rest: [-1, 0.1, 0], g: 'offer', g0: 'relaxed' },
  pinch: { at: [-0.1, -0.16, 0.3], go: [0, -0.06, 0.05], f: [-0.2, 0.6, 1], p: [-1, 0, 0.3], g: 'pinch' },
  // a lazy turn of the wrist
  flick: { at: [0.0, -0.3, 0.28], go: [0.05, 0.03, 0.03], f: [0.2, 0.2, 1], p: [-0.7, 0.7, 0], rest: [-1, -0.2, 0], g: 'offer', g0: 'easy' },
  wave: { at: [-0.02, -0.26, 0.3], go: [0.08, -0.05, 0.02], f: [0.2, 0.3, 1], p: [0.2, -0.6, 0.8], rest: [-0.8, -0.5, 0.3], g: 'relaxed', g0: 'easy' },
  self: { at: [-0.16, -0.2, 0.2], go: [-0.02, 0, -0.05], f: [-1, 0.2, -0.3], p: [0, 0, -1], g: 'relaxed' },
};
export const STROKE = { preSec: 0.22, hitSec: 0.1, restSec: 0.5, gapSec: 0.4 };

/** How far into its stroke a hand is at time t, given the beats: -0.5 drawn back .. 1 landed. */
export function strokeAt(beats, t) {
  let v = 0;
  for (let k = 0; k < beats.length; k++) {
    const d = t - beats[k];
    if (d < -STROKE.preSec - STROKE.hitSec) break;
    if (d > STROKE.restSec) continue;
    if (d < -STROKE.hitSec) v = -0.5 * smooth((d + STROKE.preSec + STROKE.hitSec) / STROKE.preSec);
    else if (d < 0) { const u = 1 + d / STROKE.hitSec; v = lerp(-0.5, 1, u * u); }
    else v = 1 - smooth(d / STROKE.restSec);
    if (d < 0.1) break;
  }
  return v;
}
/** The beats worth a stroke. */
export function pickBeats(beats, from, to, gap = STROKE.gapSec) {
  const out = []; let last = -9;
  for (const b of beats || []) if (b > from + 0.25 && b < to - 0.15 && b - last > gap) { out.push(b - 0.06); last = b; }
  return out;
}

/** Lays a stroke over arm i. `keep` is how much of the captured motion beneath shows through. */
export function stroke(P, i, K, s, w, aim = 0, mean = null, keep = 0.35, lift = 0) {
  if (w <= 0.01) return;
  const S = P.fk(), L = S.limbs[i], wp = S.wp, r = P.reach;
  const [cx, cz] = side(S);
  const a = aim * (aim * L.s < 0 ? 0.45 : 1), c = Math.cos(a), n = Math.sin(a), sx = cx * c + cz * n, sz = cz * c - cx * n;
  const D = (x, y, z) => [x * L.s * sx - z * sz, y, x * L.s * sz + z * sx];
  const ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  const dx = wp[L.e * 3] - ox, dy = wp[L.e * 3 + 1] - oy, dz = wp[L.e * 3 + 2] - oz;
  const cur = [(dx * cx + dz * cz) * L.s / r, dy / r, (dz * cx - dx * cz) / r];
  // raised strokes keep to the chest and travel less far down
  const tall = lift > 0.08, y0 = tall ? Math.max(K.at[1] + lift, -0.08) : K.at[1] + lift;
  const o = aimed([K.at[0] + K.go[0] * s + (tall ? 0.04 : 0), y0 + K.go[1] * s * (tall ? 0.6 : 1), K.at[2] + K.go[2] * s], aim, L.s);
  if (mean) { const mm = aimed(mean.slice(), aim, L.s); for (let j = 0; j < 3; j++) o[j] += clamp(cur[j] - mm[j], -0.15, 0.15) * keep; }
  o[0] = -soft(-o[0], 0.2); o[1] = soft(o[1], 0.04 + Math.max(0, lift - 0.04) - (tall ? 0.05 : 0.1) * smooth(clamp(-o[0] / 0.16, 0, 1)));
  const mx = o[0] * r * L.s, mz = o[2] * r + P.deep * 0.6;
  const t = [mx * cx - mz * cz, o[1] * r, mx * cz + mz * cx];
  const tilt = K.go[1] * s * 2, open = smooth(clamp(s * 1.3 + 0.35, 0, 1));
  const p = K.rest ? [lerp(K.rest[0], K.p[0], open), lerp(K.rest[1], K.p[1], open), lerp(K.rest[2], K.p[2], open)] : K.p;
  // between beats an easy hand sags at the wrist
  const sag = K.rest ? (1 - open) * 0.25 : 0, ch = P.pose.c, gw = Math.min(1, w * 1.2);
  P.hand(i, [ox + t[0], oy + t[1], oz + t[2]], { f: D(K.f[0], K.f[1] + tilt - sag, K.f[2]), p: D(...p), e: D(0.5, -1, -0.2), wrist: true, w, soft: 0.03 });
  if (K.g0) { setHand(ch, i, K.g0, gw); setHand(ch, i, K.g, gw * open); }
  else setHand(ch, i, K.g, K.firm ? Math.min(1, w * 1.3) : w);
}
/** Settles the fingers of a hand in captured talk. */
export function talkFingers(P, i, w, loose = false, beat = 0) {
  const c = P.pose.c;
  cascade(c, i, w, loose ? 0.3 : 0.22, loose ? 0.6 : 0.9, loose ? 0.25 : 0.4);
  // fingers open a little on each stressed word
  if (beat) for (let f = 1; f < 5; f++) c[i * 7 + f] = clamp(c[i * 7 + f] - beat * w * (0.12 - f * 0.015), 0.05, 1);
}
