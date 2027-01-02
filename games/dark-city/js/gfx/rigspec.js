// What a description of shot lighting may say, and how descriptions combine. Free of three.js.

// `key` and `rim`: 1 is the usual level. `fill`: light on the shadow side as a share of the key.
// Angles in degrees off the line from the face to the lens: 0 from the lens, 90 from the side, 180 from behind.
export const RIG_BASE = {
  strength: 1, gain: 1, ev: 0,
  key: 1, fill: 0.1, rim: 1, eye: 1, outline: 0.3,
  angle: 74, range: [58, 100], elevation: 26, elRange: [14, 42],
  rimAngle: 140, rimElevation: 18, rimSide: -1,
  dist: 1.5, soft: 1, shadow: 1, specular: 0.9, reach: 1.0,
  keep: 0.22, motivate: 0.6, tint: 0.7, follow: 0.4,
  second: 0.75, play: 0, wide: [1.5, 3.4], fade: 0.4,
};

export const RIG_PRESETS = {
  auto: {},
  side: { angle: 85, range: [78, 95], elevation: 18, elRange: [10, 30] },
  split: { angle: 92, range: [90, 95], elevation: 8, elRange: [5, 12], fill: 0.04, keep: 0.12, soft: 0.5, rim: 0.5 },
  top: { angle: 50, range: [25, 90], elevation: 68, elRange: [62, 75], fill: 0.08, keep: 0.2, soft: 0.8, key: 1.15 },
  under: { angle: 45, range: [30, 70], elevation: -25, elRange: [-30, -18], fill: 0.08, keep: 0.2 },
  back: { angle: 122, range: [112, 135], elevation: 25, elRange: [15, 40], key: 1.4, fill: 0.08, rim: 0.6 },
  three: { angle: 48, range: [40, 58], elevation: 30, elRange: [22, 38], fill: 0.14 },
  front: { angle: 20, range: [10, 32], elevation: 22, elRange: [15, 30], fill: 0.2 },
  soft: { angle: 60, range: [45, 80], fill: 0.22, soft: 2.2, keep: 0.45, rim: 0.7 },
  hard: { soft: 0.4, fill: 0.06, keep: 0.15 },
  noir: { angle: 95, range: [85, 110], elevation: 32, key: 1.1, fill: 0.05, keep: 0.12, soft: 0.6, rim: 1.2, reach: 0.9 },
  silhouette: { angle: 150, range: [140, 165], key: 1.6, fill: 0.03, keep: 0.08, rim: 1.8, rimSide: 1, eye: 0 },
  natural: { strength: 0.7, key: 0.8, fill: 0.2, keep: 0.65, rim: 0.6, soft: 1.6, follow: 0.7 },
  candle: { angle: 60, range: [45, 80], elevation: -10, elRange: [-15, 0], fill: 0.07, keep: 0.15, color: [1, 0.5, 0.18], flicker: 'candle', reach: 0.8, dist: 0.9 },
  blinds: { angle: 70, range: [60, 85], elevation: 20, elRange: [15, 28], gobo: 'blinds', slats: 9, soft: 0.5, fill: 0.07, keep: 0.15, key: 1.4 },
  off: { off: true },
};

// Presets that mean exactly where the key stands.
const GUARDLESS = new Set(['split', 'top', 'under', 'back', 'silhouette', 'candle']);

const DAY = { strength: 0.6, key: 0.7, fill: 0.2, keep: 0.8, rim: 0.5, soft: 1.8, follow: 0.7, tint: 0.9 };
// Defaults for each look.
export const RIG_LOOKS = {
  day: DAY, dawn: DAY, memory: DAY, flashback: DAY,
  dream: { strength: 0.7, fill: 0.2, keep: 0.6, soft: 1.8 },
  space: { strength: 0.7, keep: 0.6, follow: 0.6 },
  underworld: { tint: 0.9, rim: 1.2 }, lab: { tint: 0.9 }, club: { tint: 0.85, rim: 1.2 },
  warm: { fill: 0.12, keep: 0.3 }, office: { fill: 0.11, keep: 0.3 },
};

const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isCol = v => typeof v === 'string' || Array.isArray(v) || !!v?.isColor || (typeof v === 'number' && v > 255);
const ALIAS = { k: 'key', i: 'key', ang: 'angle', el: 'elevation', up: 'elevation', style: 'preset', who: 'subject', keyColor: 'color', colour: 'color', intensity: 'gain', spec: 'specular', fillColour: 'fillColor', rimColour: 'rimColor' };

// Any accepted form as a plain object; null when nothing is said.
export function normRig(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0 || d === 'off' || d === 'none') return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) ? { gain: Math.max(0, d) } : null;
  if (typeof d === 'string') return RIG_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = {};
  for (const k in d) if (d[k] !== undefined && d[k] !== null) o[ALIAS[k] && d[ALIAS[k]] === undefined ? ALIAS[k] : k] = d[k];
  if (isCol(o.key)) { o.color ??= o.key; delete o.key; }
  if (isCol(o.rim)) { o.rimColor ??= o.rim; delete o.rim; }
  if (isCol(o.fill)) { o.fillColor ??= o.fill; delete o.fill; }
  if (o.preset === 'off' || o.preset === 'none') o.off = true;
  if (o.angle !== undefined && o.range === undefined) { o.range = [o.angle, o.angle]; o.fixed = true; }
  if (o.elevation !== undefined && o.elRange === undefined) { o.elRange = [o.elevation, o.elevation]; o.fixed = true; }
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) delete o.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * 0.5, o.wide];
  if (o.shadow === true) o.shadow = 1; else if (o.shadow === false) o.shadow = 0;
  return o;
}

const ASIDE = new Set(['grade', 'trim', 'fade', 'hold']);
// Whether a description speaks about the light itself.
export const saysLight = d => { const n = normRig(d); if (!n) return false; const k = Object.keys(n); return !k.length || k.some(x => !ASIDE.has(x)); };

// Lays descriptions over one another; later ones win.
export function mergeRig(base, ...layers) {
  let o = { ...base, off: false };
  for (const l of layers) {
    const n = normRig(l); if (!n) continue;
    const trim = n.trim ?? n.grade;
    if (trim !== undefined) o.trim = isObj(trim) && isObj(o.trim) ? { ...o.trim, ...trim } : trim;
    if (n.off) { o.off = true; continue; }
    if (!saysLight(l)) { if (n.fade !== undefined) o.fade = n.fade; continue; }
    o.off = false;
    if (n.preset && RIG_PRESETS[n.preset]) {
      if (n.preset === 'auto') o = { ...base, off: false, trim: o.trim };
      o.fixed = GUARDLESS.has(n.preset);
      Object.assign(o, RIG_PRESETS[n.preset]);
    }
    for (const k in n) if (k !== 'grade' && k !== 'trim' && k !== 'hold') o[k] = n[k];
  }
  return o;
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// Chooses side, angle and elevation of the key, in degrees.
// src: { az, el, w } of the motivating light, az signed (+ is screen right), or null.
// face: signed azimuth the face points, in the same frame.
export function placeKey(S, src, face, held, pose = {}) {
  let side;
  const s = S.side;
  if (s === 'left' || s === -1 || s === 'l') side = -1;
  else if (s === 'right' || s === 1 || s === 'r') side = 1;
  else if (s === 'short') side = face > 0 ? -1 : 1;
  else if (s === 'broad') side = face > 0 ? 1 : -1;
  else if (held) side = held;
  else {
    const lit = src && Math.abs(src.az) > 12 && Math.abs(src.az) < 168 ? (src.az > 0 ? 1 : -1) : 0;
    // a turned face is lit from the side it turns toward, which leaves the near cheek in shade
    const toward = Math.abs(face) > 10 && Math.abs(face) < 120 ? (face > 0 ? 1 : -1) : 0;
    side = toward && Math.abs(face) > 18 && !(lit && src.strong) ? toward : lit || toward || 1;
  }
  let a = S.angle, e = S.elevation;
  if (src) {
    const m = clamp(S.motivate, 0, 1);
    if ((src.az > 0 ? 1 : -1) === side) a += (clamp(Math.abs(src.az), S.range[0], S.range[1]) - a) * m;
    e += (clamp(src.el, S.elRange[0], S.elRange[1]) - e) * m;
  }
  a = clamp(a, S.range[0], S.range[1]); e = clamp(e, S.elRange[0], S.elRange[1]);
  if (S.guard !== false && !S.fixed) {
    // keep some of the key on the face when it turns away, bows, or hides under a brim
    if (Math.abs(face) < 120) {
      // hold the key between 50 and 90 degrees off the nose, where a face shows its form
      const rel = side * (side * a - face);
      if (rel < 50) a = Math.min(125, a + (50 - rel)); else if (rel > 90) a = Math.max(25, a - (rel - 90));
    }
    const bow = clamp((pose.pitch || 0) + 8, -35, 0) * 0.7; // heads hang a little low at rest
    e = Math.max(e + bow, 6 + bow * 0.5);
    if (pose.hat) { e = Math.min(e, Math.max(-14, 14 + bow * 1.2)); a = Math.min(a, 75); }
    if (pose.hat && pose.collar && Math.abs(face) < 60) {
      // boxed in by a brim above and a tall collar at the sides, a face is reached only through the opening before it
      const rel = clamp(side * (side * a - face), 35, 48);
      a = clamp(side * (face + side * rel), 15, 90);
      e = clamp(Math.min(e, (pose.pitch || 0) + 14), -22, 14);
      return { side, angle: a, elevation: e, boxed: true };
    }
  }
  return { side, angle: a, elevation: e };
}

// What a key gives up and gains to reach a face shut in by brim and collar.
export const BOXED = { gain: 1.3, fill: 1.5, soft: 1.6, shadow: 0.75 };

// Colour of unit brightness, drawn `t` of the way from white toward c.
export function hue(c, t, out = [1, 1, 1]) {
  const l = lum(c);
  if (!(l > 1e-6)) { out[0] = out[1] = out[2] = 1; return out; }
  for (let i = 0; i < 3; i++) out[i] = 1 + (Math.min(4, c[i] / l) - 1) * t;
  const k = 1 / Math.max(1e-6, lum(out));
  for (let i = 0; i < 3; i++) out[i] *= k;
  return out;
}

// Irradiance of the key: the nominal level, leaning toward what the room really gives.
export function keyLevel(nominal, room, follow) {
  const r = clamp(room / nominal, 0.5, 2.5);
  return nominal * Math.pow(r, clamp(follow, 0, 1));
}
