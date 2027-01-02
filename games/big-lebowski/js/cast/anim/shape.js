// Fitting captured gestures to the person and the place: how wide they may go, where they are centred, which way
// they are aimed, and the strokes (a jab, a chop, a raised finger) laid over them on stressed words.
import { B, REF, Pose } from './skeleton.js';
import { clamp, lerp, smooth, qrot, qmul, qaxis } from './math.js';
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
/** The same for hand i of a phrase that may be mirrored. */
export const handOf = (c, i, flip) => measure(c).hand[flip ? 1 - i : i];

// Regions gestures are drawn into. at: centre of the wrist from the shoulder [out, up, ahead]. pull: how strongly.
// size: scale of the motion about its centre. wide, high, low: soft limits.
export const SPACES = {
  open: { at: [0.02, -0.24, 0.3], pull: 0.25, size: 1, wide: 0.24, high: 0.08, low: -0.46 },
  seat: { at: [-0.02, -0.24, 0.3], pull: 0.6, size: 0.9, wide: 0.16, high: 0.02, low: -0.4 },
  table: { at: [-0.06, -0.2, 0.32], pull: 0.75, size: 0.8, wide: 0.1, high: 0.0, low: -0.32 },
  car: { at: [-0.06, -0.2, 0.28], pull: 0.75, size: 0.75, wide: 0.08, high: 0.02, low: -0.34 },
  // loose and economical: low, close, from the elbow
  loose: { at: [-0.02, -0.3, 0.27], pull: 0.8, size: 0.65, wide: 0.1, high: -0.12, low: -0.42 },
  lap: { at: [-0.03, -0.25, 0.29], pull: 0.8, size: 0.7, wide: 0.1, high: -0.08, low: -0.34 },
  // emphatic: out in front, toward whoever is addressed
  forth: { at: [-0.08, -0.16, 0.36], pull: 0.7, size: 0.95, wide: 0.1, high: 0.08, low: -0.34 },
};

const soft = (v, max, k = 0.08) => (v < max - k ? v : max - k + k * Math.tanh((v - max + k) / k));

/** Heading of the chest on the ground: [sx, sz] of its left axis. */
function side(S) { qrot(_v, 0, S.wq, B.upperChest * 4, 1, 0, 0); const l = Math.hypot(_v[0], _v[2]) || 1; return [_v[0] / l, _v[2] / l]; }

/**
 * Redraws the gesture arm i is making into `sp`. mean: the phrase's centre for this hand. aim: radians to turn it
 * toward the listener. push: [out, up, ahead] added in reference metres. w: weight.
 */
export function reshape(P, i, sp, mean, w, aim = 0, size = 1, push = null) {
  if (w <= 0.01) return;
  const S = P.fk(), L = S.limbs[i], wp = S.wp, r = P.reach;
  const [sx, sz] = side(S), ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  const dx = wp[L.e * 3] - ox, dy = wp[L.e * 3 + 1] - oy, dz = wp[L.e * 3 + 2] - oz;
  let x = (dx * sx + dz * sz) * L.s / r, y = dy / r, z = (dz * sx - dx * sz) / r;
  const m = mean || sp.at, k = sp.size * size;
  const cx = lerp(m[0], sp.at[0], sp.pull), cy = lerp(m[1], sp.at[1], sp.pull), cz = lerp(m[2], sp.at[2], sp.pull);
  let X = cx + (x - m[0]) * k, Y = cy + (y - m[1]) * k, Z = cz + (z - m[2]) * k;
  X = soft(X, sp.wide); Y = -soft(-soft(Y, sp.high), -sp.low);
  X = -soft(-X, 0.2); Z = -soft(-Z, -0.12);
  if (push) { X += push[0]; Y += push[1]; Z += push[2]; }
  x = lerp(x, X, w); y = lerp(y, Y, w); z = lerp(z, Z, w);
  // clear of a deep belly
  let mx = x * r * L.s, my = y * r, mz = z * r + P.deep * 0.7 * w * smooth(clamp(-x / 0.15 + 0.4, 0, 1));
  let tx = mx * sx - mz * sz, tz = mx * sz + mz * sx;
  // turning across the body goes less far than turning out
  aim *= aim * L.s < 0 ? 0.5 : 1;
  if (aim) { const c = Math.cos(aim * w), s = Math.sin(aim * w), a = tx * c + tz * s; tz = tz * c - tx * s; tx = a; }
  // keep the elbow down and in as the hand comes in
  S.ikSwing(P.pose, i, ox + tx, oy + my, oz + tz, true);
  if (aim) { qaxis(_q, 0, 0, 1, 0, aim * w); qmul(_q2, 0, _q, 0, S.wq, L.e * 4); S.setWorld(P.pose, L.e, _q2); S.fkLimb(P.pose, L); }
}

// ------------------------------------------------------------ strokes
// Each stroke: where the wrist is held [out, up, ahead], the way it travels into the beat, fingers, palm, shape.
// Directions are [out, up, ahead].
export const STROKES = {
  jab: { at: [-0.1, -0.1, 0.36], go: [0, -0.02, 0.1], f: [-0.15, 0.1, 1], p: [-1, -0.5, 0], g: 'point' },
  finger: { at: [-0.06, -0.1, 0.3], go: [0, -0.07, 0.05], f: [-0.1, 1, 0.35], p: [-0.6, 0, 1], g: 'point' },
  chop: { at: [-0.1, -0.18, 0.32], go: [0, -0.12, 0.03], f: [-0.2, 0.15, 1], p: [-1, 0, 0], g: 'knife' },
  pound: { at: [-0.08, -0.2, 0.3], go: [0, -0.11, 0.02], f: [-0.3, 0.1, 1], p: [-1, -0.3, 0], g: 'fist' },
  press: { at: [-0.06, -0.24, 0.32], go: [0, -0.08, 0.02], f: [-0.2, 0, 1], p: [0, -1, 0], g: 'flat' },
  halt: { at: [-0.04, -0.12, 0.34], go: [0, 0, 0.07], f: [0, 1, 0.2], p: [0, 0, 1], g: 'open' },
  offer: { at: [-0.04, -0.26, 0.32], go: [0.02, -0.04, 0.07], f: [0, 0.1, 1], p: [-0.4, 1, 0], g: [0.15, 0.12, 0.15, 0.2, 0.25, 0.4, 0.2] },
  pinch: { at: [-0.1, -0.16, 0.3], go: [0, -0.06, 0.05], f: [-0.2, 0.6, 1], p: [-1, 0, 0.3], g: 'pinch' },
  // a lazy turn of the wrist
  flick: { at: [0.0, -0.3, 0.28], go: [0.05, 0.02, 0.03], f: [0.2, 0.15, 1], p: [-0.5, 0.8, 0], g: [0.2, 0.15, 0.2, 0.28, 0.35, 0.4, 0.2] },
  wave: { at: [-0.02, -0.26, 0.3], go: [0.08, -0.05, 0.02], f: [0.2, 0.3, 1], p: [0.2, -0.6, 0.8], g: 'relaxed' },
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
  let [sx, sz] = side(S);
  aim *= aim * L.s < 0 ? 0.5 : 1;
  if (aim) { const c = Math.cos(aim), n = Math.sin(aim), a = sx * c + sz * n; sz = sz * c - sx * n; sx = a; }
  const D = (x, y, z) => [x * L.s * sx - z * sz, y, x * L.s * sz + z * sx];
  const ox = wp[L.u * 3], oy = wp[L.u * 3 + 1], oz = wp[L.u * 3 + 2];
  const dx = wp[L.e * 3] - ox, dy = wp[L.e * 3 + 1] - oy, dz = wp[L.e * 3 + 2] - oz;
  const cur = [(dx * sx + dz * sz) * L.s / r, dy / r, (dz * sx - dx * sz) / r];
  const o = [0, 1, 2].map(j => K.at[j] + K.go[j] * s + (mean ? clamp(cur[j] - mean[j], -0.15, 0.15) * keep : 0));
  o[1] += lift;
  const t = D(o[0] * r, o[1] * r, o[2] * r + P.deep * 0.6);
  const to = [lerp(ox + dx, ox + t[0], w), lerp(oy + dy, oy + t[1], w), lerp(oz + dz, oz + t[2], w)];
  const tilt = K.go[1] * s * 2;
  P.hand(i, to, { f: D(K.f[0], K.f[1] + tilt, K.f[2]), p: D(...K.p), e: D(0.5, -1, -0.2), g: K.g, wrist: true, w, soft: 0.03 });
}
