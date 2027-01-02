// Finger poses. Each pose is 7 channels: curl of thumb, index, middle, ring, pinky (0 straight, 1 fist),
// spread (0 together, 1 fanned) and thumb opposition (0 beside the palm, 1 across it).
import { qaxis, qmul, qeuler, qexp, qfromto, qinvmul, qnlerp, clamp, lerp, smooth, noise } from './math.js';
import { HC } from './skeleton.js';

export const HAND_POSES = {
  relaxed: [0.3, 0.24, 0.33, 0.42, 0.5, 0.18, 0.3],
  fist: [0.75, 1, 1, 1, 1, 0, 1],
  open: [0.05, 0.04, 0.04, 0.06, 0.08, 0.8, 0.05],
  grip: [0.55, 0.62, 0.66, 0.7, 0.74, 0.05, 0.85],
  point: [0.7, 0.02, 0.95, 1, 1, 0, 0.9],
  knife: [0.3, 0, 0, 0, 0, 0, 0.55],
  claw: [0.45, 0.5, 0.5, 0.52, 0.55, 1, 0.6],
  trigger: [0.45, 0.3, 0.75, 0.8, 0.85, 0, 0.7],
  // extras used by clips
  loose: [0.5, 0.6, 0.65, 0.7, 0.75, 0.05, 0.7],
  cup: [0.2, 0.3, 0.32, 0.34, 0.36, 0.1, 0.5],
  pinch: [0.5, 0.5, 0.4, 0.45, 0.5, 0.2, 1],
  // thumb and forefinger closed on something fine, the other fingers tucked loosely
  nip: [0.15, 0.48, 0.56, 0.62, 0.68, 0, 0.45],
  flat: [0.1, 0.05, 0.05, 0.07, 0.1, 0.2, 0.2],
  hook: [0.5, 0.75, 0.8, 0.85, 0.9, 0.1, 0.4],
  beckon: [0.3, 0.85, 0.9, 0.9, 0.9, 0.05, 0.5],
  two: [0.7, 0.03, 0.03, 1, 1, 0.1, 0.9],
  smoke: [0.4, 0.15, 0.18, 0.6, 0.7, 0.3, 0.5],
  type: [0.3, 0.35, 0.35, 0.38, 0.4, 0.5, 0.4],
  phone: [0.35, 0.45, 0.5, 0.55, 0.6, 0.1, 0.8],
  glass: [0.35, 0.42, 0.45, 0.48, 0.52, 0.05, 0.75],
  ball: [0.3, 0.3, 0.5, 0.5, 0.35, 0.5, 0.6],
  thumb: [0.0, 1, 1, 1, 1, 1.0, 0.0],
  splay: [0.1, 0.1, 0.1, 0.12, 0.15, 1, 0.1],
  can: [0.25, 0.3, 0.32, 0.34, 0.38, 0.3, 0.6],
  // fingers flat behind a page, thumb across its face
  page: [0.1, 0.12, 0.14, 0.18, 0.22, 0.0, 0.35],
  wand: [0.25, 0.5, 0.55, 0.6, 0.65, 0.1, 0.7],
  ok: [0.5, 0.6, 0.1, 0.1, 0.12, 0.5, 1],
  // hands in talk: offered open, and hanging easy between gestures
  offer: [0.2, 0.16, 0.24, 0.33, 0.42, 0.3, 0.3],
  easy: [0.3, 0.3, 0.4, 0.5, 0.58, 0.15, 0.4],
  // a firm hand held edge on, and one pressed flat
  blade: [0.3, 0.06, 0.08, 0.11, 0.15, 0.1, 0.5],
  palmDown: [0.15, 0.08, 0.11, 0.15, 0.2, 0.3, 0.25],
};

export const FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const FINGER_BONES = ['L', 'R'].map(s => FINGERS.flatMap(f => [1, 2, 3].map(i => f + i + s)));

const J = [1.45, 1.75, 1.15];           // full curl per joint, radians
const SPREAD = [0, 0.22, 0.04, -0.12, -0.3];
const _a = new Float64Array(4), _b = new Float64Array(4);

// The thumb of a clenched hand, folded across the outside of the fingers. Given as the way each of its three
// bones points in the frame of the left hand, against the way they point at rest.
function folded(side, dirs) {
  const s = side ? -1 : 1, rest = [[0.8, -0.12, 0.57], [0.86, 0, 0.51], [0.86, 0, 0.51]], out = new Float64Array(12), W = [0, 1, 2].map(() => new Float64Array(4));
  const u = v => { const l = Math.hypot(...v); return [v[0] / l * s, v[1] / l, v[2] / l]; };
  for (let j = 0; j < 3; j++) { qfromto(W[j], 0, ...u(rest[j]), ...u(dirs[j])); if (j) qinvmul(out, j * 4, W[j - 1], 0, W[j], 0); else out.set(W[0], 0); }
  return out;
}
const CLENCH = [0, 1].map(i => folded(i, [[0.78, -0.5, 0.38], [0.6, -0.45, -0.66], [0.15, -0.1, -1]]));

// ------------------------------------------------------------ empty hands
// Directions of the thumb's three bones in the frame of the left hand, for the places an empty thumb goes.
const THUMB = {
  flat: [[0.84, -0.2, 0.5], [0.95, -0.12, 0.28], [0.98, -0.08, 0.18]],     // beside the palm
  wide: [[0.74, -0.22, 0.64], [0.8, -0.12, 0.58], [0.84, -0.05, 0.54]],    // spread away from it
  rest: [[0.85, -0.34, 0.4], [0.94, -0.32, 0.12], [0.92, -0.36, -0.12]],    // hanging near the forefinger
  under: [[0.8, -0.58, 0.14], [0.82, -0.5, -0.28], [0.7, -0.4, -0.6]],     // brought round beneath the fingers
  fist: [[0.76, -0.56, 0.33], [0.7, -0.42, -0.58], [0.3, -0.05, -0.95]],   // across the outside of the fingers
  tuck: [[0.8, -0.54, 0.26], [0.74, -0.48, -0.47], [0.45, -0.2, -0.87]],   // against the middle finger while pointing
};
const REST_T = [[0.8, -0.12, 0.57], [0.86, 0, 0.51], [0.86, 0, 0.51]].map(v => { const l = Math.hypot(...v); return v.map(x => x / l); });
for (const k in THUMB) THUMB[k] = THUMB[k].map(v => { const l = Math.hypot(...v); return v.map(x => x / l); });
// Full bend of each joint in a fist, per finger. The middle and ring fingers of this rig have long middle bones,
// so they close less far before their tips meet the palm.
const SHUT = [null, [1.6, 1.6, 1.1], [1.5, 1.62, 1.05], [1.5, 1.6, 1.05], [1.55, 1.62, 1.1]];
// How far each finger leans toward the middle of the hand as it curls, and rolls in to cup the palm.
const GATHER = [0, -0.07, 0, 0.05, 0.12], CUP = [0, 0.08, 0, -0.1, -0.22];
const _d = [0, 1, 2].map(() => [0, 0, 0]), _w = [0, 1, 2].map(() => new Float64Array(4)), _f = new Float64Array(60), _c = new Float64Array(4);
const toward = (T, k) => { if (k <= 0) return; for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) _d[j][a] += (T[j][a] - _d[j][a]) * k; };

function freePose(out, c, at, side) {
  const s = side ? -1 : 1, spread = c[at + 5], opp = c[at + 6], tc = c[at];
  const mean = (c[at + 1] + c[at + 2] + c[at + 3] + c[at + 4]) / 4;
  // thumb
  for (let j = 0; j < 3; j++) for (let a = 0; a < 3; a++) _d[j][a] = THUMB.flat[j][a];
  toward(THUMB.rest, smooth(tc / 0.35 + mean * 0.6));
  toward(THUMB.wide, smooth((spread - 0.3) / 0.6) * (1 - smooth(mean / 0.6)));
  toward(THUMB.under, smooth((opp - 0.3) / 0.7) * 0.8 + smooth((tc - 0.35) / 0.5) * 0.2);
  const shut = smooth((Math.min(c[at + 2], c[at + 3]) - 0.62) / 0.25) * smooth((tc - 0.35) / 0.25);
  if (shut > 0) { toward(THUMB.fist, shut); toward(THUMB.tuck, shut * smooth((c[at + 2] - c[at + 1] - 0.3) / 0.4)); }
  const roll = 0.35 + opp * 0.5 + shut * 0.3;
  qexp(_c, 0, REST_T[0][0] * roll, REST_T[0][1] * roll * s, REST_T[0][2] * roll * s);
  for (let j = 0; j < 3; j++) {
    const d = _d[j], l = Math.hypot(d[0], d[1], d[2]) || 1, r = REST_T[j];
    qfromto(_a, 0, r[0] * s, r[1], r[2], d[0] / l * s, d[1] / l, d[2] / l);
    qmul(_w[j], 0, _a, 0, _c, 0);
    if (j) qinvmul(out, j * 4, _w[j - 1], 0, _w[j], 0); else out.set(_w[0], 0);
  }
  for (let f = 1; f < 5; f++) {
    const k = clamp(c[at + f], 0, 1), J3 = SHUT[f];
    // an easy hand bends at every joint; closing, the middle joint leads and the last follows it
    const c1 = k * (0.85 + 0.15 * k), c2 = Math.min(1, k * (1.2 - 0.2 * k)), c3 = c2 * (0.75 + 0.25 * k);
    const g = smooth(k * 1.6), sp = SPREAD[f] * 0.8 * (spread - 0.15) * (1 - k * 0.85) + GATHER[f] * g * (1 - 0.5 * smooth((k - 0.7) / 0.3));
    qaxis(_a, 0, 0, 1, 0, -sp * s);
    qaxis(_b, 0, 0, 0, 1, -J3[0] * c1 * s);
    qmul(out, f * 12, _a, 0, _b, 0);
    qaxis(_b, 0, 1, 0, 0, CUP[f] * g); qmul(out, f * 12, out, f * 12, _b, 0);
    qaxis(out, f * 12 + 4, 0, 0, 1, -J3[1] * c2 * s);
    qaxis(out, f * 12 + 8, 0, 0, 1, -J3[2] * c3 * s);
  }
  return out;
}

// Write 15 local rotations for one hand into out (60 floats). side 0 = left, 1 = right.
// `free` 1 poses an empty hand; 0 keeps the grip that held props were fitted to.
export function fingerPose(out, c, at, side, free = 0) {
  if (free >= 0.999) return freePose(out, c, at, side);
  gripPose(out, c, at, side);
  if (free > 0.001) { freePose(_f, c, at, side); for (let j = 0; j < 60; j += 4) qnlerp(out, j, out, j, _f, j, free); }
  return out;
}

// The cascade of an easy hand: each finger curls a little further than the one before.
const FALL = [-0.13, -0.04, 0.05, 0.12];
/**
 * Settles captured or loosely posed fingers into a natural cascade. Keeps how open the hand is overall and a
 * deliberate point, and draws the rest toward an even fall from forefinger to little finger.
 * floor: the least curl. most: the greatest. keep: share of the captured differences kept.
 */
export function cascade(c, side, w = 1, floor = 0.2, most = 0.75, keep = 0.35) {
  if (w <= 0.001) return;
  const at = side * HC, a = c[at + 1], b = c[at + 2], d = c[at + 3], e = c[at + 4], mean = (a + b + d + e) / 4;
  const m = clamp(mean, floor, most), fall = clamp(1.3 - Math.abs(m - 0.4) * 2, 0.35, 1);
  // a forefinger held well out from a closed hand is pointing
  const points = smooth((b - a - 0.3) / 0.25) * smooth((b - 0.45) / 0.2);
  let prev = -1;
  for (let f = 0; f < 4; f++) {
    const v = c[at + 1 + f];
    let t = m + FALL[f] * fall + clamp(v - mean - FALL[f], -0.3, 0.3) * keep;
    if (f > 0 && t < prev + 0.02 * fall) t = prev + 0.02 * fall;
    prev = t;
    if (points > 0) t = lerp(t, f ? Math.max(v, 0.8) : v, points);
    c[at + 1 + f] = lerp(v, clamp(t, 0, 1), w);
  }
  c[at] = lerp(c[at], clamp(0.12 + m * 0.7 + points * 0.3, 0.15, 0.85), w);
  c[at + 5] = lerp(c[at + 5], clamp(0.12 + (c[at + 5] - 0.15) * 0.35, 0.1, 0.4), w);
  c[at + 6] = lerp(c[at + 6], clamp(0.2 + m * 0.6, 0.2, 0.9), w);
}

/** A slow stirring of the fingers, each a little after its neighbour. */
export function stir(c, side, t, k, seed = 0) {
  if (k <= 0.001) return;
  const at = side * HC;
  for (let f = 0; f < 5; f++) c[at + f] = clamp(c[at + f] + noise(t * 0.7 - f * 0.35, seed + side * 7 + (f ? 0 : 3)) * k * (f ? 1 : 0.6), 0, 1);
}

function gripPose(out, c, at, side) {
  const s = side ? -1 : 1, spread = c[at + 5], opp = c[at + 6];
  // thumb: opposition swings it under the palm and rolls it to face the fingers
  const tc = c[at];
  const down = 0.15 + opp * 0.75 + tc * 0.35, fwd = (spread - 0.3) * 0.5 - opp * 0.55 - tc * 0.25, roll = 0.3 + opp * 0.9;
  // left thumb points roughly (+0.8, -0.1, +0.6). Rotating about Z by -a lowers it; about Y by -a swings toward +Z.
  qeuler(_a, 0, 0, -fwd * s, -down * s);
  qexp(_b, 0, 0.8 * roll, -0.1 * roll * s, 0.6 * roll * s);
  qmul(out, 0, _a, 0, _b, 0);
  // thumb flexion: curl toward the palm side of the thumb
  for (let j = 1; j < 3; j++) {
    const a = tc * (j === 1 ? 0.7 : 1.0);
    qexp(out, j * 4, 0.55 * a, 0.25 * a * s, -0.8 * a * s);
  }
  const shut = clamp((Math.min(c[at + 2], c[at + 3]) - 0.75) / 0.2, 0, 1) * clamp((tc - 0.4) / 0.25, 0, 1);
  if (shut > 0) for (let j = 0; j < 12; j += 4) qnlerp(out, j, out, j, CLENCH[side], j, shut);
  for (let f = 1; f < 5; f++) {
    const k = c[at + f];
    // claw-like partial curls bend the middle joint first
    const c1 = k * (0.55 + 0.45 * k), c2 = Math.min(1, k * (1.25 - 0.25 * k)), c3 = k;
    const sp = SPREAD[f] * (spread - 0.15) * (1 - k * 0.8);
    qaxis(_a, 0, 0, 1, 0, -sp * s);
    qaxis(_b, 0, 0, 0, 1, -J[0] * c1 * s);
    qmul(out, f * 12, _a, 0, _b, 0);
    qaxis(out, f * 12 + 4, 0, 0, 1, -J[1] * c2 * s);
    qaxis(out, f * 12 + 8, 0, 0, 1, -J[2] * c3 * s);
  }
  return out;
}

export function setHand(c, side, name, w = 1) {
  const p = typeof name === 'string' ? HAND_POSES[name] || HAND_POSES.relaxed : name, at = side * HC;
  for (let i = 0; i < HC; i++) c[at + i] += (p[i] - c[at + i]) * w;
}
