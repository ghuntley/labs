// Neo's body inside the pod. Pure maths, shared by the script (which frames shots on it) and the
// view (which writes the solved rotations onto the figure). Everything is in pod space: +Z toward
// the tip, +X to Neo's left, the gel surface at GEL.
import { clamp, lerp, smooth, easeOut } from '../../core/util.js';

export const GEL = 0.56;

// Outline of the pod, as built by tests/the-matrix/training/build_pods.py. t runs 0 (root) to 1 (tip).
export const POD = { z0: -1.4, len: 3.0, rim: 0.62 };
export const podT = z => clamp((z - POD.z0) / POD.len, 0, 1);
export const podHalf = t => Math.max(0.01, 0.72 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) ** 0.7 * (1 - 0.25 * t));
export const podDepth = t => 0.55 * Math.sin(Math.PI * Math.min(1, 0.2 + t * 0.8)) ** 0.6 + 0.02;
export const podRim = t => POD.rim + t * t * 0.15;

// ---------------------------------------------------------------- small maths
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 1]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = q => [-q[0], -q[1], -q[2], q[3]];
const qaxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
// [pitch, yaw, roll]: pitch > 0 tips forward, yaw > 0 turns to the left, roll > 0 leans to the right.
const qeul = ([x, y, z], k = 1) => qmul(qmul(qaxis(0, 1, 0, y * k), qaxis(1, 0, 0, x * k)), qaxis(0, 0, 1, z * k));
const qrot = (q, v) => {
  const tx = 2 * (q[1] * v[2] - q[2] * v[1]), ty = 2 * (q[2] * v[0] - q[0] * v[2]), tz = 2 * (q[0] * v[1] - q[1] * v[0]);
  return [v[0] + q[3] * tx + q[1] * tz - q[2] * ty, v[1] + q[3] * ty + q[2] * tx - q[0] * tz, v[2] + q[3] * tz + q[0] * ty - q[1] * tx];
};
function qslerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1; d *= s;
  let k0 = 1 - t, k1 = t;
  if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); k0 = Math.sin(k0 * th) / sn; k1 = Math.sin(k1 * th) / sn; }
  const q = [0, 1, 2, 3].map(i => a[i] * k0 + b[i] * s * k1), l = Math.hypot(...q) || 1;
  return q.map(v => v / l);
}
function qbasis(x, y, z) {
  const tr = x[0] + y[1] + z[2]; let q, s;
  if (tr > 0) { s = 0.5 / Math.sqrt(tr + 1); q = [(y[2] - z[1]) * s, (z[0] - x[2]) * s, (x[1] - y[0]) * s, 0.25 / s]; }
  else if (x[0] > y[1] && x[0] > z[2]) { s = 2 * Math.sqrt(1 + x[0] - y[1] - z[2]); q = [0.25 * s, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  else if (y[1] > z[2]) { s = 2 * Math.sqrt(1 + y[1] - x[0] - z[2]); q = [(y[0] + x[1]) / s, 0.25 * s, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  else { s = 2 * Math.sqrt(1 + z[2] - x[0] - y[1]); q = [(z[0] + x[2]) / s, (z[1] + y[2]) / s, 0.25 * s, (x[1] - y[0]) / s]; }
  const l = Math.hypot(...q) || 1; return q.map(v => v / l);
}
const perp = (r, d) => { const p = madd(r, d, -dot(r, d)); return len(p) > 1e-5 ? norm(p) : norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); };
const qframe = (d, r) => { d = norm(d); const y = perp(r, d); return qbasis(d, y, cross(d, y)); };
// Rotation carrying direction d0 and reference r0 onto d1 and r1.
const qalign = (d0, r0, d1, r1) => qmul(qframe(d1, r1), qinv(qframe(d0, r0)));

// ---------------------------------------------------------------- skeleton
export const BODY = ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head', 'shoulderL', 'upperArmL', 'foreArmL', 'handL', 'shoulderR', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'];
const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 0, 14, 15, 0, 17, 18];
const B = Object.fromEntries(BODY.map((n, i) => [n, i]));
// Rest offsets of Neo's body, used until a figure supplies its own.
const NEO = [[0, 0.986, 0], [0, 0.103, 0.011], [0, 0.121, -0.015], [0, 0.106, 0], [0, 0.209, -0.016], [0, 0.144, 0.038], [0.016, 0.188, -0.005], [0.182, -0.007, -0.021], [0.278, 0, 0], [0.271, 0, 0],
  [-0.016, 0.188, -0.005], [-0.182, -0.007, -0.021], [-0.278, 0, 0], [-0.271, 0, 0], [0.099, -0.025, 0.011], [0.005, -0.446, 0.01], [0, -0.428, -0.031], [-0.099, -0.025, 0.011], [-0.005, -0.446, 0.01], [0, -0.428, -0.031]];
// Landmarks in the frame of their bone.
export const MARKS = { eye: [0, 0.077, 0.088], mouth: [0, 0, 0.122], chin: [0, -0.05, 0.115], nose: [0, 0.038, 0.14], crown: [0, 0.187, 0.007], plug: [0, 0.033, -0.081] };
const PALM = 0.08;

export function rig(off = NEO, marks = {}) { return { off, marks: { ...MARKS, ...marks } }; }
const REF = rig();

// ---------------------------------------------------------------- poses
// Hands: `at` is where the palm goes, `dir` where the fingers point, `palm` where the palm faces,
// `pole` where the elbow swings. `on: 'head' | 'chest'` reads all four in that bone's frame.
// The right side mirrors the left unless given.
const mir = v => [-v[0], v[1], v[2]];
const mirror = h => ({ ...h, at: mir(h.at), dir: mir(h.dir), palm: mir(h.palm), pole: mir(h.pole) });
const hand = (at, o = {}) => ({ at, dir: [0, -0.3, 1], palm: [0, -1, 0], pole: [0.8, -0.3, -0.6], f: 'relaxed', ...o });
const leg = (at, pole = [0.2, 0.2, 1]) => ({ at, pole });

function pose(p) {
  const L = p.L, fL = p.fL || leg([0.16, 0.25, -0.95], [0.3, -0.3, 1]);
  return { hip: [0, 0.4, -0.3], rot: [0, 0, 0], spine: [0, 0, 0], head: [0, 0, 0], shrug: 0.05, hunch: 0.1, mouth: 0, breath: 0.5, shake: 0, sway: 0.5, grope: 0, ...p, L, R: p.R || mirror(L), fL, fR: p.fR || { at: mir(fL.at), pole: mir(fL.pole) } };
}
const over = (p, o) => ({ ...p, ...o, R: o.R || (o.L ? mirror(o.L) : p.R) });

// Hands braced in the gel in front of the chest.
const brace = (z = 0.3, x = 0.22) => hand([x, GEL - 0.1, z], { dir: [-0.2, -0.8, 0.6], palm: [0, -0.6, -0.8], pole: [0.5, 0.3, -1], f: 'claw' });
const onHead = (at, o) => hand(at, { on: 'head', pole: [1, 0.2, 0.3], ...o });
// Legs trail forward under the gel, knees drawn up.
const kneel = z => ({ fL: leg([0.12, 0.3, z + 0.82], [0.8, 0.2, 0.5]), fR: leg([-0.12, 0.3, z + 0.82], [-0.8, 0.2, 0.5]) });

const asleep = pose({ hip: [0, 0.24, -0.05], rot: [-1.5, 0, 0], spine: [0.1, 0, 0], head: [-1.4, 0.15, 0], shrug: 0, hunch: 0.15, breath: 0.15, sway: 0.2,
  L: hand([0.3, 0.26, -0.08], { dir: [0.1, 0.1, 1], palm: [-0.6, 0.8, 0], pole: [1, -0.5, 0] }), fL: leg([0.14, 0.3, 0.82], [0.2, 1, 0]) });
const claw = over(asleep, { hip: [0, 0.26, -0.08], rot: [-1.45, 0, 0], spine: [0.2, 0, 0], head: [-1.25, 0, 0], shrug: 0.15, mouth: 0.5, shake: 0.6, breath: 0.6,
  L: hand([0.13, 0.8, -0.45], { dir: [-0.2, 0.5, 1], palm: [0, 1, -0.5], pole: [0.8, -1, 0.3], f: 'claw' }),
  R: mirror(hand([0.16, 0.74, -0.33], { dir: [-0.2, 0.5, 1], palm: [0, 1, -0.5], pole: [0.8, -1, 0.3], f: 'claw' })), fL: leg([0.16, 0.28, 0.7], [0.2, 1, 0]), fR: leg([-0.16, 0.28, 0.7], [-0.2, 1, 0]) });
const tent = over(claw, { hip: [0, 0.28, -0.2], rot: [-0.85, 0, 0], spine: [0.4, 0, 0], head: [-0.5, 0.1, 0], shrug: 0.25, mouth: 0.7, shake: 1,
  L: hand([0.1, 1.26, -0.46], { dir: [-0.2, 1, 0.3], palm: [0, 0.4, -0.9], pole: [1, -0.6, 0.3], f: 'claw' }),
  R: mirror(hand([0.15, 1.14, -0.36], { dir: [-0.2, 0.8, 0.6], palm: [0, 0.6, -0.8], pole: [1, -0.7, 0.3], f: 'claw' })) });
const burst = pose({ hip: [0, 0.32, -0.3], rot: [0.05, 0.15, 0.06], spine: [0.2, 0.2, 0.12], head: [-0.5, 0.3, -0.15], shrug: 0.28, hunch: 0.15, mouth: 0.9, breath: 1, shake: 0.8,
  L: hand([0.36, 0.72, 0.08], { dir: [0.4, 0.1, 1], palm: [-0.2, -1, 0.1], pole: [1, -0.2, -0.6], f: 'claw' }),
  R: mirror(hand([0.1, 0.9, 0.02], { dir: [-0.6, 0.8, 0.2], palm: [-0.5, 0, -0.8], pole: [1, -0.8, 0.1], f: 'claw' })), ...kneel(-0.3) });
const hunch = pose({ hip: [0, 0.36, -0.5], rot: [0.6, 0, 0], spine: [0.55, 0, 0], head: [0.95, 0, 0], shrug: 0.15, hunch: 0.2, mouth: 0.5, breath: 1, shake: 0.3, sway: 0.6, L: brace(0.12), ...kneel(-0.5) });
const hold = (at, o = {}) => mirror(onHead(at, { dir: [-0.9, 0.1, 0.4], palm: [-0.4, 0, -0.9], pole: [0.8, -1, 0.1], f: 'grip', ...o }));
const grip = over(hunch, { hip: [0, 0.37, -0.5], rot: [0.45, 0.05, 0], spine: [0.55, 0.08, 0.03], head: [0.6, -0.12, 0.05], shrug: 0.18, mouth: 0.75, shake: 0.5, R: hold([0.01, -0.07, 0.2]) });
const pull = over(grip, { hip: [0, 0.38, -0.5], rot: [0.3, 0.1, 0], spine: [0.45, 0.12, 0.05], head: [0.2, 0.1, 0.08], shrug: 0.25, mouth: 1, shake: 1, R: hold([0.12, -0.2, 0.36], { pole: [1, -0.6, 0] }) });
const gasp = over(hunch, { hip: [0, 0.38, -0.48], rot: [0.3, 0.1, 0.03], spine: [0.38, 0.15, 0.08], head: [-0.05, 0.25, 0.1], shrug: 0.28, hunch: 0.1, mouth: 1, breath: 1.4, shake: 0.5, L: brace(0.0, 0.27),
  R: mirror(onHead([0.02, -0.14, 0.1], { dir: [-0.9, 0.4, 0.1], palm: [0, 0, -1], pole: [0.8, -1, 0.2], f: 'claw' })) });
const pant = over(hunch, { hip: [0, 0.37, -0.48], rot: [0.42, -0.08, 0.03], spine: [0.5, -0.1, -0.05], head: [0.42, 0.1, -0.1], shrug: 0.18, mouth: 0.6, breath: 1.4, shake: 0.35, L: brace(0.1, 0.25), R: mirror(brace(0.02, 0.24)) });
const sit = pose({ hip: [0, 0.36, -0.42], rot: [0.25, 0.06, 0], spine: [0.4, 0.08, 0.04], head: [0.3, -0.1, 0.06], shrug: 0.12, hunch: 0.18, mouth: 0.35, breath: 1, shake: 0.2, L: brace(0.08, 0.27), R: mirror(brace(0.0, 0.25)), ...kneel(-0.42) });
const arm = over(sit, { rot: [0.28, 0.1, 0], spine: [0.45, 0.1, 0], head: [0.75, 0.25, 0.05], shrug: 0.12,
  L: hand([0.02, 0.8, 0.16], { dir: [-0.75, 0.3, 0.6], palm: [0.3, -0.9, -0.3], pole: [1, -0.6, -0.3], f: 'claw' }),
  R: mirror(hand([-0.02, 0.78, 0.1], { dir: [-0.9, 0.1, 0.4], palm: [0, -0.8, -0.6], pole: [1, -0.8, -0.2], f: 'grip' })) });
// Groping for the plug in his skull. He cringes forward with his right elbow thrown up and its
// fingers clawing over his shoulder at the cable, while the left hand clutches at his chest.
const hook = onHead([-0.015, 0.015, -0.155], { dir: [-0.74, -0.46, -0.48], palm: [-0.4, -0.1, 1], pole: [0.39, 0.82, 0.42], f: 'claw', grope: 1 });
const clutch = (at, o) => hand(at, { dir: [-0.65, 0.65, -0.4], palm: [-0.65, -0.5, -0.55], pole: [0.7, -1, -0.2], f: 'claw', ...o });
const skull = over(sit, { rot: [0.3, 0.1, 0], spine: [0.45, 0.15, -0.1], head: [0.32, 0.22, 0.2], shrug: 0.3, hunch: 0.25, mouth: 0.6, breath: 1.5, shake: 0.7, sway: 0.8, grope: 1,
  L: clutch([0.15, 0.8, 0.1]), R: mirror(hook) });
// Hauling on the cable: he folds further over and drags it back.
const tug = over(skull, { rot: [0.36, 0.1, 0], spine: [0.52, 0.18, -0.12], head: [0.5, 0.15, 0.25], shrug: 0.34, hunch: 0.28, mouth: 0.9, shake: 1.3, grope: 0.3,
  L: clutch([0.15, 0.77, 0.14], { f: 'fist' }), R: mirror({ ...hook, at: [-0.02, 0.0, -0.21], dir: [-0.7, -0.54, -0.47], pole: [0.34, 0.92, 0.21], f: 'grip' }) });
const shock = over(sit, { rot: [0.05, 0.15, 0.05], spine: [-0.1, 0.3, 0.15], head: [-0.3, 0.45, 0.25], shrug: 0.32, hunch: 0.05, mouth: 1, shake: 1.5,
  L: hand([0.2, 1.05, -0.25], { dir: [-0.3, 1, -0.2], palm: [-0.9, 0, 0.3], pole: [1, -0.5, 0.3], f: 'claw' }), R: mirror(hand([0.2, 0.72, 0.05], { dir: [0.1, -0.2, 1], palm: [-0.3, -1, -0.2], pole: [1, -0.4, -0.3], f: 'claw' })) });
const peer = over(sit, { rot: [0.22, -0.35, 0], spine: [0.3, -0.6, 0], head: [0.12, -1.4, 0], mouth: 0.3, breath: 0.8,
  L: hand([0.0, 0.46, 0.05], { dir: [-0.5, -0.8, 0.4], palm: [0, -0.6, -0.8], pole: [0.8, 0.3, -0.5], f: 'claw' }),
  R: mirror(hand([0.52, 0.72, -0.15], { dir: [1, -0.2, 0.2], palm: [0.2, -1, 0], pole: [0.3, -0.6, -1], f: 'grip' })) });
const lip = pose({ hip: [0, 0.4, 0.25], rot: [0.45, 0.05, 0], spine: [0.5, 0.08, 0.04], head: [0.12, 0.12, -0.06], shrug: 0.12, hunch: 0.2, mouth: 0.4, breath: 0.9, shake: 0.15,
  L: hand([0.4, 0.76, 0.72], { dir: [0.9, -0.3, 0.3], palm: [0.2, -1, 0], pole: [0.2, -1, -0.6], f: 'grip' }), fL: leg([0.15, 0.3, -0.5], [0.4, 0.3, 1]) });

export const POSES = { asleep, claw, tent, burst, hunch, grip, pull, skull, tug, shock, gasp, pant, sit, arm, peer, lip };

// ---------------------------------------------------------------- solving
function solveTorso(S, p) {
  const { off } = S.rig, W = S.w, P = S.p;
  const put = (i, local) => { const j = PARENT[i]; W[i] = qmul(W[j], local); P[i] = add(P[j], qrot(W[j], off[i])); };
  W[0] = qeul(p.rot); P[0] = [...p.hip];
  const sp = qeul(p.spine, 1 / 3);
  put(1, sp); put(2, sp); put(3, sp);
  // The head holds its own attitude in the frame of the body's heading; the neck takes part of the turn.
  const hq = qeul(p.head);
  put(4, qinv(W[3])); W[4] = qslerp(W[3], hq, 0.45);
  P[5] = add(P[4], qrot(W[4], off[5])); W[5] = hq;
  for (const [i, s] of [[6, 1], [10, -1]]) { put(i, qmul(qaxis(0, 1, 0, -s * p.hunch), qaxis(0, 0, 1, s * p.shrug))); put(i + 1, [0, 0, 0, 1]); }
}
const frameOf = (S, on) => (on === 'head' ? 5 : on === 'chest' ? 3 : -1);
const toWorld = (S, i, v) => (i < 0 ? v : add(S.p[i], qrot(S.w[i], v)));
const dirWorld = (S, i, v) => (i < 0 ? v : qrot(S.w[i], v));

// Two-bone chain from joint i toward target t.
function chain(S, i, t, pole, bend) {
  const { off } = S.rig, W = S.w, P = S.p, a = P[i];
  const la = len(off[i + 1]), lb = len(off[i + 2]), da = norm(off[i + 1]), db = norm(off[i + 2]);
  let d = sub(t, a); const dist = len(d) || 1e-4; d = mul(d, 1 / dist);
  const max = (la + lb) * 0.995, reach = clamp(dist, Math.abs(la - lb) + 0.05, max);
  const b = perp(pole, d), ca = clamp((la * la + reach * reach - lb * lb) / (2 * la * reach), -1, 1), sa = Math.sqrt(1 - ca * ca);
  const u = add(mul(d, ca), mul(b, sa)), e = madd(a, d, reach), m = madd(a, u, la), l = norm(sub(e, m));
  const h0 = norm(cross(da, bend)), h1 = norm(cross(d, mul(b, -1)));
  W[i] = qalign(da, h0, u, h1); P[i + 1] = m;
  W[i + 1] = qalign(db, h0, l, h1); P[i + 2] = e;
  return l;
}

const blank = r => ({ rig: r, w: [], p: [] });

// Resolve a pose's hand targets into pod space.
function resolve(r, p) {
  if (!p.L.on && !p.R.on) return p;
  const S = blank(r); solveTorso(S, p);
  const out = { ...p };
  for (const k of ['L', 'R']) {
    const h = p[k], i = frameOf(S, h.on); if (i < 0) continue;
    out[k] = { at: toWorld(S, i, h.at), dir: dirWorld(S, i, h.dir), palm: dirWorld(S, i, h.palm), pole: dirWorld(S, i, h.pole), f: h.f, grope: h.grope };
  }
  return out;
}

export function blend(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = {};
  for (const k of ['shrug', 'hunch', 'mouth', 'breath', 'shake', 'sway', 'grope']) o[k] = lerp(a[k], b[k], t);
  for (const k of ['hip', 'rot', 'spine', 'head']) o[k] = mix(a[k], b[k], t);
  for (const k of ['L', 'R']) o[k] = { at: mix(a[k].at, b[k].at, t), dir: norm(mix(a[k].dir, b[k].dir, t)), palm: norm(mix(a[k].palm, b[k].palm, t)), pole: mix(a[k].pole, b[k].pole, t), f: t < 0.5 ? a[k].f : b[k].f, grope: lerp(a[k].grope || 0, b[k].grope || 0, t) };
  for (const k of ['fL', 'fR']) o[k] = { at: mix(a[k].at, b[k].at, t), pole: mix(a[k].pole, b[k].pole, t) };
  return o;
}

// Solve a resolved pose. Returns world rotations and positions per BODY bone, plus `local` rotations.
export function solve(p, r = REF) {
  const S = blank(r); solveTorso(S, p);
  for (const [k, i, s] of [['L', 7, 1], ['R', 11, -1]]) {
    const h = p[k], dir = norm(h.dir), palm = perp(h.palm, dir);
    // Palm centre sits ahead of the wrist and a little off it.
    const wrist = madd(madd(h.at, dir, -PALM), palm, -0.025);
    chain(S, i, wrist, h.pole, [0, 0, 1]);
    S.w[i + 2] = qalign([s, 0, 0], [0, -1, 0], dir, palm);
  }
  for (const [k, i] of [['fL', 14], ['fR', 17]]) {
    S.p[i] = add(S.p[0], qrot(S.w[0], r.off[i]));
    const l = chain(S, i, p[k].at, p[k].pole, [0, 0, -1]);
    S.w[i + 2] = qmul(S.w[i + 1], qaxis(1, 0, 0, l[1] < -0.5 ? 0.2 : 0.7));
  }
  S.local = S.w.map((q, i) => (i ? qmul(qinv(S.w[PARENT[i]]), q) : q));
  S.at = (bone, v = [0, 0, 0]) => toWorld(S, B[bone], v);
  S.dir = (bone, v) => qrot(S.w[B[bone]], v);
  S.mark = m => toWorld(S, 5, r.marks[m]);
  return S;
}

// ---------------------------------------------------------------- performance
// What the script asks for lives in one plain object, `st`:
//   from, to, t0, dur   a move between two poses
//   k                   when set, holds the blend between `from` and `to` at k
//   prev                the resolved pose a move started from
const wob = (t, s) => Math.sin(t * 1.3 + s) * 0.6 + Math.sin(t * 2.9 + s * 2.1) * 0.3 + Math.sin(t * 5.3 + s * 0.7) * 0.1;

export const perform = (name, t = 0) => ({ to: name, from: null, t0: t, dur: 0, ease: 'smooth' });
const EASE = { smooth, out: easeOut, lin: t => clamp(t, 0, 1), in: t => clamp(t, 0, 1) ** 2 };

function target(st, t, r) {
  const to = resolve(r, POSES[st.to]);
  if (!st.from) return to;
  const u = st.k !== undefined ? st.k : st.dur > 0 ? (EASE[st.ease] || smooth)((t - st.t0) / st.dur) : 1;
  if (u >= 1) return to;
  return blend(typeof st.from === 'string' ? resolve(r, POSES[st.from]) : st.from, to, u);
}
// Move to another pose from wherever the body is now.
export function moveTo(st, name, t, dur = 0.6, ease = 'smooth') {
  const now = dur > 0 ? target(st, t, REF) : null;
  st.from = now; st.to = name; st.t0 = t; st.dur = dur; st.ease = ease; delete st.k;
  return st;
}
// Hold a point between two poses, for moves the player drives.
export function scrub(st, a, b, k) { st.from = a; st.to = b; st.k = clamp(k, 0, 1); return st; }

// The pose at time t, with breathing, sway and trembling laid over it.
export function poseAt(st, t, r = REF) {
  const p = target(st, t, r);
  const br = p.breath, ph = t * (1.6 + br * 3.2), b = Math.sin(ph) * (0.5 + 0.5 * Math.sin(ph * 0.5 + 1) * 0.3 + 0.35);
  const sw = p.sway * 0.03, sh = p.shake * 0.012;
  const jx = Math.sin(t * 31) * sh + Math.sin(t * 23.7) * sh, jy = Math.sin(t * 27.3 + 1) * sh;
  const out = { ...p,
    hip: [p.hip[0] + wob(t * 0.7, 1) * sw * 0.4, p.hip[1] + b * 0.006 * br, p.hip[2]],
    spine: [p.spine[0] - b * 0.07 * br + jy, p.spine[1] + wob(t * 0.6, 2) * sw + jx, p.spine[2] + wob(t * 0.5, 3) * sw],
    head: [p.head[0] - b * 0.04 * br + wob(t * 0.8, 4) * sw + jy * 1.5, p.head[1] + wob(t * 0.7, 5) * sw * 2 + jx * 1.5, p.head[2] + wob(t * 0.6, 6) * sw],
    shrug: p.shrug + b * 0.06 * br,
    mouth: clamp(p.mouth * (0.75 + 0.25 * b), 0, 1) };
  if (sh) for (const k of ['L', 'R']) out[k] = { ...p[k], at: [p[k].at[0] + jx * 0.5, p[k].at[1] + jy * 0.5, p[k].at[2]] };
  if (p.grope > 0) {
    // Frantic, uneven searching: the hand scrabbles over the plug and the head jerks against it.
    const g = p.grope, u = wob(t * 2.6, 7), v = wob(t * 3.1, 8), w = wob(t * 2.2, 9);
    out.head = [out.head[0] + u * 0.1 * g, out.head[1] + w * 0.14 * g, out.head[2] + v * 0.08 * g];
    out.spine = [out.spine[0] + v * 0.05 * g, out.spine[1] + w * 0.08 * g, out.spine[2]];
    const A = blank(r), C = blank(r); solveTorso(A, p); solveTorso(C, out);
    const turn = qmul(C.w[5], qinv(A.w[5]));
    for (const [k, i] of [['L', 11], ['R', 17]]) {
      const h = out[k], m = (h.grope || 0) * g; if (!m) continue;
      const pat = [wob(t * 3.4, i) * 0.02 * m, wob(t * 3.9, i + 1) * 0.03 * m, wob(t * 3, i + 2) * 0.025 * m];
      out[k] = { ...h, at: add(add(C.p[5], qrot(turn, sub(h.at, A.p[5]))), pat), dir: qrot(turn, h.dir), palm: qrot(turn, h.palm),
        pole: add(qrot(turn, h.pole), [0, v * 0.25 * m, u * 0.3 * m]) };
    }
  }
  return out;
}

// Where a landmark of a named pose rests, for framing.
const still = {};
export function markOf(name, m = 'eye') {
  const S = (still[name] ||= solve(resolve(REF, POSES[name])));
  return MARKS[m] ? S.mark(m) : S.at(m);
}
export const solved = name => (still[name] ||= solve(resolve(REF, POSES[name])));

// ---------------------------------------------------------------- direction
// Put an actor in the pod. Its origin stays at the pod's; the performance places the body.
export function inhabit(g, a, ch, name, extra = {}) {
  a.place([0, 0, 0, 0]); a.mode = 'fixed'; a.solid = false; a.stopAnim();
  a.data.gestures = false; a.data.glance = false; a.data.fidget = false; a.data.shift = false;
  const st = perform(name, g.time);
  ch(g, { body: st, close: 1, ...extra });
  const sync = () => {
    const p = poseAt(st, g.time), S = solve(p);
    a.hands.L = p.L.f; a.hands.R = p.R.f;
    a.data.eye = S.mark('eye');
  };
  sync();
  const stop = g.every(sync);
  return {
    st,
    get eye() { return a.data.eye; },
    to(n, dur = 0.6, ease) { moveTo(st, n, g.time, g.skipping ? 0 : dur, ease); sync(); return dur > 0 ? g.wait(dur) : g.wait(0); },
    cut(n) { moveTo(st, n, g.time, 0); sync(); },
    scrub(x, y, k) { scrub(st, x, y, k); },
    release() { stop(); ch(g, { body: null, close: 0 }); delete a.data.eye; a.hands.L = a.hands.R = null; },
  };
}
