// Resolves face channels (visemes and ARKit shapes) into weights of the shapes a head carries.

// Each viseme is a whole mouth pose at conversational strength, jaw included.
const both = o => { const r = {}; for (const [k, v] of Object.entries(o)) { if (SIDED.has(k)) { r[k + 'L'] = v; r[k + 'R'] = v; } else r[k] = v; } return r; };
const SIDED = new Set(['mouthSmile', 'mouthFrown', 'mouthDimple', 'mouthStretch', 'mouthPress', 'mouthLowerDown', 'mouthUpperUp', 'cheekSquint', 'eyeSquint', 'eyeWide', 'browDown', 'browOuterUp', 'noseSneer', 'eyeBlink']);
export const VISEME_MIX = {
  sil: {},
  PP: both({ mouthPress: 0.7, mouthRollLower: 0.3, mouthRollUpper: 0.2, mouthShrugLower: 0.2 }),
  FF: both({ jawOpen: 0.06, mouthRollLower: 0.8, mouthUpperUp: 0.45, mouthShrugLower: 0.3 }),
  TH: both({ jawOpen: 0.16, tongueOut: 0.7, tongueUp: 0.3, mouthUpperUp: 0.25, mouthLowerDown: 0.2 }),
  DD: both({ jawOpen: 0.16, tongueUp: 0.9, mouthUpperUp: 0.4, mouthLowerDown: 0.25, mouthStretch: 0.2 }),
  kk: both({ jawOpen: 0.2, mouthStretch: 0.3, mouthUpperUp: 0.4, mouthLowerDown: 0.2 }),
  CH: both({ jawOpen: 0.1, mouthFunnel: 0.5, mouthUpperUp: 0.35, mouthLowerDown: 0.3, mouthStretch: 0.1 }),
  SS: both({ jawOpen: 0.05, mouthStretch: 0.35, mouthUpperUp: 0.4, mouthLowerDown: 0.45 }),
  nn: both({ jawOpen: 0.18, tongueUp: 1, mouthUpperUp: 0.4, mouthLowerDown: 0.2, mouthStretch: 0.2 }),
  RR: both({ jawOpen: 0.14, mouthFunnel: 0.35, mouthPucker: 0.15, tongueUp: 0.4 }),
  aa: both({ jawOpen: 0.36, mouthLowerDown: 0.2, mouthUpperUp: 0.5, mouthStretch: 0.4, mouthDimple: 0.3 }),
  E: both({ jawOpen: 0.2, mouthStretch: 0.5, mouthSmile: 0.2, mouthLowerDown: 0.25, mouthUpperUp: 0.45 }),
  I: both({ jawOpen: 0.12, mouthStretch: 0.45, mouthSmile: 0.25, mouthLowerDown: 0.3, mouthUpperUp: 0.45 }),
  O: both({ jawOpen: 0.25, mouthFunnel: 0.45, mouthPucker: 0.1, mouthUpperUp: 0.5, mouthLowerDown: 0.25 }),
  U: both({ jawOpen: 0.07, mouthPucker: 0.75, mouthFunnel: 0.3 }),
};
const VIS = Object.entries(VISEME_MIX).map(([k, m]) => [k, Object.entries(m)]);
const OPENERS = ['jawOpen', 'mouthLowerDownL', 'mouthLowerDownR', 'mouthUpperUpL', 'mouthUpperUpR', 'mouthFunnel', 'tongueUp', 'tongueOut'];
const clamp01 = v => (v > 0 ? (v < 1 ? v : 1) : 0);

// names: the shapes of the head. Returns a resolver whose `w` holds one weight per shape.
export function resolver(names, { lidUp = 0.35, lidDown = 0.35, maxJaw = 1 } = {}) {
  const at = Object.fromEntries(names.map((n, i) => [n, i])), w = new Float32Array(names.length);
  const vis = VIS.map(([k, m]) => [k, m.filter(([n]) => n in at).map(([n, v]) => [at[n], v])]);
  const open = OPENERS.filter(n => n in at).map(n => at[n]);
  const g = n => (n in at ? w[at[n]] : 0), mul = (n, k) => { if (n in at) w[at[n]] *= k; }, add = (n, v) => { if (n in at) w[at[n]] += v; };
  const side = ['L', 'R'].map(s => ({ s, blink: 'eyeBlink' + s, lids: ['eyeWide' + s, 'eyeSquint' + s, 'cheekSquint' + s] }));
  const out = { w, at, jaw: 0, blinkL: 0, blinkR: 0, brow: 0, smile: 0, frown: 0 };
  out.solve = (face, gaze, autoLids = true) => {
    w.fill(0);
    for (const k in face) { const i = at[k]; if (i !== undefined) w[i] = clamp01(face[k]); }
    let sum = 0; for (const [k] of vis) sum += clamp01(face[k]);
    if (sum > 0) {
      const norm = sum > 1 ? 1 / sum : 1;
      for (const [k, m] of vis) { const v = clamp01(face[k]) * norm; if (v > 0) for (const [i, x] of m) w[i] += x * v; }
      // closed lips win over whatever else is open
      const shut = clamp01(face.PP) * norm + 0.4 * clamp01(face.FF) * norm;
      if (shut > 0) for (const i of open) w[i] *= 1 - shut * (i === at.jawOpen && face.FF > 0 && !(face.PP > 0) ? 0.5 : 1);
    }
    // gaze carries the lids with it
    if (autoLids && gaze) { if (gaze.pitch > 0) add('eyeLookUp', clamp01(gaze.pitch / lidUp)); else add('eyeLookDown', clamp01(-gaze.pitch / lidDown)); }
    for (const S of side) {
      const b = clamp01(g(S.blink)); out['blink' + S.s] = b;
      if (b > 0) { for (const n of S.lids) mul(n, 1 - b); mul('eyeLookUp', 1 - b * 0.5); mul('eyeLookDown', 1 - b * 0.5); }
    }
    // shapes that pull the mouth apart in opposite ways share one budget
    const round = g('mouthFunnel') + g('mouthPucker');
    if (round > 1) { mul('mouthFunnel', 1 / round); mul('mouthPucker', 1 / round); }
    for (const s of ['L', 'R']) {
      const wide = g('mouthSmile' + s) + g('mouthStretch' + s) + g('mouthDimple' + s);
      const k = (wide > 1.1 ? 1.1 / wide : 1) * (1 - 0.6 * Math.min(1, round));
      if (k < 1) for (const n of ['mouthSmile', 'mouthStretch', 'mouthDimple']) mul(n + s, k);
    }
    if ('jawOpen' in at) {
      let j = w[at.jawOpen]; if (j > 0.7) j = 0.7 + 0.3 * Math.tanh((j - 0.7) / 0.3);
      w[at.jawOpen] = j = Math.min(j, maxJaw);
      if ('mouthClose' in at) w[at.mouthClose] = Math.min(w[at.mouthClose], j);
      out.jaw = j;
    }
    for (let i = 0; i < w.length; i++) if (w[i] > 1.2) w[i] = 1.2;
    out.brow = clamp01(g('browInnerUp') + 0.5 * (g('browOuterUpL') + g('browOuterUpR')));
    out.smile = clamp01(0.5 * (g('mouthSmileL') + g('mouthSmileR') + g('cheekSquintL') + g('cheekSquintR') + g('eyeSquintL') + g('eyeSquintR')));
    out.frown = clamp01(0.5 * (g('browDownL') + g('browDownR') + g('noseSneerL') + g('noseSneerR')));
    return out;
  };
  return out;
}
