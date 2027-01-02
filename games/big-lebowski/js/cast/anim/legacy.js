// Hand-set poses in the older format that scenes may add through kit.POSES:
// { base, full: {bone: [x,y,z]}, over: {...}, reach: { L: [wrist, elbow, fingers, palm, curl] }, y, lie, roll, fn(actor, t, params) }.
// `base` may name a recorded clip or any built-in move. Names declared under `once` in js/vocab play once over `dur` seconds.
import { ONCE } from '../../core/moves.js';
import { B, UCHEST, HC, Pose } from './skeleton.js';
import { findClip } from './clips.js';
import { layer, MASKS } from './blend.js';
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
const FING = /^(fingers2?|thumb)([LR])$/;
export function applyOver(P, o, w = 1) {
  for (const n in o) {
    const r = o[n]; if (!r) continue;
    const b = B[n];
    if (b === undefined) { const f = FING.exec(n); if (f) curl(P, f, Math.abs(r[2] || 0), w, true); continue; }
    yzx(_q, 0, (r[0] || 0) * w, (r[1] || 0) * w, (r[2] || 0) * w); qmul(P.pose.q, b * 4, P.pose.q, b * 4, _q, 0);
  }
  P.dirty = true;
}
// The older rig had one chain for the four fingers and one bone for the thumb.
function curl(P, f, a, w, add) {
  const c = P.pose.c, at = f[2] === 'L' ? 0 : HC, k = Math.min(1, a / 1.3) * w;
  if (f[1] === 'thumb') c[at] = Math.min(1, (add ? c[at] : 0) + k);
  else for (let i = 1; i < 5; i++) c[at + i] = Math.min(1, (add ? c[at + i] : 0) + k * 0.5);
}

// Targets were written for a rig whose upper chest sat 0.11 below the shoulders, with arms 0.57 long.
export function applyReach(P, r, w = 1) {
  if (w <= 0.001) return;
  const k = P.armLen / 0.57, oy = P.sh[1] - 0.11 * k, oz = P.sh[2] + 0.006 * k;
  for (const s in r) {
    if (!r[s]) continue;
    const [to, pole = [s === 'L' ? 0.8 : -0.8, -0.8, -0.2], f = [0, 0.2, 1], p = [s === 'L' ? -1 : 1, 0, 0], c0 = 0.4] = r[s], i = s === 'L' ? 0 : 1, c = Math.min(1, c0 * 0.75);
    const D = v => P.dir(UCHEST, v[0], v[1], v[2]);
    P.hand(i, P.on(UCHEST, to[0] * k, oy + to[1] * k, oz + to[2] * k), { wrist: true, f: D(f), p: D(p), e: D(pole), g: [c * 0.6, c, c, c, c, 0.1, 0.3 + c * 0.6], w });
  }
}

/** Runs a scene's own function on the pose. `rp` is in hip heights while it runs, as it was on the older rig. */
function call(m, an, P, t) {
  const host = an.host; if (!host || !m.def.fn || m.broken) return;
  const rp = an.rp ||= [0, 1, 0], p = P.pose.p;
  for (let i = 0; i < 3; i++) rp[i] = p[i] / P.hip0;
  an.inFn = true;
  try { m.def.fn(host, t, an.params || {}); }
  catch (e) { m.broken = true; console.warn(`cast: pose ${m.name} failed`, e); }
  an.inFn = false;
  for (let i = 0; i < 3; i++) if (Number.isFinite(rp[i])) p[i] = rp[i] * P.hip0;
  P.dirty = true;
}

const cache = new Map();
const scratch = new Pose();
export function legacy(name) {
  const d = POSES[name]; let m = cache.get(name);
  if (m && m.def === d) return m;
  // the base may be a recorded clip or any other move
  const under = d.base && d.base !== name && !d.full ? MOVES[d.base] : null, proc = under?.fn && (under.seat || !findClip('m', d.base)) ? under : null;
  const clip = d.full ? null : proc ? proc.clip : d.base || 'idle';
  const once = ONCE.has(name) || d.loop === false, rec = clip && findClip('m', clip);
  m = {
    name, def: d, legacy: true, clip, loop: !once, dur: d.dur || (once ? (rec && !rec.loop ? rec.dur : 1.4) : 0), mask: 'upperFull',
    lie: !!d.lie || !!proc?.lie, seat: !!d.full || !!proc?.seat, air: !!proc?.air, owns: d.owns ?? (proc?.owns || undefined),
    run(an, P, t, w, over) {
      if (over) {
        // laid over the upper body of whatever is playing
        const keep = P.pose, held = P.held;
        scratch.copy(keep); P.pose = scratch; P.dirty = true; P.over = true; P.held = [0, 0];
        if (d.over) applyOver(P, d.over, 1);
        if (d.reach) applyReach(P, d.reach, 1);
        call(m, an, P, t);
        layer(keep, scratch, w, MASKS.upperFull, 0);
        if (P.held[1] > 0.5 && w > 0.5) P.pin = null;
        P.pose = keep; P.held = [Math.max(held[0], P.held[0]), Math.max(held[1], P.held[1])]; P.over = false; P.dirty = true;
        return;
      }
      if (d.full) {
        P.clear();
        for (const n in d.full) {
          if (B[n] !== undefined) yzx(P.pose.q, B[n] * 4, ...d.full[n]);
          else { const f = FING.exec(n); if (f) curl(P, f, Math.abs(d.full[n][2] || 0), 1, false); }
        }
        const live = an.eyesShut ? 0 : 1, tt = an.time;
        P.rot('chest', Math.sin(tt * 1.6) * 0.02 * live, Math.sin(tt * 0.7) * 0.03 * live, Math.sin(tt * 0.5 + 1) * 0.015 * live);
        P.rot('head', Math.sin(tt * 0.9 + 2) * 0.04 * live, Math.sin(tt * 0.6) * 0.08 * live);
        // the older rig's hips sat level with the thigh joints
        P.hip(0, (d.y ?? 1) * (P.hip0 - P.drop) + P.drop, 0);
      } else if (proc) { proc.fn(P, proc.loop ? t : Math.min(t, proc.dur), an.params || {}, an.A); P.held[0] = P.held[1] = 0; }
      if (d.over) applyOver(P, d.over, w);
      if (d.reach) applyReach(P, d.reach, w);
      call(m, an, P, t);
      if (d.lie) { qmul(P.pose.q, 0, xyz(_q, d.lie, d.roll || 0, 0), 0, P.pose.q, 0); P.dirty = true; }
    },
  };
  cache.set(name, m); return m;
}
