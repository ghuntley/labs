// Corrections laid over the look of one set or one scene. Free of three.js.
//
// A trim is a number (stops of exposure) or {
//   ev                     stops of exposure
//   contrast, sat, bloom, vignette, grain, haze, ambient, lamps, bounce, fog, sun, rim, fill   multipliers
//   warm, magenta          -1..1 white balance
//   tint, shadows, mid, highlights   [r, g, b] multipliers
//   black                  deepens (+) or lifts (-) the darkest values, in display units (0.02 is plain to see)
//   look                   fields of looks.js set outright
//   light                  default shot lighting
//   play, cine             further trims that apply only in play or only in staged shots
// }

export const MULT = ['contrast', 'sat', 'bloom', 'vignette', 'grain', 'haze', 'ambient', 'lamps', 'bounce', 'fog', 'sun', 'rim', 'fill'];
export const ADD = ['ev', 'warm', 'magenta', 'black'];
export const COLS = ['tint', 'shadows', 'mid', 'highlights'];
const ALIAS = { exposure: 'ev', con: 'contrast', saturation: 'sat', vig: 'vignette', shadow: 'shadows', high: 'highlights', amb: 'ambient', toe: 'black' };

export const neutral = () => { const t = {}; for (const k of MULT) t[k] = 1; for (const k of ADD) t[k] = 0; for (const k of COLS) t[k] = [1, 1, 1]; return t; };

// Folds trim `d` into `t`.
export function addTrim(t, d) {
  if (d === undefined || d === null || d === false) return t;
  if (typeof d === 'number') { if (Number.isFinite(d)) t.ev += d; return t; }
  if (typeof d !== 'object') return t;
  for (let k in d) {
    const v = d[k]; k = ALIAS[k] || k;
    if (v === undefined || v === null) continue;
    if (MULT.includes(k)) { if (Number.isFinite(v)) t[k] *= Math.max(0, v); }
    else if (ADD.includes(k)) { if (Number.isFinite(v)) t[k] += v; }
    else if (COLS.includes(k) && Array.isArray(v)) t[k] = t[k].map((c, i) => c * (v[i] ?? 1));
  }
  return t;
}
export const joinTrims = (...list) => list.reduce(addTrim, neutral());

// White balance and tint as one multiplier of unit brightness.
export function balance(t) {
  const w = t.warm, m = t.magenta;
  const c = [(1 + 0.25 * w) * (1 + 0.1 * m), 1 - 0.2 * m, (1 - 0.3 * w) * (1 + 0.1 * m)];
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return c.map((v, i) => v / l * t.tint[i]);
}

// Applies the parts of a trim that act on the look itself. Returns a new look.
export function trimLook(L, t, over) {
  const o = over ? { ...L, ...over } : { ...L };
  const mul = (c, k) => (k === 1 ? c : c.map(v => v * k));
  o.exp *= 2 ** t.ev;
  o.con *= t.contrast; o.sat *= t.sat; o.bloom *= t.bloom; o.vig *= t.vignette; o.grain *= t.grain;
  o.haze *= t.haze; o.lamps *= t.lamps; o.bounce *= t.bounce; o.fog *= t.fog; o.sunI *= t.sun;
  if (t.ambient !== 1) { o.amb = mul(o.amb, t.ambient); o.gnd = mul(o.gnd, t.ambient); o.inFill = (o.inFill || 0) * t.ambient; o.ambK = (o.ambK ?? 1) * t.ambient; }
  o.rim = mul(o.rim, t.rim); o.fill = mul(o.fill, t.fill);
  const b = balance(t);
  o.tint = o.tint.map((v, i) => v * b[i]);
  o.shadow = o.shadow.map((v, i) => v * t.shadows[i]); o.mid = o.mid.map((v, i) => v * t.mid[i]); o.high = o.high.map((v, i) => v * t.highlights[i]);
  o.toe = (o.toe || 0) + t.black;
  return o;
}

// The trims that apply to a set and scene, in order: set, then chapter/*, then chapter/scene.
// An entry may be a function (def, lookId) => trim.
export function trimsFor(table, def, lookId) {
  if (!def) return [];
  const keys = [def.id, def.chapter && `${def.chapter}/*`, def.chapter && def.scene && `${def.chapter}/${def.scene}`];
  const out = [];
  for (const k of keys) {
    let t = k && table[k];
    if (typeof t === 'function') t = t(def, lookId);
    if (t && typeof t === 'object' && t.when && !(typeof t.when === 'function' ? t.when(def, lookId) : [].concat(t.when).includes(lookId))) t = null;
    if (t !== undefined && t !== null && t !== false) out.push(t);
  }
  return out;
}

// Corrections for sets and scenes as they stand. A set that has been relit opts out with env.trim = false.
// `fit` overrides fields of the refit in grade.js.
const COLD = { tone: 0.6, toneCol: [0.5, 1.06, 1.3] };
export const TRIMS = {
  'imprint/rush': { when: 'memory', fit: { ev: -1.15, splitCool: [0.25, 1.4, 2.3], splitWarm: [0.62, 0.42, 0.18], splitAt: 0.32 } },
  'remember/karl': { when: 'memory', fit: { splitWarm: [1.1, 0.68, 0.3], splitAt: 0.1 } },
  school: { when: 'memory', fit: L => (L.meter < 0.05 ? { ev: -0.3, tone: 0.3, cold: 1, deep: 0.5, deepAt: 0.05, hold: 0, split: 0, meter: 0.8, con: 1.08, vig: 1.2, knee: 0.2 } : { hold: 0, split: 0, ev: -0.75, adapt: 0.6, meter: 0.5, amb: 0.4, lamps: 0.6, bounce: 0.6, deep: 1.0, deepAt: 0.07, fog: 0.3, vol: 0.9, cold: 0.6, tone: 0.3, toneCol: [1.2, 1.02, 0.45], con: 1.1, knee: 0.6, vig: 1.3 }) },
  'edge/surrender': { fit: { tone: 0.25, toneCol: COLD.toneCol, split: 0.5, splitCool: [0.5, 1.06, 1.4], splitWarm: [1.3, 1.0, 0.5], splitAt: 0.1, splitDeep: 0.4, ev: 1.0, deep: 0.1, hold: 2.5 }, light: { color: [0.55, 0.9, 1.15], gain: 0.85 } },
  'dawn/hand': { fit: { ...COLD, tone: 0.45, ev: 0.5, deep: 0.3, hold: 3 }, light: { color: [0.7, 0.95, 1.1], gain: 0.7 } },
  'dawn/sun': { fit: { ev: -0.8, hold: 4 } },
  'dawn/ocean': { fit: { tone: 0.4, toneCol: [0.4, 1.05, 1.5] } },
  'dawn/mend': { fit: { tone: 0.3, toneCol: [0.6, 1.05, 1.3] } },
  may: { when: 'warm', fit: { ev: -0.3, tone: 0.45, toneCol: [1.1, 1.0, 0.75], tint: [0.8, 1.03, 1.1], deep: 0.6 } },
  'drawing/may': { fit: { ev: -0.2, tint: [1.08, 1, 0.9] } },
  eddie: { fit: { ev: -0.15, hold: 3, tint: [1, 1, 0.9] } },
  'neptune/slides': { fit: { ev: -0.3, deep: 0.8, deepAt: 0.05, hold: 1.0 } },
  street: { fit: { ev: -0.15, deep: 0.5, hold: 2.4 } },
  lobby: { fit: { ev: -0.1, deep: 0.6, tint: [0.9, 1, 1.15] } },
  automat: { fit: { ev: 0.6, deep: 0.2, hold: 1.2 } },
  supper: { fit: { ev: 0.5, deep: 0.2 } },
  billboard: { fit: { ev: -0.5, deep: 0.7 } },
  corridor: { fit: { ev: -0.2, hold: 3 } },
  grill: { fit: { ev: 0.3, hold: 3 } },
  'remember/fire': { fit: { ev: -0.4, hold: 3, tint: [0.9, 1, 1.2] } },
  outskirts: { fit: { ev: -0.2, hold: 3.5, deep: 0.6 } },
  'dawn/after': { fit: { ev: 0.3 } },
};

// Sets known to have been graded and lit by their owners against the first release, for as long as
// they do not say so themselves with env.graded and env.ownFaceLight.
const relit5 = def => (def.env?.autoFill === false ? { graded: true, ownFaceLight: true } : null);
export const OWNED = { opening: { graded: true, ownFaceLight: true }, alley: relit5, goodwinSt: relit5, avenue: relit5 };
export function ownedBy(def, E = {}) {
  let o = def && OWNED[def.id]; if (typeof o === 'function') o = o(def);
  return { graded: E.graded ?? o?.graded ?? false, ownFaceLight: E.ownFaceLight ?? (E.shotLight !== undefined ? false : o?.ownFaceLight ?? false) };
}
