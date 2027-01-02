// The `light` settings of a shot and the choices made from them. Pure: no renderer needed. See README.md, "Shot lighting".
import { TUNE } from './tuning.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const isColor = v => typeof v === 'string' || Array.isArray(v) || !!v?.isColor;

// strength, rim: 1 is the usual level for the place. fill: light on the shadow side as a share of the lit side.
// angle, height: degrees round from the lens and above the eyes.
export const LIGHT_BASE = {
  side: 'auto', angle: 60, range: [45, 85], height: 24, heights: [8, 40],
  strength: 1, amount: 1, fill: 0.25, rim: 1, soft: 1, shadow: 1,
  tint: 0.55, keep: 0.35, reach: 1.3, others: 0.85, wide: [2.2, 4.5],
  rimAngle: 130, rimHeight: 28,
};

export const LIGHT_PRESETS = {
  auto: {},
  soft: { angle: 45, range: [35, 65], fill: 0.45, soft: 1.8, rim: 0.7, keep: 0.5 },
  hard: { soft: 0.35, fill: 0.18, keep: 0.2 },
  side: { angle: 85, range: [75, 95], height: 15, fill: 0.2 },
  front: { angle: 25, range: [15, 35], height: 25, fill: 0.45 },
  back: { angle: 130, range: [120, 145], height: 25, strength: 1, fill: 0.18, rim: 0.6 },
  top: { angle: 50, range: [20, 110], height: 65, fill: 0.22, soft: 1.2 },
  low: { angle: 60, range: [40, 85], height: -10, fill: 0.18 },
  moody: { angle: 70, range: [55, 95], strength: 0.9, fill: 0.14, keep: 0.15, rim: 1.1, reach: 0.9 },
  silhouette: { angle: 150, range: [140, 165], strength: 1.3, fill: 0.06, keep: 0.1, rim: 1.5 },
  fire: { angle: 65, range: [45, 90], height: 2, fill: 0.16, keep: 0.2, colour: '#ff9a50', flicker: 'fire', reach: 1 },
  candle: { angle: 55, range: [40, 80], height: -6, fill: 0.16, keep: 0.2, colour: '#ffa860', flicker: 'candle', reach: 0.9 },
  moon: { angle: 75, range: [55, 110], height: 35, strength: 0.8, fill: 0.18, colour: '#b4c4ff', rim: 1.2 },
  natural: { amount: 0.6, fill: 0.45, soft: 1.6, rim: 0.6, keep: 0.6 },
  off: { off: true },
};

// What each kind of place asks for.
export const LIGHT_PLACES = {
  day: { angle: 65, range: [52, 88], height: 22, fill: 0.22, soft: 1.5, rim: 0.8, tint: 0.7 },           // daylight indoors
  lamp: { angle: 62, range: [50, 85], height: 24, fill: 0.2, soft: 1.1, rim: 1, tint: 0.6 },            // lamps indoors
  even: { angle: 52, range: [40, 70], height: 30, fill: 0.36, soft: 1.8, rim: 0.8, tint: 0.5, keep: 0.5, level: 1.05 }, // bright, evenly lit rooms
  lounge: { angle: 58, range: [46, 78], height: 26, fill: 0.3, soft: 1.7, rim: 1.1, tint: 0.6, keep: 0.45 },
  dim: { angle: 65, range: [45, 90], height: 18, fill: 0.17, soft: 1, rim: 1, tint: 0.7, keep: 0.25, level: 0.85, reach: 1.05 },
  stage: { angle: 45, range: [30, 70], height: 30, fill: 0.35, soft: 1.2, rim: 1.4, tint: 0.7, keep: 0.5 },
  car: { angle: 68, range: [55, 90], height: 14, fill: 0.26, soft: 1.5, rim: 0.8 },
  carNight: { angle: 65, range: [50, 90], height: 15, fill: 0.2, soft: 1.2, rim: 1, tint: 0.5, keep: 0.6, level: 0.75 },
  sun: { amount: 0.7, angle: 50, range: [35, 80], height: 30, fill: 0.4, soft: 1.2, rim: 0.6, keep: 1, tint: 0.4, sun: true },
  overcast: { angle: 45, range: [30, 70], height: 35, fill: 0.5, soft: 2, rim: 0.6, keep: 0.6, tint: 0.4 },
  dusk: { angle: 60, range: [40, 95], height: 15, fill: 0.3, soft: 1.3, rim: 1, tint: 0.6, keep: 0.5, level: 0.9 },
  night: { angle: 60, range: [40, 90], height: 28, fill: 0.18, soft: 1, rim: 1.2, tint: 0.65, keep: 0.4, level: 0.78, reach: 1.15 },
};

// Any accepted form as a plain object, or null when nothing was said.
export function normLight(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0 || d === 'off' || d === 'none') return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) && d > 0 ? { strength: d } : null;
  if (typeof d === 'string') return LIGHT_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = { ...d };
  const alias = (from, to, f = v => v) => { if (o[from] !== undefined) { if (o[to] === undefined) o[to] = f(o[from]); delete o[from]; } };
  if (isColor(o.key)) { o.colour ??= o.key; delete o.key; }
  if (isColor(o.rim)) { o.rimColour ??= o.rim; delete o.rim; }
  if (isColor(o.fill)) { o.fillColour ??= o.fill; delete o.fill; }
  alias('color', 'colour'); alias('c', 'colour'); alias('rimColor', 'rimColour'); alias('fillColor', 'fillColour');
  alias('key', 'strength'); alias('intensity', 'strength'); alias('gain', 'strength');
  alias('elevation', 'height'); alias('el', 'height'); alias('style', 'preset'); alias('look', 'preset');
  alias('who', 'subject'); alias('on', 'subject'); alias('pos', 'from'); alias('softness', 'soft');
  if (o.solo !== undefined) { o.others ??= o.solo ? 0 : LIGHT_BASE.others; delete o.solo; }
  if (o.ev !== undefined) { o.strength = (o.strength ?? 1) * 2 ** o.ev; delete o.ev; }
  if (o.shadow === true) o.shadow = 1; else if (o.shadow === false) o.shadow = 0;
  if (o.angle !== undefined) { if (o.angle < 0) { o.side ??= 'left'; o.angle = -o.angle; } o.range ??= [o.angle, o.angle]; }
  if (o.height !== undefined) o.heights = [o.height, o.height];
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) delete o.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * 0.6, o.wide];
  if (o.off) return { off: true };
  return o;
}

// Lays settings over one another, later ones winning.
export function mergeLight(base, ...layers) {
  const o = { ...base };
  for (const l of layers) {
    const n = normLight(l); if (!n) continue;
    if (n.off) { o.off = true; continue; }
    o.off = false;
    const p = n.preset && LIGHT_PRESETS[n.preset];
    if (p) { Object.assign(o, p); if (p.height !== undefined && !p.heights) o.heights = n.preset === 'fire' || n.preset === 'candle' || n.preset === 'moon' ? [p.height - 10, p.height + 12] : [p.height, p.height]; if (p.sun === undefined && n.preset !== 'auto' && n.preset !== 'natural') o.sun = false; }
    if (o.sun && ['angle', 'side', 'colour', 'from', 'height'].some(k => n[k] !== undefined)) o.sun = false;
    for (const k in n) if (n[k] !== undefined) o[k] = n[k];
  }
  return o;
}

// How much of the rig a framing gets. size: metres of frame height at the subject.
export const framing = (size, wide = LIGHT_BASE.wide) => 1 - smooth(wide[0], wide[1], size);

// Which side of the frame the key comes from: 1 right, -1 left.
// lean: -1..1, where the light of the place leans. turn: -1..1, where the face points across the frame. x: place in frame.
export function chooseSide(side, lean, turn, x = 0, was = 1) {
  if (side === 'right' || side === 'r') return 1;
  if (side === 'left' || side === 'l') return -1;
  if (typeof side === 'number' && side) return Math.sign(side);
  const short = Math.abs(turn) > 0.12 ? Math.sign(turn) : 0;
  if (side === 'short' && short) return short;   // the far cheek, the one turned from the lens
  if (side === 'broad' && short) return -short;
  const v = lean * TUNE.lightLean + clamp(turn, -1, 1) * TUNE.lightShort;
  if (Math.abs(v) > 0.12) return Math.sign(v);
  if (Math.abs(x) > 0.15) return -Math.sign(x);
  return was || 1;
}

// The key's angle off the lens axis. src: angle of the motivating source on that side, or null.
// turn: degrees the face is turned toward the key's side.
export function keyAngle(cfg, src, turn = 0) {
  let a = cfg.angle; const [lo, hi] = cfg.range || [a, a];
  if (hi <= lo) return a;
  if (src !== null && src !== undefined) a += (clamp(src, lo, hi) - a) * TUNE.lightMotivate;
  if (hi <= 110 && Math.abs(turn) < 130) {
    // keep the light on the face: never far behind where it points
    a = clamp(a + turn * 0.3, lo, hi);
    a = clamp(a, Math.max(Math.min(lo, 20), turn - 70), Math.max(lo, Math.min(hi, turn + 62)));
  }
  return a;
}
export function keyHeight(cfg, src) {
  const [lo, hi] = cfg.heights || [cfg.height, cfg.height];
  if (hi <= lo || src === null || src === undefined) return cfg.height;
  return cfg.height + (clamp(src, lo, hi) - cfg.height) * TUNE.lightMotivate;
}

// Share of the light already there to keep, and how much to add, so that the shadow side lands on `want`.
export function balanceFill(want, have, most = 1) {
  const keep = have > 1e-6 ? Math.min(most, want / have) : most;
  return { keep, add: Math.max(0, want - have * keep) };
}

// Hue of a colour at unit luminance, its spread limited.
export function hue(c, most = 1.2) {
  const l = lum(c); if (!(l > 1e-8)) return [1, 1, 1];
  const o = [c[0] / l, c[1] / l, c[2] / l], s = Math.max(...o) - Math.min(...o);
  return s > most ? o.map(v => 1 + ((v - 1) * most) / s) : o;
}
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function flicker(kind, t, seed = 0) {
  if (kind === 'fire' || kind === true) return 0.9 + 0.06 * Math.sin(t * 9.1 + seed) + 0.05 * Math.sin(t * 15.7 + seed * 2) + 0.05 * Math.sin(t * 3.3 + seed);
  if (kind === 'candle') return 0.95 + 0.035 * Math.sin(t * 7.3 + seed) + 0.025 * Math.sin(t * 12.1 + seed * 3);
  if (typeof kind === 'number') return 1 + (flicker('fire', t, seed) - 1) * kind;
  return 1;
}

// What the camera-side fill of an older scene (g.vars.key) asks of the rig.
export function fromLegacy(K) {
  if (!K || !(K.i > 0)) return null;
  const d = K.dist || 2, s = K.side ?? 0.9, u = K.up ?? 0.6;
  // irradiance it threw on the face, against the usual 0.2 at 2 m
  const e = (K.i * 6) / Math.pow(Math.hypot(d, s, u), 1.6), usual = 1.2 / Math.pow(Math.hypot(2, 0.9, 0.6), 1.6);
  return { strength: clamp(Math.pow(e / usual, 0.25), 0.85, 1.2), colour: K.c || null, side: K.side !== undefined && Math.abs(K.side - 0.8) > 1e-6 && Math.abs(K.side - 0.9) > 1e-6 ? -Math.sign(K.side) : 0 };
}
