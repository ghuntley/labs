import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { pose, CH, POSE_N, digitFK, fkBuf } from './rig.js';
import { Grasp, anchored, eulerFrame, reachBest, padPoint, digitClearance } from './grip.js';
import { PAD, padSDF, mugSDF, BALL, ballSDF, PULL, pullSDF } from './shapes.js';

const D2R = Math.PI / 180;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export const POSES = {
  rest: pose({ thumb: [6, 0, 10, 12, 12], index: [-4, 16, 22, 12], middle: [5, 20, 26, 14], ring: [11, 24, 30, 16], pinky: [17, 28, 32, 18], cup: 4 }),
  table: pose({ thumb: [0, 0, 6, 10, 8], index: [-3, 12, 16, 8], middle: [5, 14, 18, 9], ring: [11, 16, 20, 10], pinky: [16, 18, 22, 11], cup: 3 }),
  open: pose({ thumb: [4, 0, -6, 4, 0], index: [3, 4, 10, 5], middle: [4, 4, 10, 5], ring: [5, 6, 12, 6], pinky: [6, 8, 14, 7], cup: 0 }),
  spread: pose({ thumb: [-10, 0, -14, 0, -5], index: [10, -6, 4, 2], middle: [6, -8, 4, 2], ring: [0, -6, 5, 2], pinky: [-6, -4, 6, 3], cup: -4 }),
  flat: pose({ thumb: [4, 0, 4, 6, 4], index: [-6, 4, 6, 3], middle: [6, 4, 6, 3], ring: [14, 5, 7, 4], pinky: [20, 6, 8, 4] }),
  fist: pose({ thumb: [25, 10, 35, 25, 30], index: [-6, 80, 98, 60], middle: [6, 82, 100, 60], ring: [13, 84, 100, 60], pinky: [19, 86, 100, 60], cup: 10 }),
  point: pose({ thumb: [18, 5, 30, 25, 20], index: [-4, 14, 12, 6], middle: [6, 70, 92, 55], ring: [13, 74, 95, 55], pinky: [19, 76, 95, 55], cup: 8 }),
  thumbsUp: pose({ thumb: [15, -15, -28, 0, -8], index: [-6, 80, 98, 60], middle: [6, 82, 100, 60], ring: [13, 84, 100, 60], pinky: [19, 86, 100, 60], cup: 8 }),
};

/** A loosened copy of a grip, used for pre-shaping and release. */
export function loosen(p, amt = 0.5, toward = POSES.open) {
  const o = new Float32Array(POSE_N);
  for (let i = 0; i < POSE_N; i++) o[i] = p[i] + (toward[i] - p[i]) * amt;
  return o;
}

/** Orient the hand so hand-space vector `hl` maps onto `wl`, with `hl2` leaning toward `wl2`. */
export function alignFrame(anchor, at, hl, wl, hl2, wl2) {
  const basis = (a, b) => {
    const x = V(...a).normalize(), y = V(...b);
    y.addScaledVector(x, -y.dot(x)).normalize();
    return new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y));
  };
  const quat = new THREE.Quaternion().setFromRotationMatrix(basis(wl, wl2).multiply(basis(hl, hl2).transpose()));
  return { pos: V(...anchor).applyQuaternion(quat).negate().add(V(...at)), quat };
}

// ------------------------------------------------------------------ controller
const _s = V(), _x = V(1, 0, 0), _e = new THREE.Euler();
export function stickPoint(x, y, out = V()) {
  out.set(0, PAD.stickTop, 0).applyEuler(_e.set(-y * PAD.stickTilt, 0, -x * PAD.stickTilt));
  return out.add(_s.set(...PAD.stick));
}
export function trigPoint(t, out = V()) {
  out.set(...PAD.trigTip).applyAxisAngle(_x, -t * PAD.trigSwing);
  return out.add(_s.set(...PAD.trig));
}
export const FACE_DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];

const PAD_GRIP = { anchor: [0, -0.01, -0.06], at: [0.0835, -0.0121, 0.0242], fwd: [-0.1459, -0.4074, -0.9015], up: [0.9884, -0.0981, -0.1156] };
const digit = (p, d) => p.slice(d * CH, d * CH + CH);

export function padGrasp(def) {
  const frame = anchored(PAD_GRIP.anchor, PAD_GRIP.at, PAD_GRIP.fwd, PAD_GRIP.up);
  const start = pose({ thumb: [10, 0, 10, 15, 10], index: [0, 20, 40, 25], middle: [4, 10, 20, 10], ring: [10, 10, 20, 10], pinky: [16, 10, 20, 10], cup: 8 });
  const g = new Grasp(def, padSDF, frame, start);
  for (const d of [2, 3, 4]) g.wrap(d, { max: [90, 105, 75], squeeze: 0.002 });
  const tn = [0.15, -1, 0.25];
  g.touch(1, trigPoint(0).toArray(), [0, 0.1, 1]);
  g.touch(0, stickPoint(0, 0).toArray(), tn);
  const base = g.pose.slice();
  const solve = (d, at, n, seed) => {
    g.pose.set(base); if (seed) g.pose.set(seed, d * CH);
    g.follow(d, at, n, { rest: base, rw: 0.002, nw: 0.004, iters: 20 });
    return digit(g.pose, d);
  };
  // 5x5 table of thumb poses across the stick's travel
  const N = 5, stick = [];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) stick.push(solve(0, stickPoint((i / (N - 1)) * 2 - 1, (j / (N - 1)) * 2 - 1), tn));
  const trig = [0, 0.5, 1].map(t => solve(1, trigPoint(t), [0, 0.1, 1]));
  const face = FACE_DIRS.map(([dx, dz]) => {
    const at = [PAD.face[0] + dx * PAD.faceGap, PAD.face[1] + 0.002, PAD.face[2] + dz * PAD.faceGap];
    g.pose.set(base);
    g.touch(0, at, [0, -1, 0], { rest: base, rw: 0.002 });
    const down = digit(g.pose, 0);
    return { down, hover: solve(0, V(at[0] + 0.002, at[1] + 0.012, at[2] + 0.004), [0, -1, 0], down) };
  });
  return { frame, pose: base, pre: loosen(base, 0.55), stick, N, trig, face, err: g.err };
}

/** Live thumb and index pose for the given inputs (right-hand space). */
export function padFingers(G, out, sx, sy, trig, btn = -1, reachAmt = 0, press = 0) {
  out.set(G.pose);
  const N = G.N, fx = (Math.max(-1, Math.min(1, sx)) + 1) * 0.5 * (N - 1), fy = (Math.max(-1, Math.min(1, sy)) + 1) * 0.5 * (N - 1);
  const i = Math.min(N - 2, Math.floor(fx)), j = Math.min(N - 2, Math.floor(fy)), u = fx - i, v = fy - j;
  const a = G.stick[j * N + i], b = G.stick[j * N + i + 1], c = G.stick[j * N + i + N], d = G.stick[j * N + i + N + 1];
  for (let k = 0; k < CH; k++) {
    let val = (a[k] * (1 - u) + b[k] * u) * (1 - v) + (c[k] * (1 - u) + d[k] * u) * v;
    if (btn >= 0 && reachAmt > 0) { const f = G.face[btn]; val += (f.hover[k] + (f.down[k] - f.hover[k]) * press - val) * reachAmt; }
    out[k] = val;
  }
  const t = Math.max(0, Math.min(1, trig)) * 2, ti = Math.min(1, Math.floor(t)), tu = t - ti;
  for (let k = 0; k < CH; k++) out[CH + k] = G.trig[ti][k] + (G.trig[ti + 1][k] - G.trig[ti][k]) * tu;
  return out;
}

const finish = (g, amt) => ({ frame: g.frame, pose: g.pose, pre: loosen(g.pose, amt), err: g.err });

// ------------------------------------------------------------------ mug
export function mugGrasp(def) {
  const g = new Grasp(def, mugSDF, eulerFrame([0.0838, 0.0611, 0.0487, -0.1228, -0.2391, -1.3606]),
    pose({ thumb: [5, 0, 5, 10, 10], index: [-6, 10, 20, 10], middle: [6, 10, 20, 10], ring: [15, 10, 20, 10], pinky: [22, 10, 20, 10], cup: 6 }));
  for (const d of [1, 2, 3]) g.wrap(d, { max: [85, 105, 75], rate: [0.8, 1.3, 0.9] });
  g.wrap(4, { max: [70, 95, 60] });
  for (const d of [3, 4]) { // tuck fingers that found little to hold, as far as the surface allows
    const o = d * CH, want = [0.6, 1.1, 0.7];
    for (let i = 0; i < 40; i++) {
      const before = g.pose.slice(o + 2, o + 5);
      for (let j = 0; j < 3; j++) if (g.pose[o + 2 + j] < want[j]) g.pose[o + 2 + j] = Math.min(want[j], g.pose[o + 2 + j] + 0.04);
      if (digitClearance(def, d, g.pose, g.field) < -0.0015) { g.pose.set(before, o + 2); break; }
    }
  }
  g.touch(0, [0.058, 0.091, 0.002], [0, -1, 0]);
  return finish(g, 0.6);
}

// ------------------------------------------------------------------ ball
export function ballGrasp(def) {
  const g = new Grasp(def, ballSDF, eulerFrame([0.0131, 0.0407, 0.0174, -0.0005, -0.3241, 0.005]),
    pose({ thumb: [15, 0, 10, 12, 10], index: [4, 10, 15, 8], middle: [6, 10, 15, 8], ring: [8, 10, 15, 8], pinky: [10, 10, 15, 8], cup: 10 }));
  for (const d of [1, 2, 3, 4]) g.wrap(d, { max: [70, 80, 55] });
  g.pose.set([20 * D2R, 0, 22 * D2R, 15 * D2R, 12 * D2R], 0);
  const c = g.toHand([0, 0, 0]);
  const n = padPoint(def, 0, g.pose).sub(c).normalize();
  g.err = { 0: reachBest(def, 0, g.pose, c.clone().addScaledVector(n, BALL.r), { normal: n.clone().negate(), field: g.field }) };
  const out = finish(g, 0.5);
  out.cradle = loosen(g.pose, 0.6);
  return out;
}

// ------------------------------------------------------------------ drawer pull
export const PULL_GRIP = { tilt: 0.05, seed: [45, 80, 45] };
export function pullGrasp(def, o = PULL_GRIP) {
  const [c0, c1, c2] = o.seed;
  const start = pose({ thumb: [10, 0, 15, 15, 12], index: [-6, c0, c1, c2], middle: [6, c0, c1, c2], ring: [14, c0, c1, c2], pinky: [21, c0, c1, c2], cup: 4 });
  // centre of the hook formed by the middle finger
  const fk = fkBuf(); digitFK(def, 2, start, fk.pos, fk.quat);
  const hook = fk.pos[1].clone().add(fk.pos[2]).add(fk.pos[3]).multiplyScalar(1 / 3);
  hook.x = 0.004;
  // The bar runs along hand x. `tilt` rolls the hand about the bar.
  const frame = alignFrame(hook.toArray(), [0, 0, 0], [1, 0, 0], [1, 0, 0], [0, 1, 0], [0, Math.cos(o.tilt), Math.sin(o.tilt)]);
  const g = new Grasp(def, pullSDF, frame, start);
  for (const d of [1, 2, 3, 4]) {
    const k = d * CH; g.pose[k + 2] -= 12 * D2R; g.pose[k + 3] -= 25 * D2R; g.pose[k + 4] -= 15 * D2R;
    g.wrap(d, { max: [80, 105, 80], rate: [0.6, 1.3, 1.0] });
  }
  g.pose.set([15 * D2R, 0, 25 * D2R, 15 * D2R, 10 * D2R], 0);
  const tp = padPoint(def, 0, g.pose).applyMatrix4(g.m);
  const n = V(0, tp.y, tp.z).normalize();
  if (n.z < 0.2) n.set(0, n.y, 0.6).normalize();
  g.touch(0, [Math.max(-0.045, Math.min(0.03, tp.x)), n.y * PULL.r, n.z * PULL.r], [0, -n.y, -n.z]);
  return finish(g, 0.5);
}

// ------------------------------------------------------------------ press
export function pressGrasp(def) {
  const p = POSES.point.slice();
  // the finger angles down from a level hand, so the wrist stays straight
  p[CH + 2] = 38 * D2R; p[CH + 3] = 22 * D2R; p[CH + 4] = 10 * D2R;
  const hover = p.slice(); hover[CH + 2] -= 12 * D2R; hover[CH + 3] -= 4 * D2R;
  const pushed = p.slice(); pushed[CH + 3] += 8 * D2R; pushed[CH + 4] -= 6 * D2R;
  return { pose: p, hover, pushed, tip: padPoint(def, 1, p, V(), 0.72) };
}

export function solveAll(def) {
  // lay the thumb across the curled fingers of the fist
  const fk = fkBuf(); digitFK(def, 2, POSES.fist, fk.pos, fk.quat);
  const over = fk.pos[1].clone().lerp(fk.pos[2], 0.6); over.y -= 0.013; over.x -= 0.006;
  reachBest(def, 0, POSES.fist, over, { normal: V(0, 1, 0) });
  POSES.point.set(POSES.fist.subarray(0, 5), 0);
  digitFK(def, 0, POSES.thumbsUp, fk.pos, fk.quat);
  const thumbDir = fk.pos[3].clone().sub(fk.pos[1]).normalize().toArray();
  return { thumbDir, pad: padGrasp(def), mug: mugGrasp(def), ball: ballGrasp(def), pull: pullGrasp(def), press: pressGrasp(def) };
}
