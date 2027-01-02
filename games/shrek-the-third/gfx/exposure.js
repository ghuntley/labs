// Metered exposure, the fitted grade of each look, and the fitting of fog and haze.
// Pure logic; meter.js and post.js run the same sums on the GPU.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export const EXPOSE = {
  adapt: 0.65,           // share of the gap between the metered level and the look's target that is closed
  upSec: 1.6,            // time to open up in the dark
  downSec: 0.7,          // time to stop down in bright light
  cutShare: 0.6,         // share of the way jumped at a cut within one set
  deadEv: 0.12,          // gaps smaller than this are left alone
  trimLo: 0.35, trimHi: 0.92, // the darkest and brightest parts of the frame are ignored
  centre: 0.6,           // extra weight of the middle of the frame
  subject: 0.35,         // weight of the subject of a staged shot
  highlight: 1.0,        // exposed level the bright end of the frame is kept under when opening up
  highlightK: 5,         // and at most this many times the look's target
  highlightMin: 0.45,    // though dark looks may always reach this
  cineDown: 0.3,         // extra stops a cutscene may stop down
  cineUp: 0.75,          // share of the opening-up allowed in a cutscene, so it may stay moodier
  playUp: 0.3,           // extra stops play may open up in dark looks
  darkBelow: 0.11,       // targets under this count as dark looks
  settleSec: 0.5,        // how long a capture keeps snapping after a cut or seek
  cineSec: 1.5,          // time to move between the limits of play and of cutscenes
};

// ---------------------------------------------------------------- fitted looks
// Fitted against measured film frames: how bright each kind of scene sits relative to daylight, how open its
// shadows are, and its balance of colour. These apply on top of whatever a set authors in env.
//   target  metered level after exposure        down, up  limits of the meter in stops
//   ev      fixed correction in stops           toe       how far deep shadows are opened, 0..1
//   calm    easing of strongly saturated colour sat       scale on saturation
//   bal     white balance [r, g, b], kept neutral in brightness
const F = (target, down, up, o = {}) => ({ target, down, up, ev: 0, toe: 0, calm: 0, sat: 1, bal: [1, 1, 1], ...o });
export const FIT = {
  neutral: F(0.2, 0, 0),

  day: F(0.23, 0.6, 0.5, { sat: 1.12, bal: [1.07, 1, 0.96] }),
  sea: F(0.22, 0.6, 0.5, { sat: 1.05, bal: [1.03, 1, 0.98] }),
  morning: F(0.125, 0.6, 0.6, { ev: 0.05, sat: 1.06, bal: [1.08, 1, 0.88] }),
  golden: F(0.145, 0.6, 0.8, { ev: 0.3, toe: 0.2, sat: 1.04, bal: [1.04, 1, 0.84] }),
  forest: F(0.14, 0.6, 0.7, { ev: 0.15, toe: 0.15, sat: 1.04, bal: [1.04, 1, 0.92] }),
  swamp: F(0.12, 0.7, 0.5, { ev: -0.1, toe: 0.1, bal: [1.06, 1, 0.96] }),
  occupied: F(0.16, 0.6, 0.7, { ev: 0.35, toe: 0.3, calm: 0.05, bal: [0.93, 1, 1] }),
  'sea-dawn': F(0.16, 0.6, 0.8, { ev: 0.2, toe: 0.15, bal: [0.95, 1, 0.97] }),
  'sea-dusk': F(0.2, 0.6, 1, { ev: 0.4, toe: 0.2, sat: 1.06, bal: [0.9, 1, 0.98] }),
  dusk: F(0.145, 0.6, 0.9, { ev: 0.35, toe: 0.05, calm: 0.05, sat: 1.04, bal: [0.92, 1, 0.97] }),
  overcast: F(0.17, 0.6, 0.6, { ev: 0.25, sat: 1.15, bal: [0.99, 1, 1.04] }),
  storm: F(0.1, 0.6, 0.8, { ev: 0.1, toe: 0.3 }),

  night: F(0.073, 0.5, 1, { ev: 0.3, toe: 0.55, calm: 0.15, bal: [1, 1, 0.94] }),
  'forest-night': F(0.1, 0.5, 1, { ev: 0.3, toe: 0.15, calm: 0.15, sat: 0.92 }),
  'swamp-night': F(0.073, 0.5, 1, { ev: 0.3, toe: 0.55, calm: 0.15, bal: [1, 1, 0.94] }),
  campfire: F(0.068, 0.6, 0.9, { ev: 0.05, toe: 0.4, calm: 0.1, bal: [0.93, 1, 0.97] }),
  'stage-night': F(0.1, 0.6, 0.9, { ev: 0.05, toe: 0.45, calm: 0.1, bal: [0.9, 1, 1.06] }),
  nightmare: F(0.08, 0.6, 0.8, { toe: 0.35, calm: 0.1 }),

  palace: F(0.2, 0.9, 0.6, { ev: -0.4, bal: [1.02, 1, 0.96] }),
  school: F(0.155, 0.6, 0.8, { ev: 0.35, toe: 0.2, calm: 0.2, sat: 0.95, bal: [0.92, 1, 1.1] }),
  cottage: F(0.15, 0.8, 0.6, { ev: -0.45, calm: 0.15, sat: 0.96, bal: [1.02, 1, 0.92] }),
  theatre: F(0.073, 0.6, 0.9, { ev: 0.1, toe: 0.5, calm: 0.1, sat: 1.03, bal: [0.9, 1, 0.88] }),
  'palace-night': F(0.13, 0.5, 0.9, { ev: 0.1, toe: 0.7, sat: 1.06, bal: [1.06, 1, 0.86] }),
  candlelit: F(0.09, 0.6, 0.9, { ev: 0.25, toe: 0.25, sat: 1.06, bal: [1.04, 1, 0.85] }),
  tavern: F(0.058, 0.5, 1, { ev: 0.3, toe: 0.6, calm: 0.15, bal: [0.88, 1, 0.8] }),
  dungeon: F(0.068, 0.6, 0.9, { ev: -0.2, toe: 0.1, calm: 0.2, sat: 0.97, bal: [0.92, 1, 0.97] }),
  catacomb: F(0.083, 0.6, 1, { ev: 0.1, toe: 0.4, calm: 0.2, sat: 0.95, bal: [0.9, 1, 0.92] }),

  dream: F(0.25, 0.4, 0.4),
  memory: F(0.32, 0.6, 0.4, { ev: -0.15, sat: 1.1 }),
  magic: F(0.14, 0.5, 0.6, { toe: 0.15 }),
};

const even = c => { const l = Math.max(1e-4, lum(c)); return c.map(v => v / l); };

// The fitted part of a look as flat, blendable fields.
export function fitFor(id) {
  const f = FIT[id] || FIT.neutral;
  return { fitEv: f.ev, fitSat: f.sat, fitBal: even(f.bal), toe: f.toe, calm: f.calm, meterLog: Math.log2(f.target), meterDown: f.down, meterUp: f.up, meterAdapt: EXPOSE.adapt, meterEv: 0 };
}

// env.autoExposure: false, a strength 0..1, or { strength, target, down, up, ev }. env.toe and env.calm override the grade.
export function applyFit(o, e) {
  for (const src of [e, e.grade && typeof e.grade === 'object' ? e.grade : {}]) {
    if (typeof src.toe === 'number') o.toe = clamp(num(src.toe, o.toe), 0, 1);
    if (typeof src.calm === 'number') o.calm = clamp(num(src.calm, o.calm), 0, 1);
    const over = src.autoExposure;
    if (over === false || over === 0) o.meterAdapt = 0;
    else if (over === true) o.meterAdapt = EXPOSE.adapt;
    else if (typeof over === 'number') o.meterAdapt = clamp(num(over, o.meterAdapt), 0, 1);
    else if (over && typeof over === 'object') {
      o.meterAdapt = clamp(num(over.strength, o.meterAdapt), 0, 1);
      o.meterLog = Math.log2(Math.max(1e-3, num(over.target, 2 ** o.meterLog)));
      o.meterDown = Math.max(0, num(over.down, o.meterDown)); o.meterUp = Math.max(0, num(over.up, o.meterUp));
      o.meterEv = clamp(num(over.ev, o.meterEv), -4, 4);
    }
  }
  return o;
}

// Meter settings of a look id or a resolved look.
export function meterFor(L, over, out = {}) {
  if (typeof L === 'string' || over !== undefined) L = applyFit(typeof L === 'string' ? fitFor(L) : { ...L }, { autoExposure: over });
  out.target = 2 ** L.meterLog; out.down = L.meterDown; out.up = L.meterUp; out.adapt = L.meterAdapt; out.ev = L.meterEv;
  return out;
}

// Limits in stops. cine runs from 0 (play) to 1 (cutscene).
export function limitsFor(m, cine = 0, out = [0, 0]) {
  if (!(m.down > 0 || m.up > 0)) { out[0] = out[1] = 0; return out; }
  const c = clamp(+cine || 0, 0, 1), play = m.up + (m.target < EXPOSE.darkBelow ? EXPOSE.playUp : 0);
  out[0] = -(m.down + EXPOSE.cineDown * c);
  out[1] = play + (m.up * EXPOSE.cineUp - play) * c;
  return out;
}

// Brightest the bright end of a frame may become through opening up.
export const highlightFor = target => clamp(target * EXPOSE.highlightK, EXPOSE.highlightMin, EXPOSE.highlight);

// Stops to add for a frame metered at `level` (after the look's own exposure), with its bright end at `high`.
export function stopsFor(level, high, m, lim) {
  let gap = Math.log2(m.target / Math.max(level, 1e-5));
  gap = Math.sign(gap) * Math.max(0, Math.abs(gap) - EXPOSE.deadEv);
  let ev = gap * m.adapt;
  if (ev > 0) ev = Math.min(ev, Math.max(0, Math.log2(highlightFor(m.target) / Math.max(high, 1e-5))));
  return clamp(ev, lim[0], lim[1]) + m.ev;
}

export function ease(now, want, dt) {
  const t = want > now ? EXPOSE.upSec : EXPOSE.downSec;
  return now + (want - now) * (1 - Math.exp(-Math.max(0, dt) / t));
}

// Mean of log levels between two quantiles.
export function trimmed(logs, lo = EXPOSE.trimLo, hi = EXPOSE.trimHi) {
  if (!logs.length) return 0;
  const s = [...logs].sort((a, b) => a - b), a = Math.floor(s.length * lo), b = Math.max(a + 1, Math.ceil(s.length * hi));
  let sum = 0; for (let i = a; i < b; i++) sum += s[i];
  return sum / (b - a);
}

// ---------------------------------------------------------------- grade
export const GRADE = {
  toeGain: 1.5,          // extra light in deep shadows at toe 1
  toeReach: 0.4,         // where the opening fades, as a share of the look's target
  toeMax: 0.045,         // and never above this exposed level
  toeFloor: 0.004,       // below this exposed level black is left black
  local: 0.5,            // share of the opening decided by the surroundings, which keeps local contrast
  cineToe: 0.7,          // cutscenes keep deeper shadows than play
  pivotMin: 0.25, pivotMax: 0.5, // display level contrast turns about
  calmFrom: 0.55,        // saturation above which colours are eased
  calmMax: 0.6,          // share of saturation taken away at calm 1
  dimHold: 1,            // stops of scripted darkening that switch the opening and the meter off
};

// Display level (0..1) of an exposed scene level through the ACES fit.
export function displayOf(v) {
  const c = Math.max(0, v) * 1.15, y = clamp((c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081), 0, 1);
  return y < 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055;
}

// How much of the automatic correction is left when the script darkens the picture on purpose.
export const held = scriptEv => 1 - clamp(-(scriptEv || 0) / GRADE.dimHold, 0, 1);

// { pivot, gain, reach, calm } for a resolved look.
export function gradeFor(L, cine = 0, scriptEv = 0, out = {}) {
  const target = 2 ** L.meterLog, toe = L.toe * (1 + (GRADE.cineToe - 1) * clamp(cine, 0, 1)) * held(scriptEv);
  // contrast turns about the look's own middle grey; metered levels sit above the median of the frame
  const mid = clamp(displayOf(target * 0.7), GRADE.pivotMin, GRADE.pivotMax);
  out.pivot = GRADE.pivotMax + (mid - GRADE.pivotMax) * clamp(L.toe * 1.5, 0, 1);
  out.gain = toe * GRADE.toeGain; out.reach = Math.min(GRADE.toeMax, target * GRADE.toeReach); out.calm = L.calm * GRADE.calmMax;
  return out;
}

// Gain on an exposed level that opens deep shadows. Stays monotonic for gains under 8.
export function openShadows(l, gain, reach) {
  const t = clamp(l / GRADE.toeFloor, 0, 1);
  return 1 + (gain * t * t * (3 - 2 * t)) / (1 + (l / reach) ** 2);
}

// Contrast about a pivot that keeps black black and white white.
export function curve(c, k, pivot) {
  c = clamp(c, 0, 1);
  return c < pivot ? pivot * (c / pivot) ** k : 1 - (1 - pivot) * ((1 - c) / (1 - pivot)) ** k;
}

// ---------------------------------------------------------------- fog and haze
export const HAZE = {
  clearOut: 0.85,                   // share of light outdoor fog that is kept
  kneeOut: 0.002, kneeIn: 0.008,    // density up to which fog is left nearly as authored
  excess: 0.5,                      // share of the density beyond the knee that is kept
  startOutM: 10, startInM: 4,       // clear air in front of the lens
  maxOut: 0.8, maxIn: 0.7,
  levelOut: 0.5, levelIn: 0.12,     // brightest fog colour after exposure
  sunGlow: 0.7,
  volOut: 0.7, volIn: 0.75,         // strength of the volumetric haze
  volCap: 0.35,                     // exposed level it rolls off toward
  lampGlow: 0.7,
  air: 0.75,                        // haze painted into distant backdrops
  mist: 0.7, mistLevel: 0.75,       // opacity and brightness of banks of mist
  weather: 0.5,                     // how much of the thinning applies in storms and heavy weather
};

// Unchanged below half the limit, then eases toward it.
export function knee(x, limit) {
  const t = x / limit; if (t <= 0.5) return x;
  const e = t - 0.5; return (0.5 + e / (1 + 2 * e)) * limit;
}

// Thins authored fog that would veil the scene. L is a resolved look; `keep` 0..1 leaves it as authored.
export function fitHaze(L, keep = 0) {
  const inside = L.interior > 0.5, mix = (a, b) => a + (b - a) * keep;
  const k = inside ? HAZE.kneeIn : HAZE.kneeOut, ex = L.exposure || 1;
  const d = (L.fogD > k ? k + (L.fogD - k) * HAZE.excess : L.fogD) * (inside ? 1 : HAZE.clearOut);
  const c = L.fog, l = lum(c) * ex, cap = inside ? HAZE.levelIn : HAZE.levelOut;
  const gain = l > 1e-5 && !L.flat ? knee(l, cap) / l : 1;
  return {
    density: mix(d, L.fogD),
    start: L.fogStart > 0 ? L.fogStart : mix(inside ? HAZE.startInM : HAZE.startOutM, 0),
    max: mix(Math.min(L.fogMax, inside ? HAZE.maxIn : HAZE.maxOut), L.fogMax),
    gain: mix(gain, 1), glow: mix(HAZE.sunGlow, 1),
    vol: mix(inside ? HAZE.volIn : HAZE.volOut, 1), lamps: mix(HAZE.lampGlow, 1),
    air: mix(HAZE.air, 1), mist: mix(HAZE.mist, 1), mistLevel: mix(HAZE.mistLevel, 1),
  };
}

// How much of the authored haze a look keeps.
export function hazeKept(L, env = {}) {
  const f = env.fog;
  if (f && typeof f === 'object' && f.exact) return 1;
  if (typeof env.haze === 'number') return clamp(env.haze, 0, 1);
  if (L.id === 'dream' || L.id === 'memory' || L.id === 'magic' || L.id === 'neutral') return 1;
  return L.gale > 0 ? HAZE.weather * Math.min(1, L.gale) : 0;
}
