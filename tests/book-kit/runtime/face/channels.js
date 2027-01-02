// Channel table shared by the performer.
import { SHAPES, VISEMES } from '../core/rig.js';

export const EXTRA = ['eyeLookLeft', 'eyeLookRight', 'browInnerUpL', 'browInnerUpR', 'cheekSuck', 'nostrilDilate', 'lipTighten', 'neckTension', 'tongueOut', 'tongueUp'];
export const CONTROLS = ['pupil', 'tears', 'flush', 'pallor'];
export const VIS = VISEMES.filter(v => v !== 'sil');
export const CH = [...SHAPES, ...EXTRA, ...VIS];
export const C = Object.fromEntries(CH.map((n, i) => [n, i]));
export const NCH = CH.length;

// Expands unsided names: { mouthSmile: .5 } -> { mouthSmileL: .5, mouthSmileR: .5 }.
export function expand(w) {
  const o = {};
  for (const k in w) {
    if (C[k] !== undefined || CONTROLS.includes(k)) o[k] = w[k];
    else if (C[k + 'L'] !== undefined) { o[k + 'L'] = w[k]; o[k + 'R'] = w[k]; }
  }
  return o;
}
export const mirrorName = k => k.replace(/(Left|Right|L|R)$/, m => ({ Left: 'Right', Right: 'Left', L: 'R', R: 'L' })[m]);

// Region of each channel: 0 brows and lids, 1 cheeks and nose, 2 mouth.
export const REGION = Uint8Array.from(CH, n => /^(eye|brow)/.test(n) ? 0 : /^(cheek|nose|nostril)/.test(n) ? 1 : 2);

// How an expression channel behaves under speech: [kept while speaking, kept on a lip closure, kept under rounding].
const MIX = [
  [/^mouthPress|^lipTighten/, [0.1, 1, 1]], [/^mouthRoll/, [0.1, 1, 1]], [/^mouthShrug/, [0.15, 0.8, 1]], [/^mouthClose/, [0, 1, 1]],
  [/^mouthSmile/, [1, 0.9, 0.8]], [/^mouthFrown/, [0.6, 0.9, 0.4]], [/^mouthDimple/, [0.6, 0.9, 0.5]], [/^mouthStretch/, [0.6, 0.5, 0.3]],
  [/^mouthUpperUp/, [0.45, 0, 0.25]], [/^mouthLowerDown/, [0.4, 0, 0.25]], [/^mouth(Funnel|Pucker)/, [0.25, 0.5, 1]], [/^mouth(Left|Right)/, [0.4, 0.8, 0.6]],
  [/^jaw(Left|Right|Forward)/, [0.6, 1, 1]], [/^cheekSquint|^eyeSquint/, [1.15, 1, 1]], [/^cheek(Puff|Suck)/, [0.3, 1, 1]], [/^tongue/, [0, 0, 1]],
];
export const KEEP = new Float32Array(NCH).fill(1), KEEP_C = new Float32Array(NCH).fill(1), KEEP_R = new Float32Array(NCH).fill(1);
CH.forEach((n, i) => { const m = MIX.find(([r]) => r.test(n)); if (m) [KEEP[i], KEEP_C[i], KEEP_R[i]] = m[1]; });

// Channels kept on the cheapest tier.
export const CORE = new Set(['eyeBlinkL', 'eyeBlinkR', 'eyeWideL', 'eyeWideR', 'eyeSquintL', 'eyeSquintR', 'browDownL', 'browDownR', 'browInnerUp', 'browOuterUpL', 'browOuterUpR',
  'jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthPressL', 'mouthPressR', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthStretchL', 'mouthStretchR', ...VIS]);
// Where dropped channels go on that tier.
export const FOLD = [['cheekSquintL', 'eyeSquintL', 0.5], ['cheekSquintR', 'eyeSquintR', 0.5], ['noseSneerL', 'mouthUpperUpL', 0.4], ['noseSneerR', 'mouthUpperUpR', 0.4],
  ['mouthDimpleL', 'mouthSmileL', 0.3], ['mouthDimpleR', 'mouthSmileR', 0.3], ['mouthShrugLower', 'mouthFrownL', 0.3], ['mouthShrugLower', 'mouthFrownR', 0.3],
  ['mouthLowerDownL', 'jawOpen', 0.06], ['mouthLowerDownR', 'jawOpen', 0.06], ['browInnerUpL', 'browInnerUp', 0.5], ['browInnerUpR', 'browInnerUp', 0.5], ['lipTighten', 'mouthPressL', 0.5], ['lipTighten', 'mouthPressR', 0.5]].map(([a, b, k]) => [C[a], C[b], k]);
export const IS_CORE = Uint8Array.from(CH, n => CORE.has(n) ? 1 : 0);
