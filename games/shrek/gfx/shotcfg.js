// Descriptions and choices for shot lighting. Pure, so it can be tested without a renderer. See README.md, "Shot light".
import { rgb, mag } from './look.js';

export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a, b, t) => a + (b - a) * t;
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);

// key, rim: 1 is normal for the mood. fill: light on the shadow side as a share of the key.
// angle: degrees off the line from subject to lens. wide: frame height in head sizes over which the rig fades out.
export const SHOT_BASE = {
  strength: 1, ev: 0, key: 1, fill: .2, rim: 1,
  angle: 58, elevation: 28, range: [42, 80],
  rimAngle: 128, rimElevation: 28, rimSide: -1,
  soft: 1, shadow: 1, specular: .8, reach: 1,
  keep: .3, motivate: .65, tint: .8, follow: .5,
  second: .9, play: 0, wide: [9, 16], flicker: undefined,
};

export const SHOT_PRESETS = {
  auto: {},
  side: { angle: 85, range: [75, 100], elevation: 22, fill: .16 },
  back: { angle: 112, range: [102, 125], elevation: 26, key: 1.6, fill: .14, rim: .8 },
  three: { angle: 48, range: [40, 60], elevation: 32 },
  front: { angle: 20, range: [10, 32], elevation: 24, fill: .28, key: .9 },
  top: { angle: 55, range: [30, 110], elevation: 66, fill: .14, soft: .9 },
  under: { angle: 50, range: [30, 75], elevation: -24, fill: .12, reach: .8 },
  soft: { angle: 55, range: [40, 75], fill: .32, soft: 2, keep: .45, rim: .7 },
  hard: { soft: .35, fill: .1, keep: .15, specular: 1 },
  silhouette: { angle: 140, range: [130, 160], elevation: 20, key: 2, fill: .02, keep: .05, rim: 2.4, rimSide: 1 },
  natural: { strength: .6, key: .85, fill: .3, keep: .6, rim: .6, soft: 1.6, follow: .8 },
  candle: { angle: 62, range: [45, 85], elevation: -6, fill: .1, keep: .15, color: '#ffb468', flicker: 1, reach: .7 },
  off: { off: true },
};

// Families of moods. `level` is the radiance a white surface returns under a key of 1, after exposure.
// `expect` is the light usually measured at a subject in that mood; without it the sun and sky say.
const DAY = { level: .66, fill: .25, angle: 60, elevation: 30, range: [50, 80], soft: 1.3, keep: .35, rim: .7, follow: .5, tint: .7 };
const LOW = { ...DAY, level: .68, fill: .24, angle: 64, elevation: 20, range: [48, 92], rim: 1.2, soft: 1.1, tint: .6 };
const WOOD = { ...DAY, level: .66, fill: .26, follow: .45 };
const NIGHT = { level: .25, expect: .3, fill: .16, angle: 64, elevation: 22, range: [50, 85], rim: 1.2, keep: .25, fire: 1, follow: .4, wide: [12, 22] };
const ROOM = { level: .37, expect: .5, fill: .16, angle: 62, elevation: 26, range: [48, 82], rim: 1, keep: .25, follow: .4 };

export const SHOT_MOODS = {
  neutral: { ...DAY, strength: .8 },
  storybook: { ...ROOM, level: .5 },
  swamp_day: { ...WOOD },
  swamp_dusk: { ...LOW, level: .58 },
  swamp_night: { ...NIGHT, level: .23 },
  swamp_party: { ...NIGHT, level: .3, fill: .22, fire: 1.5 },
  hearth: { ...ROOM, level: .36, elevation: 16, fire: 1 },
  forest_day: { ...WOOD },
  forest_gold: { ...LOW, level: .7 },
  forest_night: { ...NIGHT, level: .22 },
  meadow_day: { ...DAY },
  sunrise: { ...LOW },
  golden: { ...LOW },
  sunset: { ...LOW, level: .6, fill: .22, tint: .6, warm: '#ffd8a8', warmK: .5 },
  moonlit: { ...NIGHT, level: .23 },
  overcast: { ...DAY, level: .62, fill: .36, soft: 2.2, keep: .5, rim: .5 },
  duloc_day: { ...DAY, level: .72, fill: .3 },
  duloc_dusk: { ...LOW, level: .62 },
  dungeon: { ...ROOM, level: .36, elevation: 30, fill: .15, angle: 64 },
  bedchamber: { ...ROOM, level: .36, elevation: 16, fire: 1 },
  cathedral: { ...ROOM, level: .55, expect: .9, elevation: 34, fill: .2, window: 1 },
  cathedral_dusk: { ...ROOM, level: .44, fill: .18, window: 1, warm: '#ffc890', warmK: .6 },
  volcano: { ...DAY, level: .42, fill: .26, soft: 1.6 },
  lava: { ...ROOM, expect: undefined, level: .3, fill: .2, soft: 1.4, glow: .5, tint: .6 },
  keep_dark: { ...ROOM, level: .33, elevation: 34, glow: .25, tint: .55, window: 1 },
  tower_room: { ...ROOM, level: .42, expect: 1, window: 2, fill: .2, tint: .6, warm: '#ffe4cc', warmK: .4 },
  lair: { ...ROOM, level: .36, elevation: 28, tint: .6, fill: .2, warm: '#ffd8c0', warmK: .6, always: 1 },
  windmill_night: { ...ROOM, level: .32, expect: .3, fill: .16, window: .6, fire: 1.2, warm: '#ffd8a0', warmK: .5 },
  sky_flight: { ...DAY, fill: .32 },
  magic: { ...ROOM, level: .6, strength: .5, keep: .7, fill: .3 },
};

// `look.shotLight` of the set kit was written for a stand-in point light: { level, color, rimColor, rim, play, flicker, reach }.
export function fromStandIn(d) {
  if (!isObj(d)) return d;
  const { level = 1.6, color, reach, rim, ...o } = d;
  o.key = (o.key ?? 1) * 1.15 * clamp((level / 1.6) ** .7, .6, 1.6);
  o.follow ??= .25;
  if (color !== undefined) { o.warm = color; o.warmK = .6; o.always = 1; }
  if (rim !== undefined) o.rim = rim;
  o.wide ??= [14, 24];
  return o;
}

// Any accepted form as a plain object, or null when nothing was said.
export function normShot(d) {
  if (d === undefined || d === null) return null;
  if (d === false || d === 0) return { off: true };
  if (d === true) return {};
  if (typeof d === 'number') return Number.isFinite(d) ? { strength: clamp(d) } : null;
  if (typeof d === 'string') return SHOT_PRESETS[d] ? { preset: d } : null;
  if (!isObj(d)) return null;
  const o = { ...d };
  if (o.preset !== undefined && !SHOT_PRESETS[o.preset]) delete o.preset;
  for (const [k, c] of [['key', 'color'], ['fill', 'fillColor'], ['rim', 'rimColor']]) if (typeof o[k] === 'string' || Array.isArray(o[k])) { o[c] ??= o[k]; delete o[k]; }
  if (typeof o.angle === 'number' && o.range === undefined) o.range = [o.angle, o.angle];
  if (typeof o.elevation === 'number') o.fixedElevation = true;
  if (typeof o.keep === 'number') o.fixedKeep = true;
  if (o.wide === true) o.wide = [1e3, 2e3]; else if (o.wide === false) o.wide = SHOT_BASE.wide; else if (typeof o.wide === 'number') o.wide = [o.wide * .6, o.wide];
  if (o.shadow === true) o.shadow = 1; else if (o.shadow === false) o.shadow = 0;
  if (o.flicker === true) o.flicker = 1; else if (o.flicker === false) o.flicker = 0;
  for (const k of ['strength', 'ev', 'key', 'fill', 'rim', 'angle', 'elevation', 'soft', 'keep', 'motivate', 'tint', 'follow', 'second', 'play', 'reach', 'specular']) if (o[k] !== undefined && !Number.isFinite(o[k])) delete o[k];
  return o;
}

const ASIDE = ['grade', 'fade', 'hold', 'zones'];
export const saysLight = d => { const n = normShot(d); if (!n) return false; const k = Object.keys(n); return !k.length || k.some(x => !ASIDE.includes(x)); };

export const shotBase = id => ({ ...SHOT_BASE, ...(SHOT_MOODS[id] || DAY), preset: 'auto', off: false });

// Later layers win for the fields they name.
export function mergeShot(base, ...layers) {
  let o = { ...base };
  for (const l of layers) {
    const n = normShot(l); if (!n) continue;
    if (n.off) { o.off = true; if (n.grade !== undefined) o.grade = n.grade; continue; }
    if (saysLight(l)) o.off = false;
    const p = n.preset && SHOT_PRESETS[n.preset];
    if (p) {
      if (n.preset === 'auto') o = { ...base, off: false, grade: o.grade };
      else {
        // a preset's levels scale what the mood already settled
        const q = { ...p };
        if (q.fill !== undefined) q.fill = base.fill * q.fill / SHOT_BASE.fill;
        if (q.rim !== undefined) q.rim = base.rim * q.rim;
        if (q.soft !== undefined) q.soft = base.soft * q.soft;
        if (q.key !== undefined) q.key = base.key * q.key;
        if (q.strength !== undefined) q.strength = base.strength * q.strength;
        if (q.elevation !== undefined) delete o.fixedElevation;
        if (q.keep !== undefined) delete o.fixedKeep;
        if (q.color === undefined && o.preset === 'candle') { delete o.color; o.flicker = base.flicker; }
        Object.assign(o, q);
      }
    }
    for (const k in n) {
      if (n[k] === undefined) continue;
      o[k] = k === 'grade' && isObj(n[k]) && isObj(o[k]) ? { ...o[k], ...n[k] } : n[k];
    }
  }
  return o;
}

export const framing = (heads, wide = SHOT_BASE.wide) => 1 - smooth(wide[0], wide[1], heads);

// Share of the rig a kind of camera gets.
export function modeShare(cfg, shot, asked) {
  const m = shot?.mode || 'lens';
  if (m === 'follow') return cfg.play > 0 ? cfg.play : 0;
  if (asked || shot?.cine) return 1;
  if (m === 'stroll') return cfg.play > 0 ? cfg.play : .7;
  if (m === 'drive') return cfg.play > 0 ? cfg.play : 0;
  return 1;
}

// Lower is better. c: { x, y, depth, focus, facing, rank, speaking, hero, was }
export function subjectScore(c) {
  const f = Math.max(.3, c.focus || c.depth);
  let s = Math.hypot(c.x, c.y * .8) + 1.2 * Math.abs(Math.log(c.depth / f));
  if (c.facing < -.2) s += .8;
  if (c.depth < f * .55) s += .8;
  if (c.rank >= 0) s -= 1.2 - Math.min(c.rank, 3) * .25;
  if (c.speaking) s -= .6;
  if (c.hero) s -= .2;
  if (c.was) s -= .3;
  return s;
}

// lean: -1..1 where the set's light comes from across the frame. turn: where the face points across it.
export function chooseSide(side, lean, turn, x = 0, was = 1) {
  if (side === 'right' || side === 1) return 1;
  if (side === 'left' || side === -1) return -1;
  if (typeof side === 'number' && side) return Math.sign(side);
  const short = Math.abs(turn) > .12 ? Math.sign(turn) : 0;
  if (side === 'short' && short) return short;
  if (side === 'broad' && short) return -short;
  const v = lean * 1.5 + clamp(turn, -1, 1) * .9;
  if (Math.abs(v) > .12) return Math.sign(v);
  if (Math.abs(x) > .15) return -Math.sign(x);
  return was || 1;
}

// src: angle of the motivating light or null. turn: degrees the face turns toward the key's side.
export function keyAngle(cfg, src, turn = 0) {
  let a = cfg.angle; const [lo, hi] = cfg.range || [a, a];
  if (hi <= lo) return a;
  if (src !== null && src !== undefined) a += (clamp(src, lo, hi) - a) * clamp(cfg.motivate);
  if (cfg.track !== false && Math.abs(turn) < 130 && hi <= 110) {
    // follow the face part of the way, so a profile keeps light on it and a face turned away is not lost
    a = clamp(a + turn * (turn < 0 ? .15 : .25), Math.min(lo, 48), Math.max(hi, Math.min(turn, 85)));
    a = Math.min(a, Math.max(Math.min(lo, 40), turn + 80));
  }
  return a;
}

export function keyElevation(cfg, src, pitch = 0) {
  let e = cfg.elevation;
  if (cfg.fixedElevation) return e;
  if (src !== null && src !== undefined) e += clamp(src - e, -14, 12) * .55 * clamp(cfg.motivate);
  if (cfg.track !== false) e = clamp(e + clamp(pitch, -40, 30) * .5, Math.min(e, -28), Math.max(e, 70));
  return e;
}

// The key's level: the mood's reference, moved part of the way by how the light at the subject compares with what is usual there.
export function keyLevel(ref, measured, follow = .5, lo = .55, hi = 1.6, expect = ref) {
  return ref * clamp((Math.max(measured, expect * .05) / expect) ** clamp(follow), lo, hi);
}

// Hue at unit magnitude with its spread limited.
export function hue(c, most = 1.3) {
  const m = mag(c); if (!(m > 1e-8)) return [1, 1, 1];
  let h = c.map(v => v / m); const s = Math.max(...h) - Math.min(...h);
  if (s > most) { h = h.map(v => 1 + (v - 1) * most / s); const k = mag(h) || 1; h = h.map(v => v / k); }
  return h;
}
// How much more or less key a face needs for its own skin, given the key's hue.
// Skin that returns little of this light (green under firelight) is given some of it back.
export function skinGain(skin, kc, k = .5) {
  if (!skin) return 1;
  const l = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;
  const got = (l(skin.map((v, i) => v * kc[i])) + mag(skin.map((v, i) => v * kc[i]))) / 2;
  return clamp((.3 / Math.max(got, .03)) ** k, .75, 1.7);
}
export const hueOf = c => hue(rgb(c), 9);
export const mixHue = (a, b, t) => hue(a.map((v, i) => v + (b[i] - v) * t), 9);

// What stays of the scene's ambient and what fill to add so the shadow side lands on `want`.
export function balanceFill(want, amb, keep, fixed) {
  let k = keep;
  if (!fixed && amb * k > want * .8) k = want * .8 / Math.max(amb, 1e-6);
  return { keep: k, add: Math.max(0, want - amb * k) };
}
