// Exposure and grade fitted to measured frames of the film. Pure, so it can be tested and fitted offline.
// Each frame is metered and moved part of the way toward what the film shows in that mood, so a set
// that is already lit that way is left nearly alone. The GLSL in post.js mirrors `solve` and `shape`.

// Measured over the film seconds of the scenes that use each mood (tests/shrek/gfx/fit.py).
// q: luma at the 10th, 50th and 90th percentile, 0..255. lo, hi: red/green and blue/green of the darker and brighter parts.
export const FILM = {
  bedchamber: { q: [4, 9, 66], lo: [.93, 1.80], hi: [.92, .88], sat: .64 },
  cathedral: { q: [18, 46, 118], lo: [1.11, .86], hi: [1.13, .86], sat: .32 },
  cathedral_dusk: { q: [20, 41, 115], lo: [1.16, .78], hi: [1.20, .77], sat: .40 },
  duloc_day: { q: [29, 65, 142], lo: [1.08, .98], hi: [1.06, .92], sat: .27 },
  duloc_dusk: { q: [24, 43, 110], lo: [1.02, 1.04], hi: [1.03, .95], sat: .17 },
  dungeon: { q: [6, 18, 72], lo: [1.16, 1.01], hi: [1.25, .85], sat: .38 },
  forest_day: { q: [20, 47, 108], lo: [1.07, .79], hi: [1.09, .73], sat: .35 },
  golden: { q: [21, 49, 109], lo: [1.20, .61], hi: [1.28, .65], sat: .53 },
  hearth: { q: [6, 18, 47], lo: [1.33, .57], hi: [1.46, .48], sat: .68 },
  keep_dark: { q: [7, 18, 46], lo: [.96, 1.26], hi: [1.04, 1.31], sat: .55 },
  lair: { q: [5, 20, 55], lo: [1.52, .89], hi: [1.65, .74], sat: .56 },
  lava: { q: [19, 43, 72], lo: [1.38, 1.09], hi: [1.24, 1.18], sat: .42 },
  magic: { q: [23, 56, 120], lo: [1.20, .68], hi: [1.24, .71], sat: .49 },
  meadow_day: { q: [30, 76, 148], lo: [1.06, .91], hi: [1.05, .91], sat: .37 },
  moonlit: { q: [5, 21, 61], lo: [.88, 1.02], hi: [1.12, .79], sat: .64 },
  overcast: { q: [18, 37, 75], lo: [1.02, .63], hi: [1.02, .60], sat: .46 },
  sky_flight: { q: [69, 134, 187], lo: [.88, 1.09], hi: [.99, .97], sat: .23 },
  sunrise: { q: [20, 47, 107], lo: [.93, .69], hi: [.97, .82], sat: .39 },
  sunset: { q: [19, 39, 99], lo: [1.18, .50], hi: [1.29, .61], sat: .60 },
  swamp_day: { q: [17, 44, 123], lo: [1.06, .66], hi: [1.12, .69], sat: .43 },
  swamp_dusk: { q: [3, 12, 59], lo: [1.49, .70], hi: [1.65, .65], sat: .67 },
  swamp_night: { q: [3, 13, 48], lo: [1.05, .83], hi: [1.33, .56], sat: .53 },
  tower_room: { q: [9, 28, 89], lo: [.80, 1.11], hi: [.86, 1.12], sat: .45 },
  volcano: { q: [16, 38, 82], lo: [.96, 1.12], hi: [1.01, 1.10], sat: .23 },
  windmill_night: { q: [4, 11, 48], lo: [.79, .95], hi: [1.27, .71], sat: .55 },
};
FILM.forest_gold = FILM.golden;
FILM.forest_night = { q: [4, 14, 45], lo: [.85, 1.05], hi: [1, .9], sat: .5 };
FILM.swamp_party = { q: [5, 20, 70], lo: [1.2, .7], hi: [1.45, .5], sat: .6 };

// How each mood answers. pull: share of the way exposure moves toward the film. ev: limits in stops.
// tone: share of the way contrast moves. tint, vib: the same for colour and saturation. lift: stops added to the film's median.
// floor: lowest median aimed for in play. trim: the correction usually found for the mood, in stops.
// keep: share of the correction that the people in frame are spared. hold: how far passing effects steady the reading.
// amb, sun, lamps, reach, fire, fog, vol, ao, emit scale the light of the set; sky scales the brightness of sky and haze.
const DAY = { keep: .35, pull: .8, ev: [-1.3, .7], tone: .65, tint: .45, vib: .6, lift: .1, floor: 44, amb: .8, sun: 1.1, fog: .8, vol: .75, ao: 1.1, black: .3 };
// Under a low sun the sky outshines the land, so sky and haze come down before exposure does.
const LOW = { ...DAY, pull: .75, ev: [-1.4, .6], tone: .6, floor: 38, amb: .9, sun: 1.15, sky: .65, fog: .45, vol: .4 };
const NIGHT = { keep: .5, pull: .85, ev: [-1.6, .5], tone: .7, tint: .45, vib: .6, lift: .3, floor: 20, amb: .7, sun: .8, lamps: 1.5, reach: 1.15, fire: 1.5, charFire: 1, fog: .8, vol: .7, ao: 1.1, black: .25 };
const ROOM = { keep: .5, pull: .85, ev: [-1.6, .5], tone: .8, tint: .45, vib: .7, lift: .25, floor: 22, amb: .7, sun: 1, lamps: 1.15, reach: 1, fog: .7, vol: .8, ao: 1.15, black: .3 };
export const FIT = {
  swamp_day: { ...DAY, tint: .5, vib: .8 }, swamp_dusk: { ...LOW, lift: .9, floor: 28, tone: 1, fog: .45, vol: .45, amb: .6, sky: .6 }, swamp_night: { ...NIGHT, lo: [.95, .95], ev: [-1.6, .3], vib: .8 }, swamp_party: { ...NIGHT, sun: 1 },
  hearth: { ...ROOM, tint: .6 },
  forest_day: { ...DAY, amb: .95, vib: .55 }, forest_gold: { ...LOW }, forest_night: { ...NIGHT },
  meadow_day: { ...DAY, vib: .5, tint: .4 }, sunrise: { ...LOW }, golden: { ...LOW, lift: .4, pull: .7, amb: 1, sun: 1.2, sky: .6, fog: .35, vol: .3, tint: .4 }, sunset: { ...LOW, sky: .7, tint: .55, amb: .8 }, moonlit: { ...NIGHT, lamps: 1.1, reach: 1, fire: 1.2, tint: .3 },
  overcast: { ...DAY, floor: 40, lift: .3, amb: .9, sun: 1.2, sky: .8, fog: .7, vib: .7 },
  duloc_day: { ...DAY, lift: .25, floor: 72, sky: .9 }, duloc_dusk: { ...LOW, sky: .85, fog: .8, tint: .3, vib: .4 },
  dungeon: { ...ROOM }, bedchamber: { ...ROOM, lift: .8 },
  cathedral: { ...ROOM, lift: .2, floor: 46, keep: .5, amb: .8, lamps: 1 }, cathedral_dusk: { ...ROOM, lift: .05, floor: 38, amb: .75, lamps: 1, emit: .8 },
  volcano: { ...DAY, floor: 36, tone: .5 }, lava: { ...DAY, floor: 38, tone: .5, tint: .35, amb: .9, sun: 1 },
  keep_dark: { ...ROOM, tint: .35, amb: .8, lamps: 1 }, tower_room: { ...ROOM, amb: .85 }, lair: { ...ROOM, tint: .35, amb: .85, lamps: 1 },
  windmill_night: { ...ROOM, lift: .4, ev: [-1.6, .3] },
  sky_flight: { ...DAY, pull: .5, tone: .4, tint: .4, amb: 1, sun: 1, sky: .85 },
  magic: { ...ROOM, keep: .3, ev: [-1.2, .3], lift: .5, floor: 64, tone: .5, amb: .55, lamps: .8, fog: .4, vol: .5, emit: .7, bloom: 1.2, hold: 0 },
};
// Usual correction per mood in stops, from `fit.py fit`.
export const TRIM = {
  bedchamber: -.54, cathedral: .07, cathedral_dusk: -.25, duloc_day: -.64, duloc_dusk: .23, dungeon: -.43, forest_day: .4, golden: .09,
  hearth: -.89, lava: .17, magic: -.44, meadow_day: -.07, moonlit: -.16, overcast: -.36, sunrise: -.19, sunset: -.54,
  swamp_day: .28, swamp_dusk: -.48, swamp_night: .18, tower_room: -.81, volcano: .1, windmill_night: -.23,
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;

// Grey through the ACES fit of post.js, to display 0..1.
export function display(x) {
  const v = x / .6, y = clamp((v * (v + .0245786) - .000090537) / (v * (.983729 * v + .432951) + .238081), 0, 1);
  return y ** (1 / 2.2);
}
// Scene grey that lands on display level d (0..1) under the given contrast.
export function sceneOf(d, contrast = 1) {
  const y = clamp(d, .004, .97) ** 2.2, A = 1 - .983729 * y, B = .0245786 - .432951 * y, C = -(.000090537 + .238081 * y);
  const x = (-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A) * .6;
  return .18 * (x / .18) ** (1 / contrast);
}

// Limits shared with post.js: slopes below and above the pivot, saturation scale, how far the bright end may move the reading.
export const LIMITS = { lo: [.85, 1.5], hi: [.78, 1.2], sat: [.85, 1.3], reach: 1.2 };

// Flat fields for a resolved look. `k` scales the whole fit (0 off).
export function fitLook(L, id, k = 1, over = {}) {
  const F = FILM[id] || (over.q ? { q: over.q, lo: [1, 1], hi: [1, 1], sat: .4 } : null);
  const P = (FIT[id] || over.q) && { ...DAY, trim: TRIM[id] || 0, ...FIT[id], ...over };
  const on = !!(F && P) && k > 0;
  const q = over.q || F?.q || [20, 50, 120], c = L.contrast || 1;
  const mid = Math.log2(sceneOf(q[1] / 255, c)), lo = Math.log2(sceneOf(q[0] / 255, c)), hi = Math.log2(sceneOf(q[2] / 255, c));
  const g = on ? P : {};
  const s = n => mix(1, g[n] ?? 1, k);
  if (on) {
    L.ambI *= s('amb'); L.sunI *= s('sun'); L.lampK *= s('lamps'); L.lampReach *= s('reach'); L.fogD *= s('fog'); L.mistD *= s('fog'); L.vol *= s('vol'); L.ao *= s('ao');
    L.bloom *= s('bloom'); L.emit *= s('emit'); L.shaftK *= s('shafts'); L.beam *= s('beam');
    L.sat *= s('sat'); L.lift = L.lift.map(v => v * s('black'));
    const sky = s('sky');
    if (sky !== 1) { L.skyI *= sky; L.fogSun *= sky; L.fogC = L.fogC.map(v => v * sky); L.mistC = L.mistC.map(v => v * sky); }
  }
  const w = Math.min(1, k);
  L.fitK = on ? k : 0; L.fireK = on ? s('fire') : 1; L.charFire = on ? (g.charFire || 0) * w : 0;
  L.fitMid = mid + (g.lift || 0); L.fitLo = mid - lo; L.fitHi = hi - mid;
  L.fitFloor = Math.max(L.fitMid, Math.log2(sceneOf((g.floor || 0) / 255, c)));
  L.fitPull = (g.pull || 0) * w; L.fitDown = (g.ev?.[0] || 0) * k; L.fitUp = (g.ev?.[1] || 0) * k;
  L.fitTone = (g.tone || 0) * w; L.fitTint = (g.tint || 0) * w;
  L.fitTrim = (g.trim || 0) * k; L.fitHold = g.hold ?? 1;
  // share of the correction that the people in frame are spared
  L.fitKeep = g.keep ?? .4;
  L.fitSat = over.vivid ?? F?.sat ?? .4; L.fitVib = on ? (g.vib ?? .8) * w : 0;
  // colour wanted in scene-linear log ratios
  const ratio = r => [Math.log2(r[0]) * 2.2, Math.log2(r[1]) * 2.2];
  L.fitC0 = ratio(g.lo || F?.lo || [1, 1]); L.fitC1 = ratio(g.hi || F?.hi || [1, 1]);
  return L;
}

// How far one frame's own reading counts against what is usual for the mood.
// heads: frame height in head sizes of the subject, or 0. burst: 0..1 while a passing effect lights the frame.
export function trustIn(heads = 0, burst = 0, T = { fitTrust: .8, fitTrustClose: .7, fitTrustBurst: .25 }) {
  let t = T.fitTrust;
  if (heads > 0) t *= mix(T.fitTrustClose, 1, clamp((heads - 2.5) / 4, 0, 1));
  return t * mix(1, T.fitTrustBurst, clamp(burst, 0, 1));
}

// Stops given back on the people in frame, so that faces hold steadier than the set around them.
export const spared = (ev, keep) => -ev * keep * (ev < 0 ? 1 : .6);

// What one frame gets. m: { lo, mid, hi } log2 scene luma after the base exposure. cine 0 in play, 1 in cutscenes.
export function solve(L, m, cine = 1, play = .85, spread = 1, trust = 1) {
  const k = mix(play, 1, cine), want = mix(L.fitFloor, L.fitMid, cine), lo = L.fitLo * spread, hi = L.fitHi * spread;
  // the bright end counts too, so a wide sky holds exposure down
  const have = m.mid + clamp(m.hi - hi - m.mid, -LIMITS.reach, LIMITS.reach) * .35;
  const ev = mix(L.fitTrim * k, clamp((want - have) * L.fitPull * k, L.fitDown, L.fitUp), trust);
  const t = L.fitTone * k * mix(.3, 1, trust);
  const sLo = clamp(mix(1, lo / Math.max(m.mid - m.lo, .3), t), ...LIMITS.lo);
  const sHi = clamp(mix(1, hi / Math.max(m.hi - m.mid, .3), t), ...LIMITS.hi);
  return { ev, pivot: m.mid + ev, sLo, sHi };
}

// Bends stops around the pivot, easing off far from it.
export function shape(e, sLo, sHi) {
  const s = e < 0 ? sLo : sHi, a = Math.abs(e), r = 3;
  const d = (s - 1) * (a < r ? a : r + (a - r) / (1 + (a - r) * .5));
  return e + Math.sign(e) * d;
}

// Per-shot grade from a light description: { ev, contrast, sat, tint, vignette, fit }.
export function shotGrade(g, rgb) {
  if (!g || typeof g !== 'object') return null;
  const n = (v, d) => (Number.isFinite(v) ? v : d);
  let tint = [1, 1, 1];
  if (g.tint !== undefined || g.gain !== undefined) { const c = rgb(g.tint ?? g.gain), l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722 || 1; tint = c.map(v => v / l); }
  return { ev: clamp(n(g.ev, 0), -4, 4), fit: clamp(n(g.fit === false ? 0 : g.fit, 1), 0, 1), contrast: clamp(n(g.contrast, 1), .5, 2), sat: clamp(n(g.sat ?? g.saturation, 1), 0, 2.5), tint, vignette: clamp(n(g.vignette, 0), -.5, 1) };
}
