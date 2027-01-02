// Finger poses. Seven channels per hand: curl of thumb, index, middle, ring, pinky (0 straight, 1 fist),
// spread (0 together, 1 fanned) and thumb opposition (0 beside the palm, 1 across it).
import { BONE } from '../core/rig.js';
import { qaxis, qmul, qinvmul, qfromto, qrot, qcopy, qexp } from './math.js';
import { HC, B } from './skeleton.js';

export const HAND_POSES = {
  relaxed: [0.25, 0.22, 0.28, 0.34, 0.4, 0.25, 0.25],
  fist: [0.75, 1, 1, 1, 1, 0, 1],
  open: [0.05, 0.04, 0.04, 0.06, 0.08, 0.8, 0.05],
  grip: [0.55, 0.68, 0.72, 0.76, 0.8, 0.05, 0.85],
  point: [0.7, 0.02, 0.95, 1, 1, 0, 0.9],
  flat: [0.1, 0.05, 0.05, 0.07, 0.1, 0.2, 0.2],
  loose: [0.45, 0.5, 0.55, 0.6, 0.65, 0.1, 0.6],
  cup: [0.2, 0.3, 0.32, 0.34, 0.36, 0.1, 0.5],
  pinch: [0.5, 0.5, 0.4, 0.45, 0.5, 0.2, 1],
  claw: [0.45, 0.5, 0.5, 0.52, 0.55, 1, 0.6],
  trigger: [0.45, 0.3, 0.75, 0.8, 0.85, 0, 0.7],
  glass: [0.35, 0.42, 0.45, 0.48, 0.52, 0.05, 0.75],
  hook: [0.5, 0.75, 0.8, 0.85, 0.9, 0.1, 0.4],
  paper: [0.35, 0.4, 0.45, 0.5, 0.55, 0.1, 0.8],
  two: [0.7, 0.03, 0.03, 1, 1, 0.3, 0.9],
  type: [0.3, 0.35, 0.35, 0.38, 0.4, 0.5, 0.4],
  rest: [0, 0, 0, 0, 0, 0.15, 0],
};

const NAMES = ['thumb', 'idx', 'fing', 'ring', 'pinky'];
export const FINGER_BONES = ['L', 'R'].map(s => NAMES.flatMap(f => ['', '2', '3'].map(n => BONE[f + n + s])));
const CURL = [1.45, 1.7, 1.1];
const SPREAD = [0, 0.2, 0.03, -0.12, -0.28];
const _a = new Float64Array(4), _b = new Float64Array(4), _c = new Float64Array(4), _d = new Float64Array(4), _v = new Float64Array(3), _w = new Float64Array(3);

export function setHand(c, side, pose, w = 1) {
  const p = typeof pose === 'string' ? HAND_POSES[pose] || HAND_POSES.relaxed : pose, at = side * HC;
  for (let i = 0; i < HC; i++) c[at + i] += (p[i] - c[at + i]) * w;
}

const nrm = (o, x, y, z) => { const l = Math.hypot(x, y, z) || 1; o[0] = x / l; o[1] = y / l; o[2] = z / l; return o; };

// Thumb directions in the left hand's canonical frame (x along fingers, -y out of the palm, +z thumb side).
const T_REST = [[0.72, -0.42, 0.55], [0.86, -0.36, 0.36]];
const T_OPEN = [[0.62, -0.2, 0.76], [0.78, -0.15, 0.6]];
const T_OPP = [[0.62, -0.76, 0.18], [0.85, -0.5, -0.15]];
const T_FIST = [[0.7, -0.7, 0.1], [0.55, -0.35, -0.76]];

export class Hands {
  constructor(skel) {
    this.skel = skel;
    this.sides = [0, 1].map(s => {
      const J = skel.J, fb = FINGER_BONES[s], A = skel.A, hb = (s ? B.handR : B.handL) * 4, g = s ? -1 : 1;
      const dir = (a, b) => { const v = [0, 0, 0]; qrot(v, 0, A, hb, J[b * 3] - J[a * 3], J[b * 3 + 1] - J[a * 3 + 1], J[b * 3 + 2] - J[a * 3 + 2]); v[0] *= g; return Array.from(nrm([0, 0, 0], ...v)); };
      const t0 = dir(fb[0], fb[1]), t1 = dir(fb[1], fb[2]);
      // per finger: correction that lays the bind finger along x
      const fix = [1, 2, 3, 4].map(f => { const d = dir(fb[f * 3], fb[f * 3 + 1]), q = new Float64Array(4); qfromto(q, 0, d[0], d[1], d[2], 1, 0, 0); return q; });
      return { fb, g, hb, t0, t1, fix, last: new Float32Array(HC).fill(-1) };
    });
  }

  // Write finger rotations for both hands into a core pose array.
  write(c, q, force = false) {
    for (let s = 0; s < 2; s++) {
      const S = this.sides[s], at = s * HC;
      let same = !force;
      for (let i = 0; i < HC && same; i++) if (Math.abs(c[at + i] - S.last[i]) > 0.004) same = false;
      if (same) continue;
      for (let i = 0; i < HC; i++) S.last[i] = c[at + i];
      this.pose(S, c, at, q);
    }
  }
  invalidate() { for (const S of this.sides) S.last.fill(-1); }

  put(S, i, src, q) {
    // src is in the left canonical frame
    _d[0] = src[0]; _d[1] = src[1] * S.g; _d[2] = src[2] * S.g; _d[3] = src[3];
    const o = S.fb[i] * 4;
    if (this.skel.fixed) { qinvmul(_d, 0, this.skel.A, S.hb, _d, 0); qmul(q, o, _d, 0, this.skel.A, S.hb); } else qcopy(q, o, _d, 0);
  }

  pose(S, c, at, q) {
    const spread = c[at + 5], opp = c[at + 6], tc = c[at];
    // thumb metacarpal and proximal directions
    const open = Math.max(0, spread - 0.25) / 0.75 * (1 - opp);
    const fist = Math.min(1, Math.max(0, (tc - 0.3) / 0.45)) * opp;
    const mix = (j, o) => {
      for (let i = 0; i < 3; i++) {
        let v = T_REST[j][i] + (T_OPEN[j][i] - T_REST[j][i]) * open;
        v += (T_OPP[j][i] - v) * opp; v += (T_FIST[j][i] - v) * fist; o[i] = v;
      }
      return nrm(o, o[0], o[1], o[2]);
    };
    mix(0, _v); mix(1, _w);
    qfromto(_a, 0, S.t0[0], S.t0[1], S.t0[2], _v[0], _v[1], _v[2]);
    // roll the thumb so its pad faces the fingers as it opposes
    qaxis(_b, 0, _v[0], _v[1], _v[2], 0.55 * opp);
    qmul(_a, 0, _b, 0, _a, 0);
    this.put(S, 0, _a, q);
    qrot(_v, 0, _a, 0, S.t1[0], S.t1[1], S.t1[2]);
    qfromto(_b, 0, _v[0], _v[1], _v[2], _w[0], _w[1], _w[2]);
    qmul(_c, 0, _b, 0, _a, 0);            // world of thumb2
    qinvmul(_b, 0, _a, 0, _c, 0);
    this.put(S, 1, _b, q);
    // distal flexion about the axis across the thumb
    const t1 = S.t1; nrm(_v, t1[1] * -0.3 - t1[2] * -1, t1[2] * 0.2 - t1[0] * -0.3, t1[0] * -1 - t1[1] * 0.2);
    const fl = tc * (0.9 - 0.3 * fist);
    qexp(_b, 0, _v[0] * fl, _v[1] * fl, _v[2] * fl);
    this.put(S, 2, _b, q);

    for (let f = 1; f < 5; f++) {
      const k = c[at + f];
      const c1 = k * (0.6 + 0.4 * k), c2 = Math.min(1, k * (1.25 - 0.25 * k)), c3 = k;
      const sp = SPREAD[f] * (spread - 0.15) * (1 - k * 0.8);
      qaxis(_a, 0, 0, 1, 0, -sp);
      qaxis(_b, 0, 0, 0, 1, -CURL[0] * c1);
      qmul(_a, 0, _a, 0, _b, 0);
      qmul(_a, 0, _a, 0, S.fix[f - 1], 0);
      this.put(S, f * 3, _a, q);
      qaxis(_b, 0, 0, 0, 1, -CURL[1] * c2); this.put(S, f * 3 + 1, _b, q);
      qaxis(_b, 0, 0, 0, 1, -CURL[2] * c3); this.put(S, f * 3 + 2, _b, q);
    }
  }
}
