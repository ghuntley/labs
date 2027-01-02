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
  [/^mouthPress|^lipTighten/, [0.1, 1, 0.3]], [/^mouthRoll/, [0.1, 1, 0.3]], [/^mouthShrug/, [0.15, 0.8, 0.3]], [/^mouthClose/, [0, 1, 1]],
  [/^mouthSmile/, [0.85, 0.8, 0.3]], [/^mouthFrown/, [0.6, 0.8, 0.25]], [/^mouthDimple/, [0.6, 0.8, 0.2]], [/^mouthStretch/, [0.35, 0.3, 0.1]],
  [/^mouthUpperUp/, [0.4, 0, 0.15]], [/^mouthLowerDown/, [0.3, 0, 0.15]], [/^mouth(Funnel|Pucker)/, [0.25, 0, 1]], [/^mouth(Left|Right)/, [0.4, 0.6, 0.4]],
  [/^jaw(Left|Right|Forward)/, [0.6, 0.5, 0.5]], [/^cheekSquint/, [1.05, 1, 1]], [/^eyeSquint/, [0.95, 1, 1]], [/^cheek(Puff|Suck)/, [0.3, 1, 1]], [/^tongue/, [0, 0, 1]],
  [/^neckTension/, [0.6, 0.2, 0.3]], [/^noseSneer/, [0.9, 0.6, 0.7]],
];
export const KEEP = new Float32Array(NCH).fill(1), KEEP_C = new Float32Array(NCH).fill(1), KEEP_R = new Float32Array(NCH).fill(1);
CH.forEach((n, i) => { const m = MIX.find(([r]) => r.test(n)); if (m) [KEEP[i], KEEP_C[i], KEEP_R[i]] = m[1]; });

// Ceilings enforced on the final mix, whatever contributed to it: [channel, most allowed on a full closure, most allowed under full rounding].
// The first group parts the lips; the second pulls them wide.
export const GUARD = [];
for (const [n, c, r] of [['mouthUpperUp', 0, 0.12], ['mouthLowerDown', 0, 0.1], ['mouthShrugUpper', 0, 0.1], ['neckTension', 0.1, 0.2], ['tongueOut', 0, 1],
  ['mouthSmile', 0.8, 0.3], ['mouthStretch', 0.25, 0.12], ['mouthDimple', 0.6, 0.15], ['mouthFrown', 0.6, 0.25], ['mouthShrugLower', 0.5, 0.15], ['mouthRollLower', 0.4, 0.15], ['mouthRollUpper', 0.4, 0.1], ['mouthPress', 1, 0.15], ['lipTighten', 1, 0.1]])
  for (const k in expand({ [n]: 1 })) GUARD.push([C[k], c, r]);
// Lip-parting channels from an expression follow how open the jaw is, so teeth are not bared on every sound.
export const PARTS = Uint8Array.from(CH, n => /^mouth(UpperUp|LowerDown|Stretch|ShrugUpper)/.test(n) ? 1 : 0);

// Strength of cast's shapes that these tables were tuned against (meta.face.calRev 2), relative to its first revision.
export const CAL_REV = 2;
export const STRENGTH = { mouthSmileL: 1.33, mouthSmileR: 1.33, mouthStretchL: 1.25, mouthStretchR: 1.25 };
// Per-channel gains that bring a head to that tuning. `meta` is figure.meta.face; `extra` multiplies on top.
export function calibration(meta = {}, extra) {
  const g = {};
  const cast = meta.calRev !== undefined || meta.strength || meta.lids === 'cast';
  if (cast && meta.kind !== 'jaw') {
    const have = meta.strength || ((meta.calRev || 1) >= CAL_REV ? STRENGTH : {});
    for (const k of new Set([...Object.keys(STRENGTH), ...Object.keys(have)])) { const r = (STRENGTH[k] || 1) / (have[k] || 1); if (Math.abs(r - 1) > 0.01) g[k] = r; }
  }
  for (const src of [meta.calibrate, extra]) for (const [k, v] of Object.entries(expand(src || {}))) g[k] = (g[k] ?? 1) * v;
  return Object.keys(g).length ? Float32Array.from(CH, n => g[n] ?? 1) : null;
}

// Channels kept on the cheapest tier.
export const CORE = new Set(['eyeBlinkL', 'eyeBlinkR', 'eyeWideL', 'eyeWideR', 'eyeSquintL', 'eyeSquintR', 'browDownL', 'browDownR', 'browInnerUp', 'browOuterUpL', 'browOuterUpR',
  'jawOpen', 'mouthClose', 'mouthFunnel', 'mouthPucker', 'mouthSmileL', 'mouthSmileR', 'mouthFrownL', 'mouthFrownR', 'mouthPressL', 'mouthPressR', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthStretchL', 'mouthStretchR', ...VIS]);
// Where dropped channels go on that tier.
export const FOLD = [['cheekSquintL', 'eyeSquintL', 0.5], ['cheekSquintR', 'eyeSquintR', 0.5], ['noseSneerL', 'mouthUpperUpL', 0.4], ['noseSneerR', 'mouthUpperUpR', 0.4],
  ['mouthDimpleL', 'mouthSmileL', 0.3], ['mouthDimpleR', 'mouthSmileR', 0.3], ['mouthShrugLower', 'mouthFrownL', 0.3], ['mouthShrugLower', 'mouthFrownR', 0.3],
  ['mouthLowerDownL', 'jawOpen', 0.06], ['mouthLowerDownR', 'jawOpen', 0.06], ['browInnerUpL', 'browInnerUp', 0.5], ['browInnerUpR', 'browInnerUp', 0.5], ['lipTighten', 'mouthPressL', 0.5], ['lipTighten', 'mouthPressR', 0.5]].map(([a, b, k]) => [C[a], C[b], k]);
export const IS_CORE = Uint8Array.from(CH, n => CORE.has(n) ? 1 : 0);
