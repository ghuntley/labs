// Choices behind the shot-lighting rig: descriptions, presets, who to light and from where. Pure logic.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

export const SHOT_TUNE = {
  follow: 0.5,          // how far the key's level follows the light measured at the subject (0 = fixed per look)
  dayLevel: 0.85,       // radiance of a white surface under a key of 1, after exposure
  minK: 0.85, maxK: 1.2,
  knee: 0.75,           // exposed radiance where the key starts to roll off on pale surfaces
  fadeSec: 0.5,         // easing within a shot
  trackSec: 1.2,        // how slowly the key follows a turning head
  rimK: 0.5,
  maxSubjects: 4,
  // Face shadows, in sizes of the subject (about a metre for a person).
  shadowWide: 0.7, shadowTight: 0.32, // half width of the map in wider shots and in close-ups
  shadowOffset: 0.003,                // how far the lookup steps off the surface
  shadowSpread: 1,                    // scale on the width of the penumbra
};

// `key` and `rim` 1 are the normal levels for the look. `fill` is the light on the shadow side as a share of the key.
// Angles are degrees off the line from the subject to the lens: 0 from the lens, 90 from the side, 180 from behind.
export const SHOT_BASE = {
  strength: 1, gain: 1, ev: 0,
  key: 1, fill: 0.28, rim: 1,
  angle: 58, elevation: 24, range: [45, 75],
  rimAngle: 125, rimElevation: 30, rimSide: -1,
  soft: 1.3, shadow: 0.85, specular: 0.8, reach: 1.4,
  keep: 0.35, motivate: 0.6, tint: 0.8,
  second: 0.92, group: true, play: 0,
  wide: [2.4, 6],
};

export const SHOT_PRESETS = {
  auto: {},
  three: { angle: 45, range: [38, 55], elevation: 28 },
  side: { angle: 80, range: [72, 92], elevation: 20 },
  back: { angle: 115, range: [105, 128], elevation: 24, key: 1.3, fill: 0.2, rim: 0.8, track: false },
  front: { angle: 25, range: [15, 35], elevation: 25, fill: 0.32 },
  top: { angle: 55, range: [30, 110], elevation: 65, fill: 0.2, track: false },
  under: { angle: 50, range: [35, 75], elevation: -25, fill: 0.16, rim: 0.6 },
  soft: { angle: 52, range: [40, 68], fill: 0.36, soft: 2, keep: 0.45, rim: 0.7, shadow: 0.75 },
  hard: { soft: 0.4, fill: 0.14, keep: 0.2, shadow: 1 },
  dramatic: { angle: 85, range: [75, 105], elevation: 30, key: 1.15, fill: 0.12, keep: 0.15, soft: 0.6, rim: 1.3, shadow: 1 },
  villain: { angle: 72, range: [60, 92], elevation: -12, fill: 0.13, keep: 0.2, soft: 0.7, rim: 1.3 },
  silhouette: { angle: 150, range: [135, 165], key: 1.5, fill: 0.06, keep: 0.1, rim: 1.8, rimSide: 1, track: false },
  natural: { strength: 0.6, key: 0.85, fill: 0.34, keep: 0.6, rim: 0.6, soft: 1.6 },
  fire: { angle: 62, range: [45, 85], elevation: -4, fill: 0.16, keep: 0.25, color: '#ff9a48', flicker: 'fire', reach: 1.1 },
  candle: { angle: 58, range: [45, 80], elevation: -2, fill: 0.17, keep: 0.25, color: '#ffb46a', flicker: 'candle', reach: 1 },
  moon: { angle: 95, range: [80, 115], elevation: 35, fill: 0.2, color: '#9fb8ff', rim: 1.3 },
  stage: { angle: 42, range: [30, 60], elevation: 40, key: 1.15, fill: 0.22, soft: 0.6, rim: 1.3 },
  off: { off: true },
};

const DAY = { strength: 0.9, angle: 55, range: [42, 72], fill: 0.36, keep: 0.5, rim: 0.7, soft: 1.5, shadow: 0.85, level: 0.95 };
const LOW_SUN = { strength: 0.95, angle: 62, range: [48, 82], elevation: 18, fill: 0.3, keep: 0.45, rim: 1.1, tint: 0.9, level: 0.82 };
const GREY = { strength: 0.8, angle: 55, range: [42, 72], elevation: 30, fill: 0.42, keep: 0.5, rim: 0.5, soft: 2, shadow: 0.7, level: 0.75 };
const NIGHT = { angle: 62, range: [48, 80], fill: 0.28, keep: 0.4, rim: 1.2, level: 0.46 };
const HALL = { angle: 56, range: [44, 72], elevation: 26, fill: 0.32, keep: 0.4, rim: 0.9, soft: 1.4, level: 0.8 };
const HEARTH = { angle: 56, range: [45, 72], elevation: 16, fill: 0.28, keep: 0.35, rim: 1, tint: 0.9, level: 0.66 };
const DARK = { angle: 62, range: [48, 80], elevation: 22, fill: 0.25, keep: 0.35, rim: 1.2, level: 0.5 };
const AIRY = { strength: 0.6, angle: 50, fill: 0.45, keep: 0.6, rim: 0.8, soft: 2, shadow: 0.5, level: 0.95 };

export const SHOT_LOOKS = {
  neutral: { ...DAY, strength: 0.7 },
  day: DAY, sea: DAY, forest: { ...DAY, fill: 0.3, rim: 0.9, level: 0.88 }, swamp: { ...LOW_SUN, angle: 58, elevation: 24, level: 0.82 },
  morning: { ...LOW_SUN, angle: 58, fill: 0.34, level: 0.92 }, golden: LOW_SUN, 'sea-dawn': LOW_SUN, 'sea-dusk': { ...LOW_SUN, level: 0.76 }, dusk: { ...LOW_SUN, level: 0.68 }, occupied: { ...LOW_SUN, level: 0.82 },
  overcast: GREY, storm: { ...GREY, strength: 0.9, fill: 0.3, rim: 1, level: 0.56 },
  night: NIGHT, 'forest-night': NIGHT, 'swamp-night': NIGHT, nightmare: { ...NIGHT, level: 0.52 },
  campfire: { ...NIGHT, angle: 58, range: [45, 75], elevation: 8, fill: 0.2, tint: 1, level: 0.55, fillWarm: 0.7 },
  'stage-night': { ...NIGHT, angle: 52, range: [40, 70], elevation: 30, level: 0.6 },
  palace: HALL, school: HALL, theatre: { ...HALL, angle: 52, elevation: 30, rim: 1.1, level: 0.72 },
  'palace-night': { ...HEARTH, elevation: 24 }, cottage: { ...HEARTH, fill: 0.3, level: 0.7 }, candlelit: HEARTH, tavern: HEARTH,
  dungeon: DARK, catacomb: { ...DARK, elevation: 14, tint: 0.95 },
  dream: AIRY, memory: AIRY, magic: { ...AIRY, strength: 0.8, fill: 0.36, tint: 0.9, level: 0.72 },
};

export const shotBase = id => ({ ...SHOT_BASE, level: SHOT_TUNE.dayLevel, ...(SHOT_LOOKS[id] || {}) });

const isColor = v => typeof v === 'string' || Array.isArray(v) || !!v?.isColor;
const NUMS = ['strength', 'gain', 'ev', 'key', 'fill', 'rim', 'angle', 'elevation', 'rimAngle', 'rimElevation', 'rimSide', 'soft', 'specular', 'reach', 'keep', 'motivate', 'tint', 'second', 'play', 'level', 'dist', 'fade', 'keepLamps', 'keepAmbient', 'size', 'radius', 'penumbra'];

// Any accepted form as a plain object, or null when nothing was said.
export function normShot(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0) return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) ? { gain: Math.max(0, d) } : null;
  if (typeof d === 'string') return SHOT_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = { ...d };
  const alias = (a, b) => { if (o[a] !== undefined) { if (o[b] === undefined) o[b] = o[a]; delete o[a]; } };
  if (isColor(o.key)) { o.color ??= o.key; delete o.key; }
  if (isColor(o.rim)) { o.rimColor ??= o.rim; delete o.rim; }
  if (isColor(o.fill)) { o.fillColor ??= o.fill; delete o.fill; }
  alias('keyColor', 'color'); alias('intensity', 'gain'); alias('el', 'elevation'); alias('style', 'preset'); alias('who', 'subject');
  for (const k of NUMS) if (o[k] !== undefined && !Number.isFinite(o[k])) { if (typeof o[k] === 'boolean') o[k] = +o[k]; else delete o[k]; }
  if (o.range !== undefined && !(Array.isArray(o.range) && o.range.length === 2 && o.range.every(Number.isFinite))) delete o.range;
  if (o.range && o.angle === undefined) o.angle = (o.range[0] + o.range[1]) / 2;
  if (o.angle !== undefined && o.range === undefined) o.range = [o.angle, o.angle];
  if (o.elevation !== undefined) o.fixedElevation = true;
  if (o.keep !== undefined) o.fixedKeep = true;
  if (o.rimSide !== undefined) o.fixedRim = true;
  if (o.shadow !== undefined) o.shadow = o.shadow === true ? 1 : +o.shadow || 0;
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) o.wide = SHOT_BASE.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * 0.5, o.wide]; else if (o.wide !== undefined && !(Array.isArray(o.wide) && o.wide[1] > o.wide[0])) delete o.wide;
  return o;
}

const ASIDE = ['hold', 'fade', 'zones', 'zone', 'play'];
export const saysLight = d => { const n = normShot(d); if (!n) return false; const k = Object.keys(n); return !k.length || k.some(x => !ASIDE.includes(x)); };

// Later layers win. A preset replaces the fields it names; 'auto' returns to the base.
export function mergeShot(base, ...layers) {
  const o = { ...base, off: !!base.off }, root = base.root || base; o.root = root;
  for (const l of layers) {
    const n = normShot(l); if (!n) continue;
    if (n.off) { o.off = true; continue; }
    if (saysLight(l)) o.off = false;
    const p = n.preset && SHOT_PRESETS[n.preset];
    if (p) {
      if (n.preset === 'auto') { for (const k in o) delete o[k]; Object.assign(o, root, { off: false, root }); }
      Object.assign(o, p);
      if (p.keep !== undefined) o.fixedKeep = false;
      if (p.rimSide !== undefined) o.fixedRim = true;
      if (p.angle !== undefined && p.track === undefined) delete o.track;
      if (p.elevation !== undefined) o.fixedElevation = false;
    }
    for (const k in n) if (n[k] !== undefined) o[k] = n[k];
  }
  return o;
}

// Share of the rig for a framing. `span` is the frame height at the subject in person-sized metres.
export const framing = (span, wide = SHOT_BASE.wide) => 1 - smooth(wide[0], wide[1], span);

// Lower is better. c: { x, y (ndc), depth, focus, facing -1..1, speaking, named, extra, was }
export function subjectScore(c) {
  const focus = Math.max(0.3, c.focus || c.depth);
  let s = Math.hypot(c.x, c.y * 0.8) + 1.6 * Math.abs(Math.log(c.depth / focus));
  if (c.facing < -0.2) s += 0.9;
  if (c.depth < focus * 0.6) s += 0.8;
  if (c.speaking) s -= 0.5;
  if (c.named) s -= 3;
  if (c.guessed) s -= 0.6;
  if (c.extra) s += 0.5;
  if (c.was) s -= 0.3;
  return s;
}

// lean: -1..1 where the set's light comes from on screen. turn: -1..1 where the face points. x: place in frame.
export function chooseSide(side, lean, turn, x = 0, was = 1) {
  if (side === 'right') return 1;
  if (side === 'left') return -1;
  if (typeof side === 'number' && side) return Math.sign(side);
  const short = Math.abs(turn) > 0.12 ? Math.sign(turn) : 0;
  if (side === 'short' && short) return short;
  if (side === 'broad' && short) return -short;
  // a turned face is lit from the side it looks toward unless the set's light insists
  const v = lean * 1.0 + clamp(turn * 1.8, -1.4, 1.4);
  if (Math.abs(v) > 0.15) return Math.sign(v);
  if (Math.abs(x) > 0.15) return -Math.sign(x);
  return was || 1;
}

// src: angle of the motivating light or null. turn: degrees the face turns toward the key's side.
export function keyAngle(cfg, src, turn) {
  let a = cfg.angle;
  const [lo, hi] = cfg.range || [a, a];
  if (hi <= lo) return a;
  if (src !== null && src !== undefined) a += (clamp(src, lo, hi) - a) * clamp(cfg.motivate ?? 0.6, 0, 1);
  if (cfg.track === false || Math.abs(turn) > 135 || hi > 120) return a;
  // The key sits between where the lens and where the face would put it. Past a three-quarter view
  // it stays near the side, so the cheek the lens sees keeps some light.
  const rel = a * 0.75;
  const byFace = turn + rel;
  a = a + (byFace - a) * 0.55;
  a = clamp(a, Math.max(28, Math.min(lo, 40)), Math.max(hi, 82));
  return clamp(a, Math.min(turn + 10, 78), Math.max(36, turn + 62));
}

// Key elevation for a head pitched `pitch` degrees up.
export function keyElevation(cfg, srcEl, pitch) {
  let el = cfg.elevation;
  if (cfg.fixedElevation) return el;
  if (srcEl !== null && srcEl !== undefined) el += clamp(srcEl - el, -20, 12) * 0.5 * clamp(cfg.motivate ?? 0.6, 0, 1);
  if (cfg.track === false) return el;
  // a bowed head needs the light lower to reach the eyes
  const p = clamp(pitch, -35, 30);
  return clamp(el + p * (p < 0 ? 0.8 : 0.4), Math.min(el, -6), Math.max(el, 42));
}

// Level of a key of 1, in radiance before exposure. `seen` is the light measured at the subject.
export function keyLevel(cfg, seen, exposure = 1) {
  const T = SHOT_TUNE, norm = (cfg.level ?? T.dayLevel) / Math.max(0.2, exposure);
  const k = Math.pow(Math.max(seen, 1e-3) / norm, T.follow);
  return norm * clamp(k, T.minK, T.maxK);
}

// Share of the scene's ambient kept and fill added so the shadow side lands on `want`.
export function balanceFill(want, amb, keep, fixed) {
  let k = keep;
  if (!fixed && amb * k > want) k = want / Math.max(amb, 1e-6);
  return { keep: k, add: Math.max(0, want - amb * k) };
}

// Colour at unit luminance with its saturation limited.
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
export function hue(c, most = 1.3, tint = 1) {
  const l = lum(c); if (!(l > 1e-8)) return [1, 1, 1];
  const o = [c[0] / l, c[1] / l, c[2] / l], spread = Math.max(...o) - Math.min(...o);
  const k = (spread > most ? most / spread : 1) * tint;
  return o.map(v => Math.max(0, 1 + (v - 1) * k));
}

// Colour of a key taken from a light in the set. Firelight and low sun keep their warmth; cold light is held back.
export function keyHue(c, tint = 0.8) {
  const l = lum(c); if (!(l > 1e-8)) return [1, 1, 1];
  const warm = clamp((c[0] - c[2]) / l, 0, 1);
  return hue(c, 1.4 + 0.7 * warm, tint * (0.8 + 0.2 * warm));
}

// Half width of the face shadow map, in sizes of the subject. Close-ups spend the whole map on the head.
// The width moves in steps and holds on to `was`, so it stays put within a shot.
export function shadowFit(span, face, was = 0) {
  const T = SHOT_TUNE, want = clamp(Math.max(span * 0.75, face * 2.2), T.shadowTight, T.shadowWide);
  if (was && want <= was * 1.15 && want >= was * 0.6) return was;
  return clamp(Math.ceil(want * 10 - 0.01) / 10, T.shadowTight, T.shadowWide);
}
