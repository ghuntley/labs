// Hand-set poses in the older format that scenes may add through kit.POSES:
// { base, full: {bone: [x,y,z]}, over: {...}, reach: { L: [wrist, elbow, fingers, palm, curl] }, y, lie, roll, fn(actor, t, params) }.
import { B, UCHEST } from './skeleton.js';
import { MOVES } from './lib.js';
import { qmul } from './math.js';

// Rotation for Euler angles applied in YZX order.
function yzx(o, i, x, y, z) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  o[i] = s1 * c2 * c3 + c1 * s2 * s3; o[i + 1] = c1 * s2 * c3 + s1 * c2 * s3; o[i + 2] = c1 * c2 * s3 - s1 * s2 * c3; o[i + 3] = c1 * c2 * c3 - s1 * s2 * s3;
  return o;
}
function xyz(o, x, y, z) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  o[0] = s1 * c2 * c3 + c1 * s2 * s3; o[1] = c1 * s2 * c3 - s1 * c2 * s3; o[2] = c1 * c2 * s3 + s1 * s2 * c3; o[3] = c1 * c2 * c3 - s1 * s2 * s3;
  return o;
}

// Hand-set poses layered over or replacing clips. Euler XYZ in radians, in the T-pose frame.
export const mirror = o => { const r = { ...o }; for (const k in o) if (k.endsWith('L')) { const [x, y, z] = o[k]; r[k.slice(0, -1) + 'R'] = [x, -y, -z]; } return r; };
export const ARMS_DOWN = { upperArmL: [0, -0.1, -1.3], foreArmL: [0, -0.25, 0] };
// `reach` places each wrist in the frame of the upper chest: [wrist, elbow, fingers, palm, curl].
export const both = ([w, e, f, p, c]) => { const m = v => [-v[0], v[1], v[2]]; return { L: [w, e, f, p, c], R: [m(w), m(e), m(f), m(p), c] }; };
export const POSES = {
  pray: { base: 'idle', full: mirror({ thighL: [-0.12, 0, 0.05], shinL: [1.62, 0, 0], footL: [0.6, 0, 0], spine: [0.08, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0] }),
    reach: both([[0.025, -0.08, 0.24], [0.6, -1, 0], [-0.05, 0.8, 0.6], [-1, 0, 0], 0.1]), y: 0.56 },
  kneelUp: { base: 'idle', full: mirror({ thighL: [-0.1, 0, 0.06], shinL: [1.6, 0, 0], footL: [0.6, 0, 0], ...ARMS_DOWN }), y: 0.56 },
  kneelReach: { base: 'idle', full: mirror({ thighL: [-0.35, 0, 0.08], shinL: [1.85, 0, 0], footL: [0.6, 0, 0], spine: [0.2, 0, 0], chest: [0.15, 0, 0] }),
    reach: both([[0.14, -0.22, 0.4], [0.6, -1, -0.2], [-0.2, -0.5, 1], [-0.4, -1, 0], 0.35]), y: 0.54 },
  // kneeling astride behind someone who leans back, hands on their shoulders
  kneelHold: { base: 'idle', full: mirror({ thighL: [-0.75, 0, 0.42], shinL: [2.1, 0, 0], footL: [0.5, 0, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0], head: [0.25, 0, 0] }),
    reach: both([[0.19, -0.2, 0.36], [0.8, -1, -0.2], [-0.3, -0.5, 1], [-0.5, -1, 0], 0.4]), y: 0.38 },
  lie: { base: 'idle', full: mirror({ ...ARMS_DOWN, upperArmL: [0, -0.05, -1.25] }), y: 0.13, lie: -Math.PI / 2 },
  lieSide: { base: 'idle', full: { ...mirror({ thighL: [-0.9, 0, 0], shinL: [1.2, 0, 0], footL: [0.4, 0, 0], spine: [0.12, 0, 0], chest: [0.08, 0, 0] }), thighL: [-0.75, 0, -0.08], head: [0.15, 0, 0.15] },
    reach: { R: [[-0.1, -0.02, 0.3], [-0.6, -1, 0], [0.6, 0.8, 0.2], [0.6, 0, -0.8], 0.5], L: [[0.02, -0.12, 0.27], [0.6, -1, 0], [-0.8, 0.3, 0.4], [-0.4, 0, -1], 0.5] }, y: 0.2, lie: -Math.PI / 2, roll: -1.5 },
  recline: { base: 'idle', full: mirror({ hips: [-0.6, 0, 0], thighL: [-1.25, 0, 0.12], shinL: [0.75, 0, 0], footL: [0.3, 0, 0], spine: [0.12, 0, 0], chest: [0.1, 0, 0], head: [0.35, 0, 0] }),
    reach: both([[0.2, -0.3, 0.22], [0.8, -0.6, -0.4], [-0.3, -0.6, 0.8], [-0.5, -1, 0], 0.4]), y: 0.24 },
  sitGround: { base: 'idle', full: mirror({ thighL: [-2.0, 0, 0.15], shinL: [1.5, 0, 0], spine: [0.2, 0, 0], chest: [0.1, 0, 0] }),
    reach: both([[0.14, -0.2, 0.36], [0.8, -1, -0.2], [-0.6, -0.5, 0.6], [-0.5, -0.6, -0.6], 0.5]), y: 0.16 },
  slump: { base: 'sit', over: mirror({ spine: [0.35, 0, 0], chest: [0.3, 0, 0], head: [0.5, 0, 0.2] }) },
  bow: { base: 'idle', over: { spine: [0.15, 0, 0], head: [0.4, 0, 0] } },
  cradle: { base: 'idle', reach: { L: [[0.02, -0.23, 0.28], [0.6, -1, 0.1], [-1, 0.1, 0.1], [0, 1, -0.4], 0.45], R: [[-0.15, -0.22, 0.33], [-0.6, -1, 0], [1, 0.25, 0.1], [0, 0.4, -1], 0.4] } },
  embrace: { base: 'idle', over: { spine: [0.05, 0, 0], head: [0.1, 0.45, 0.1] },
    reach: { L: [[0.12, 0.06, 0.4], [1, -0.3, 0], [-1, 0.1, 0.3], [0, 0, -1], 0.4], R: [[-0.12, -0.08, 0.4], [-1, -0.5, 0], [1, 0.2, 0.3], [0, 0, -1], 0.4] } },
  torch: { base: 'idle', reach: { R: [[-0.3, 0.02, 0.3], [-0.8, -1, -0.3], [0.1, 0.15, 1], [1, 0, -0.1], 1.3] } },
  offer: { base: 'idle', reach: { R: [[-0.16, -0.14, 0.4], [-0.6, -1, -0.2], [0.1, 0.1, 1], [0.4, 1, 0], 0.25] } },
  feel: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.06, -0.3, 0.5], [-0.8, -1, -0.2], [0.6, 0.1, 0.8], [-0.3, 0, 1], 0.15] } },
  raise: { base: 'idle', reach: { R: [[-0.26, 0.36, 0.26], [-1, -0.5, 0], [-0.05, 1, 0.15], [0.3, 0, 1], 0.6] } },
  belly: { base: 'idle', reach: { L: [[0.17, -0.13, 0.29], [1, -0.6, -0.3], [-0.8, -0.2, 0.55], [-0.55, 0, -0.8], 0.3], R: [[-0.16, -0.25, 0.29], [-1, -0.6, -0.3], [0.8, 0.1, 0.55], [0.55, 0.2, -0.8], 0.3] } },
  lean: { base: 'idle', over: { spine: [0.5, 0, 0], chest: [0.3, 0, 0], head: [-0.4, 0, 0] } },
  // the two halves of a throw, and both arms spread to shoo something along
  windUp: { base: 'idle', over: { spine: [-0.06, -0.3, 0], chest: [-0.05, -0.2, 0] }, reach: { R: [[-0.36, 0.36, -0.02], [-1, -0.2, -0.2], [-0.1, 1, -0.3], [0.2, 0.2, 1], 0.7], L: [[0.22, -0.05, 0.36], [0.8, -0.8, 0], [0, 0.2, 1], [-1, 0, 0], 0.3] } },
  throw: { base: 'idle', over: { spine: [0.14, 0.25, 0], chest: [0.08, 0.15, 0] }, reach: { R: [[-0.12, 0.16, 0.52], [-0.8, -0.8, 0], [0.1, 0.1, 1], [0, -1, 0], 0.2] } },
  shoo: { base: 'idle', over: { spine: [0.08, 0, 0] }, reach: both([[0.46, 0.02, 0.3], [0.5, -1, -0.2], [0.5, 0.7, 0.5], [0, 0, 1], 0.15]) },
  pour: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: { R: [[-0.12, -0.12, 0.36], [-1, -0.4, -0.2], [0.5, 0, 1], [1, 0, -0.3], 0.9], L: [[0.06, -0.26, 0.34], [0.7, -1, -0.2], [-0.5, 0, 1], [-0.6, 0.8, 0], 0.6] } },
  // a pistol held out in both hands, kicked up by the shot, or raised to the sky
  aim: { base: 'idle', over: { spine: [0.04, 0, 0], chest: [0.04, 0, 0], head: [0.08, 0, 0] },
    reach: { R: [[-0.03, 0.1, 0.5], [-0.7, -1, 0], [0.05, 0, 1], [1, 0, 0], 1.25], L: [[0.035, 0.07, 0.49], [0.7, -1, 0], [-0.5, 0.1, 1], [-1, 0.2, 0], 1.0] } },
  shoot: { base: 'idle', over: { spine: [-0.04, 0, 0], chest: [-0.04, 0, 0], head: [0.05, 0, 0] },
    reach: { R: [[-0.03, 0.2, 0.44], [-0.7, -1, 0], [0.05, 0.6, 1], [1, 0, 0], 1.25], L: [[0.035, 0.17, 0.43], [0.7, -1, 0], [-0.5, 0.6, 1], [-1, 0.2, 0], 1.0] } },
  aimUp: { base: 'idle', over: { chest: [-0.08, 0, 0], head: [-0.4, 0, 0] }, reach: both([[0.24, 0.6, 0.14], [1, -0.2, 0.3], [0, 1, 0.2], [-1, 0, 0], 1.25]) },
  hands: { base: 'idle', over: { head: [0.3, 0, 0] }, reach: both([[0.09, -0.2, 0.3], [0.7, -1, -0.2], [-0.6, 0.1, 0.8], [-0.8, 0.5, 0], 0.55]) },
};
// Entries shipped here give way to the moves of the same name; anything a scene adds or replaces wins.
const SHIPPED = { ...POSES };
export const isLegacy = name => !!POSES[name] && (POSES[name] !== SHIPPED[name] || !MOVES[name]);

const _q = new Float64Array(4);
export function applyOver(P, o, w = 1) {
  for (const n in o) { const b = B[n]; if (b === undefined) continue; yzx(_q, 0, o[n][0] * w, o[n][1] * w, o[n][2] * w); qmul(P.pose.q, b * 4, P.pose.q, b * 4, _q, 0); }
  P.dirty = true;
}
export function applyReach(P, r, w = 1) {
  const k = P.hip0 / 0.92;
  for (const s in r) {
    const [to, pole, f, p, curl = 0.4] = r[s], i = s === 'L' ? 0 : 1, c = Math.min(1, curl * 0.75);
    const D = v => P.dir(UCHEST, v[0], v[1], v[2]);
    P.hand(i, P.on(UCHEST, to[0] * k, to[1] * k, to[2] * k), { wrist: true, f: D(f), p: D(p), e: D(pole), g: [c * 0.6, c, c, c, c, 0.1, 0.3 + c * 0.6], w });
  }
}

const cache = new Map();
export function legacy(name) {
  const d = POSES[name]; let m = cache.get(name);
  if (m && m.def === d) return m;
  m = {
    name, def: d, legacy: true, clip: d.base || 'idle', loop: true, dur: 0, mask: 'upper', lie: !!d.lie, seat: !!d.full,
    run(an, P, t, w, over) {
      if (!over && d.full) {
        P.clear();
        for (const n in d.full) if (B[n] !== undefined) yzx(P.pose.q, B[n] * 4, ...d.full[n]);
        const live = an.eyesShut ? 0 : 1, tt = an.time;
        P.rot('chest', Math.sin(tt * 1.6) * 0.02 * live, Math.sin(tt * 0.7) * 0.03 * live, Math.sin(tt * 0.5 + 1) * 0.015 * live);
        P.rot('head', Math.sin(tt * 0.9 + 2) * 0.04 * live, Math.sin(tt * 0.6) * 0.08 * live);
        P.hip(0, (d.y ?? 1) * P.hip0, 0);
      }
      if (d.over) applyOver(P, d.over, w);
      if (d.reach) applyReach(P, d.reach, w);
      if (!over && (d.lie || d.roll)) { qmul(P.pose.q, 0, xyz(_q, d.lie || 0, d.roll || 0, 0), 0, P.pose.q, 0); P.dirty = true; }
      if (!over && d.fn && an.host) { d.fn(an.host, t, an.params || {}); P.dirty = true; }
    },
  };
  cache.set(name, m); return m;
}
