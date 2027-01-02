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
  if (t.ambient !== 1) { o.amb = mul(o.amb, t.ambient); o.gnd = mul(o.gnd, t.ambient); o.inFill = (o.inFill || 0) * t.ambient; o.ambK = t.ambient; }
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
export const TRIMS = {};
