// Turns figure.face and figure.gaze into the weights the meshes show.
import { VISEMES } from './rig.js';
import { clamp } from './util.js';
import { FACE as T } from '../../tuning.js';

const VIS = new Set(VISEMES);
// Where a missing channel goes on reduced heads: [target, scale].
export const FALLBACK = {
  TH: ['DD', 1], kk: ['DD', 1], nn: ['DD', 1], RR: ['U', 0.7], CH: ['O', 0.6], I: ['E', 0.9], DD: ['E', 0.7], SS: ['E', 0.5], E: ['aa', 0.6], U: ['O', 0.8], O: ['aa', 0.7], aa: ['jawOpen', 0.4],
  mouthStretchL: ['mouthSmileL', 0.4], mouthStretchR: ['mouthSmileR', 0.4], mouthDimpleL: ['mouthSmileL', 0.4], mouthDimpleR: ['mouthSmileR', 0.4],
  mouthUpperUpL: ['noseSneerL', 0.4], mouthUpperUpR: ['noseSneerR', 0.4], mouthLowerDownL: ['jawOpen', 0.08], mouthLowerDownR: ['jawOpen', 0.08],
  mouthShrugLower: ['mouthFrownL', 0.3], mouthPressL: ['PP', 0.4], mouthPressR: ['PP', 0.4], mouthRollLower: ['PP', 0.4], mouthRollUpper: ['PP', 0.3],
  mouthPucker: ['U', 1], mouthFunnel: ['O', 1], cheekSquintL: ['eyeSquintL', 0.5], cheekSquintR: ['eyeSquintR', 0.5],
  browInnerUpL: ['browInnerUp', 0.5], browInnerUpR: ['browInnerUp', 0.5], browOuterUpL: ['browInnerUp', 0.4], browOuterUpR: ['browInnerUp', 0.4],
  eyeWideL: ['eyeLookUp', 0.5], eyeWideR: ['eyeLookUp', 0.5], lipTighten: ['PP', 0.6],
};
// Groups whose combined weight is capped.
const LIMITS = [
  [['mouthSmileL', 'mouthStretchL', 'mouthDimpleL'], 1.3], [['mouthSmileR', 'mouthStretchR', 'mouthDimpleR'], 1.3],
  [['mouthPucker', 'mouthFunnel'], 1.2], [['mouthSmileL', 'mouthFrownL'], 1.2], [['mouthSmileR', 'mouthFrownR'], 1.2],
  [['browDownL', 'browOuterUpL'], 1.3], [['browDownR', 'browOuterUpR'], 1.3],
  [['mouthLeft', 'mouthRight'], 1], [['jawLeft', 'jawRight'], 1], [['eyeLookUp', 'eyeLookDown'], 1], [['eyeLookLeft', 'eyeLookRight'], 1],
];
const soft = (x, knee, max) => (x <= knee ? x : knee + (max - knee) * (1 - Math.exp(-(x - knee) / (max - knee))));

export function clampGaze(g, out = {}) {
  out.yaw = clamp(g?.yaw || 0, -T.gazeYawMaxRad, T.gazeYawMaxRad);
  out.pitch = clamp(g?.pitch || 0, -T.gazePitchMaxRad, T.gazePitchMaxRad);
  const d = g?.dist ?? g?.distance;
  out.vergence = g?.vergence ?? (d > 0 ? Math.atan(0.031 / Math.max(d, 0.2)) : d === 0 ? 0 : T.gazeVergenceRad);
  return out;
}

// info: { shapes:Set, jaw:{channel:share}, correctives:{name:[drivers]}, kind }
export function resolveFace(face, gaze, info, out = {}, autoLids = true) {
  const w = out.weights || (out.weights = {}), has = info.shapes;
  for (const k in w) w[k] = 0;
  const g = clampGaze(gaze, out.gaze || (out.gaze = {}));
  const add = (k, v, depth = 0) => {
    if (!v) return;
    if (has.has(k)) { w[k] = (w[k] || 0) + v; return; }
    const f = FALLBACK[k]; if (f && depth < 4) add(f[0], v * f[1], depth + 1);
  };
  if (info.kind === 'jaw' || info.kind === 'none') {
    let j = 0;
    if (info.kind === 'jaw') for (const k in face) j += (face[k] || 0) * (k === 'jawOpen' ? 1 : VIS.has(k) ? (info.jaw?.[k] ?? JAW_DEFAULT[k] ?? 0) : 0);
    out.jaw = clamp(j); out.blinkL = clamp(face.eyeBlinkL || 0); out.blinkR = clamp(face.eyeBlinkR || 0);
    if (has.has('jawOpen')) w.jawOpen = out.jaw;
    return out;
  }
  // visemes: normalise, and let closures win
  const seal = clamp(Math.max(face.PP || 0, (face.FF || 0) * 0.5));
  let sum = 0; for (const k of VISEMES) if (k !== 'sil' && k !== 'PP') sum += Math.max(0, face[k] || 0);
  const vs = sum > 1 ? 1 / sum : 1;
  for (const k in face) {
    let v = face[k]; if (!(v > 0) || k === 'sil') continue;
    v = Math.min(v, T.shapeMax);
    if (VIS.has(k) && k !== 'PP') v *= vs * (k === 'FF' ? 1 - clamp(face.PP || 0) : 1 - seal);
    else if (k === 'jawOpen') v *= 1 - seal * T.sealJaw;
    else if (seal > 0 && OPENERS.has(k)) v *= 1 - seal * 0.7;
    add(k, v);
  }
  if (autoLids) {
    add('eyeLookUp', clamp(g.pitch / T.lidFollowRad)); add('eyeLookDown', clamp(-g.pitch / T.lidFollowRad));
    add('eyeLookLeft', clamp(g.yaw / T.gazeYawMaxRad)); add('eyeLookRight', clamp(-g.yaw / T.gazeYawMaxRad));
  }
  for (const [ks, max] of LIMITS) { let s = 0; for (const k of ks) s += w[k] || 0; if (s > max) for (const k of ks) if (w[k]) w[k] *= max / s; }
  // opposing mouth shapes
  const round = Math.max(w.mouthPucker || 0, w.mouthFunnel || 0, w.U || 0, w.O || 0);
  if (round > 0) for (const k of WIDENERS) if (w[k]) w[k] *= 1 - 0.5 * clamp(round);
  // jaw
  const J = info.jaw || JAW_DEFAULT; let jaw = 0;
  for (const k in J) if (w[k]) jaw += w[k] * J[k];
  const lim = soft(jaw, T.jawKnee, T.jawMax);
  if (jaw > lim) for (const k in J) if (w[k]) w[k] *= lim / jaw;
  out.jaw = lim;
  if (w.mouthClose) w.mouthClose = Math.min(w.mouthClose, lim);
  // lids
  const bl = out.blinkL = clamp(w.eyeBlinkL || 0), br = out.blinkR = clamp(w.eyeBlinkR || 0);
  for (const [s, b] of [['L', bl], ['R', br]]) if (b > 0) {
    for (const k of ['eyeWide', 'eyeSquint']) if (w[k + s]) w[k + s] *= 1 - b;
    if (w['cheekSquint' + s]) w['cheekSquint' + s] *= 1 - 0.6 * b;
  }
  const both = Math.min(bl, br);
  if (both > 0) for (const k of ['eyeLookUp', 'eyeLookDown', 'eyeLookLeft', 'eyeLookRight']) if (w[k]) w[k] *= 1 - both;
  // correctives
  if (info.correctives) for (const k in info.correctives) {
    let c = 1; for (const d of info.correctives[k]) c *= clamp(d === 'jawOpen' ? lim : w[d] || 0);
    if (c > 0.001) w[k] = c;
  }
  return out;
}
const OPENERS = new Set(['mouthLowerDownL', 'mouthLowerDownR', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthFunnel']);
const WIDENERS = ['mouthSmileL', 'mouthSmileR', 'mouthStretchL', 'mouthStretchR'];
export const JAW_DEFAULT = { jawOpen: 1, aa: 0.43, O: 0.21, E: 0.17, kk: 0.16, nn: 0.14, DD: 0.12, TH: 0.11, I: 0.1, RR: 0.1, CH: 0.08, U: 0.08, FF: 0.05, SS: 0.04 };

// Wrinkle drivers per side, 0..1: [raise, lower, squint, smile] and shared [sneer, pucker, neck, open].
export function wrinkles(w, out) {
  const g = k => w[k] || 0;
  ['L', 'R'].forEach((s, i) => {
    const o = out[i];
    o[0] = clamp(g('browOuterUp' + s) * 0.9 + g('browInnerUp') * 0.7 + g('browInnerUp' + s) * 0.7 + g('eyeWide' + s) * 0.3);
    o[1] = clamp(g('browDown' + s) + g('noseSneer' + s) * 0.3);
    o[2] = clamp(g('eyeSquint' + s) * 0.8 + g('cheekSquint' + s) * 0.8 + g('mouthSmile' + s) * 0.5);
    o[3] = clamp(g('mouthSmile' + s) + g('mouthUpperUp' + s) * 0.5 + g('noseSneer' + s) * 0.5 + g('mouthDimple' + s) * 0.4 + g('mouthStretch' + s) * 0.3);
  });
  const c = out[2];
  c[0] = clamp((g('noseSneerL') + g('noseSneerR')) * 0.6);
  c[1] = clamp(g('mouthPucker') + g('mouthFunnel') * 0.6 + g('U') * 0.7 + g('O') * 0.4 + g('CH') * 0.4);
  c[2] = clamp(g('neckTension') + (g('mouthStretchL') + g('mouthStretchR')) * 0.4);
  c[3] = clamp(g('jawOpen') + g('aa') * 0.4);
  return out;
}
