// Vocabulary for lighting one shot. Pure data, shared by the rig and the tests. See README.md, "Shot lighting".

export const SHOT = {
  preset: 'auto', strength: 1, gain: 1, ev: 0,
  key: 1, fill: 0.2, rim: 1,
  color: null, fillColor: null, rimColor: null, tint: 0.55,
  side: null, angle: 62, elevation: 24, range: [52, 80],
  from: null, pos: null, soft: 1, shadow: 1,
  rimAngle: 140, rimSide: -1,
  keep: null, reach: 1.3, spill: 0,
  subject: null, at: null, with: null, second: 0.85,
  wide: null, lock: null, flicker: 0, fade: 0.4,
  off: false,
};

export const PRESETS = {
  auto: {},
  side: { angle: 88, range: [80, 100], elevation: 18, fill: 0.14, keep: 0.22 },
  back: { angle: 125, range: [115, 140], elevation: 22, key: 1.5, fill: 0.16, rim: 1.3, rimSide: 1, keep: 0.3 },
  three: { angle: 45, range: [38, 55], elevation: 28, fill: 0.22 },
  front: { angle: 15, range: [0, 25], elevation: 20, fill: 0.4, soft: 1.4, key: 0.85 },
  top: { angle: 40, range: [20, 70], elevation: 68, key: 1.2, fill: 0.15, keep: 0.22 },
  under: { angle: 30, range: [10, 50], elevation: -35, fill: 0.12, keep: 0.2 },
  soft: { angle: 55, range: [40, 80], soft: 1.8, fill: 0.35, rim: 0.7, shadow: 0.6, keep: 0.4 },
  hard: { angle: 75, range: [60, 95], soft: 0.3, fill: 0.1, key: 1.15, keep: 0.18 },
  lowkey: { angle: 85, range: [70, 110], soft: 0.6, fill: 0.06, key: 0.9, rim: 1.2, keep: 0.12 },
  silhouette: { angle: 150, range: [140, 165], key: 1.6, fill: 0.02, rim: 2, rimSide: 1, keep: 0.08 },
  natural: { key: 0, fill: 0.12, rim: 0.6, keep: 1 },
  off: { off: true },
};
const ALIAS = { default: 'auto', on: 'auto', none: 'off', rim: 'back', backlight: 'back', quarter: 'three', rembrandt: 'three', flat: 'front', low: 'lowkey', moody: 'lowkey', noir: 'lowkey', dramatic: 'hard' };

// Any accepted spelling as a plain object of the fields it sets.
export function describe(d) {
  if (d === undefined || d === null) return null;
  if (d === false) return { off: true };
  if (d === true) return { off: false };
  if (typeof d === 'number') return { gain: d, off: false };
  if (typeof d === 'string') return { preset: d };
  return typeof d === 'object' ? d : null;
}

// Does this description ask for light of its own, beyond a grade trim?
export function directs(d) {
  const o = describe(d); if (!o) return false;
  return Object.keys(o).some(k => k !== 'grade' && k !== 'zones' && k !== 'fade' && o[k] !== undefined);
}

const presetOf = n => PRESETS[n] || PRESETS[ALIAS[n]] || null;

// Folds layers, weakest first, over the defaults. `at` picks zones. `base` holds the look's own defaults.
export function resolveShot(layers, at = null, base = null) {
  const B = base ? { ...SHOT, ...base } : SHOT;
  const o = { ...B, set: {} }; let grade = null;
  const apply = d => {
    const L = describe(d); if (!L) return;
    if (L.preset !== undefined) {
      const P = presetOf(L.preset);
      if (P) {
        // a new preset starts its shaping afresh but keeps what places the light
        for (const k of ['angle', 'range', 'elevation', 'key', 'fill', 'rim', 'rimSide', 'rimAngle', 'soft', 'shadow', 'keep', 'off']) o[k] = B[k];
        o.set = {}; Object.assign(o, P, { preset: PRESETS[L.preset] ? L.preset : ALIAS[L.preset] });
        if (base) for (const k of ['key', 'fill', 'rim']) if (P[k] !== undefined && base[k] !== undefined) o[k] = P[k] * base[k] / SHOT[k];
      }
    } else if (directs(L) && L.off === undefined) o.off = false;
    if (L.angle !== undefined && L.range === undefined) o.range = [L.angle, L.angle];
    for (const k in L) {
      if (k === 'preset' || k === 'zones' || L[k] === undefined) continue;
      if (k === 'grade') grade = addGrade(grade, L[k]); else { o[k] = L[k]; o.set[k] = true; }
    }
    if (L.zones && at) for (const z of L.zones) { const b = z.box; if (b && at[0] >= b[0] && at[1] >= b[1] && at[2] >= b[2] && at[0] <= b[3] && at[1] <= b[4] && at[2] <= b[5]) apply(z.light); }
  };
  for (const l of layers) apply(l);
  o.shadow = o.shadow === false ? 0 : o.shadow === true ? 1 : +o.shadow || 0;
  o.grade = grade;
  return o;
}

// How much of the rig a shot of this size gets. `size` is the share of frame height a head fills.
export function shotWeight(size, wide, directed) {
  if (wide === true) return 1;
  if (wide === undefined || wide === null) { if (directed) return 1; wide = [0.13, 0.065]; }
  const [full, none] = Array.isArray(wide) ? wide : [wide, wide * 0.5];
  const t = Math.min(1, Math.max(0, (size - none) / Math.max(1e-4, full - none)));
  return t * t * (3 - 2 * t);
}

// ------------------------------------------------------------------ grade trims
export const GRADE = { ev: 0, contrast: 1, sat: 1, warm: 0, tint: [1, 1, 1], black: 0, vignette: 1, bloom: 1, grain: 1 };
const hex = c => {
  if (Array.isArray(c)) return c;
  if (typeof c === 'number') c = '#' + c.toString(16).padStart(6, '0');
  let h = String(c).replace('#', ''); if (h.length === 3) h = [...h].map(x => x + x).join('');
  const n = parseInt(h, 16); if (!Number.isFinite(n)) return [1, 1, 1];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => (v / 255) ** 2.2);
};
export function addGrade(a, b) {
  if (b === undefined || b === null || b === false) return a;
  if (typeof b === 'number') b = { ev: b };
  const o = { ...(a || GRADE) };
  for (const k of ['ev', 'warm', 'black']) if (b[k] !== undefined) o[k] += b[k];
  if (b.exposure !== undefined) o.ev += b.exposure;
  for (const k of ['contrast', 'sat', 'vignette', 'bloom', 'grain']) if (b[k] !== undefined) o[k] *= b[k];
  if (b.saturation !== undefined) o.sat *= b.saturation;
  if (b.tint !== undefined) { const t = hex(b.tint); o.tint = o.tint.map((v, i) => v * t[i]); }
  return o;
}
export function mixGrade(a, b, t) {
  a ||= GRADE; b ||= GRADE; const o = {};
  for (const k in GRADE) o[k] = k === 'tint' ? a.tint.map((v, i) => v + (b.tint[i] - v) * t) : a[k] + (b[k] - a[k]) * t;
  return o;
}
