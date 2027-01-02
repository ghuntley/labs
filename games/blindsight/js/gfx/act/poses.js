// Poses no capture library holds: weightlessness, cowering, lying still. Built on each body's own skeleton.
// Directions are written for the left side (+x outward, +y up, +z forward) in the frame of the chest or hips.
import * as THREE from '../three.js';
import { Frame, K, euler } from './skel.js';

const D = Math.PI / 180, v = (a, g = 1) => new THREE.Vector3(a[0] * g, a[1], a[2]);

export const DEFS = {
  // NASA's neutral body posture: hips and knees flexed, arms floating forward of the body
  float: { hips: [-3, 0, 0], spine: [8, 0, 0], head: [-5, 0, 0], y: 0.98,
    armL: [[0.42, -0.85, 0.3], [0.12, -0.62, 0.78], [-0.8, -0.5, -0.2]], armR: [[0.45, -0.86, 0.22], [0.18, -0.7, 0.7], [-0.8, -0.5, -0.2]],
    legL: [[0.2, -0.85, 0.48], [0.1, -0.95, -0.3], 35], legR: [[0.22, -0.92, 0.32], [0.12, -0.93, -0.35], 38], curl: 0.35 },
  float2: { hips: [5, 6, 4], spine: [6, -5, -3], head: [-8, -3, 3], y: 0.98,
    armL: [[0.55, -0.8, 0.2], [0.3, -0.55, 0.78], [-0.7, -0.6, -0.2]], armR: [[0.4, -0.86, 0.3], [0.05, -0.6, 0.8], [-0.9, -0.4, -0.2]],
    legL: [[0.2, -0.92, 0.32], [0.1, -0.95, -0.3], 35], legR: [[0.22, -0.8, 0.55], [0.12, -0.97, -0.22], 35], curl: 0.35 },
  // Sarasti hangs upright and composed
  hover: { hips: [0, 0, 0], spine: [4, 0, 0], head: [4, 0, 0], y: 0.98,
    arms: [[0.22, -0.95, 0.15], [0.1, -0.85, 0.5], [-1, 0, 0]], legL: [[0.08, -0.97, 0.22], [0.04, -0.97, -0.22], 45], legR: [[0.08, -0.99, 0.1], [0.04, -0.96, -0.28], 45], curl: 0.3 },
  glide: { hips: [55, 0, 0], spine: [-20, 0, 0], head: [-55, 0, 0], y: 1.2,
    armL: [[0.35, -0.93, -0.1], [0.25, -0.93, 0.25], [-1, 0, 0]], armR: [[0.4, 0.45, 0.8], [0.15, 0.75, 0.65], [0, -0.6, 0.8]],
    legL: [[0.14, -1, 0.15], [0.08, -0.95, -0.3], 50], legR: [[0.14, -1, 0.0], [0.08, -0.92, -0.4], 50], curl: 0.3 },
  push: { hips: [30, 0, 0], spine: [5, 0, 0], head: [-28, 0, 0], y: 1.1,
    arms: [[0.4, -0.5, 0.75], [0.1, 0.1, 1], [0, -1, 0]], legL: [[0.15, -0.5, 0.85], [0.08, -0.9, -0.4], 30], legR: [[0.12, -0.95, -0.25], [0.08, -0.95, -0.3], 55], curl: 0.3 },
  brake: { hips: [-12, 0, 0], spine: [8, 0, 0], head: [6, 0, 0], y: 1.02,
    arms: [[0.5, -0.4, 0.75], [0.25, 0.2, 0.95], [0, 0, 1]], legL: [[0.18, -0.6, 0.78], [0.1, -0.95, 0.1], 10], legR: [[0.18, -0.75, 0.6], [0.1, -0.97, -0.1], 15], curl: 0.15 },
  curl: { hips: [-8, 0, 0], spine: [30, 0, 0], head: [5, 0, 0], y: 1.05,
    arms: [[0.4, -0.5, 0.75], [-0.6, 0.3, 0.7], [-0.3, 0, -1]], legs: [[0.25, 0.3, 0.92], [0.1, -0.97, -0.2], 40], curl: 0.6 },
  adrift: { hips: [-30, 0, 14], spine: [-10, 6, 6], head: [-25, 20, 10], y: 1.3,
    armL: [[0.8, 0.15, 0.55], [0.5, 0.6, 0.6]], armR: [[0.7, -0.35, 0.6], [0.4, 0.25, 0.9]],
    legL: [[0.2, -0.9, 0.4], [0.1, -1, -0.2], 45], legR: [[0.25, -1, 0.15], [0.12, -0.95, -0.3], 45], curl: 0.4 },
  lie: { hips: [-90, 0, 0], spine: [0, 0, 0], head: [8, 0, 0], y: 0.12, floor: true,
    arms: [[0.22, -1, -0.02], [0.12, -1, 0.08], [-0.7, 0, -0.7]], legs: [[0.1, -1, 0.03], [0.08, -1, -0.03], 30], curl: 0.3 },
  seize: { hips: [-86, 0, 0], spine: [-10, 0, 0], head: [-20, 0, 0], y: 0.13, floor: true,
    arms: [[0.7, -0.7, 0.0], [0.2, -0.75, 0.6], [-1, 0, 0]], legL: [[0.14, -1, 0.18], [0.1, -1, -0.15], 45], legR: [[0.18, -0.95, 0.3], [0.1, -0.97, -0.25], 45], curl: 0.9 },
  // crouched on the ground, arms around the knees
  huddle: { hips: [-10, 0, 0], spine: [38, 0, 0], head: [18, 0, 0], y: 0.2, plant: true,
    arms: [[0.35, -0.6, 0.72], [-0.7, 0.1, 0.7], [0, -0.3, -1]], legs: [[0.22, 0.62, 0.75], [0.04, -0.97, 0.22]], curl: 0.5 },
  brace: { hips: [8, -14, 0], spine: [18, 8, 0], head: [12, 10, 0], y: 0.88, plant: true,
    armL: [[0.25, -0.6, 0.75], [-0.25, 0.95, 0.25], [-0.2, 0.1, 1]], armR: [[0.3, -0.75, 0.6], [-0.45, 0.8, 0.4], [-0.3, 0, 1]],
    legL: [[0.14, -0.95, 0.28], [0.08, -1, -0.12]], legR: [[0.14, -0.98, -0.05], [0.08, -0.97, -0.25]], curl: 0.3 },
};

// Upper-body overlays.
export const OVER = {
  gawk: { spine: [-8, 0, 0], head: [-42, 0, 0], armL: [[0.22, -0.97, 0.05], [0.12, -0.9, 0.4]], armR: [[0.25, -0.95, 0.15], [0.1, -0.8, 0.6]], curl: 0.25 },
  point: { spine: [-8, 6, 0], head: [-40, 0, 0], armR: [[0.25, 0.72, 0.65], [0.15, 0.8, 0.58], [-1, 0, 0]], armL: [[0.22, -0.97, 0.05], [0.1, -0.9, 0.4]], curl: 0.3 },
};

const e3 = a => euler((a?.[0] || 0) * D, (a?.[1] || 0) * D, (a?.[2] || 0) * D);

export function build(S, d) {
  const f = new Frame(); S.load(f);
  S.lq[0].copy(e3(d.hips)); S.setMid(new THREE.Vector3(0, (d.y ?? 0.94) * S.k, d.z || 0));
  const sp = d.spine || [0, 0, 0], hd = d.head || [0, 0, 0];
  for (const [b, k] of [[1, 0.3], [2, 0.35], [3, 0.35]]) S.lq[b].copy(e3(sp.map(x => x * k)));
  S.lq[4].copy(e3(hd.map(x => x * 0.4))); S.lq[5].copy(e3(hd.map(x => x * 0.6)));
  S.fk();
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    const a = d['arm' + s] || d.arms, C = S.wq[K.chest2].clone();
    const u = v(a[0], g).normalize();
    S.lq[K['clav' + s]].copy(euler(0, -Math.max(0, u.z) * 0.15 * g, Math.max(0, u.y) * 0.3 * g)); S.fk(K['clav' + s]);
    S.aim('arm' + s, u.applyQuaternion(C), v(a[1], g).applyQuaternion(C), v([0.4, -0.5, -1], g).applyQuaternion(C));
    S.lq[K['hand' + s]].identity(); S.fk(K['hand' + s]);
    if (a[2]) S.hand(s, v(a[1], g).applyQuaternion(C), v(a[2], g).applyQuaternion(C));
    const l = d['leg' + s] || d.legs;
    if (l) {
      const H = d.plant ? new THREE.Quaternion() : S.wq[0];
      S.aim('leg' + s, v(l[0], g).applyQuaternion(H), v(l[1], g).applyQuaternion(H), v([0.15, 0, 1], g).applyQuaternion(H));
      if (d.plant) S.setWorld(K['ft' + s], euler(0, 0.15 * g, 0)); else { S.lq[K['ft' + s]].copy(euler((l[2] ?? 30) * D, 0, 0)); S.fk(K['ft' + s]); }
    }
  }
  if (d.plant) { const lo = Math.min(S.wp[K.ftL].y, S.wp[K.ftR].y); S.wp[0].y += S.ankle - lo; S.fk(); }
  f.curl.fill(d.curl ?? 0.3);
  return S.store(f);
}
