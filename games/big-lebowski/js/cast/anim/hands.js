// Finger poses. Each pose is 7 channels: curl of thumb, index, middle, ring, pinky (0 straight, 1 fist),
// spread (0 together, 1 fanned) and thumb opposition (0 beside the palm, 1 across it).
import { qaxis, qmul, qeuler, qexp, qfromto, qinvmul, qnlerp, clamp } from './math.js';
import { HC } from './skeleton.js';

export const HAND_POSES = {
  relaxed: [0.25, 0.22, 0.28, 0.34, 0.4, 0.25, 0.25],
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

// Write 15 local rotations for one hand into out (60 floats). side 0 = left, 1 = right.
export function fingerPose(out, c, at, side) {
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
