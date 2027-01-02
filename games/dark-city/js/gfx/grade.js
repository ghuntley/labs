// The low-key refit laid over every look after a set's own overrides. Free of three.js.
//
// looks.js and tuning.js keep the values sets were first lit against. Everything that deepens the
// picture lives here, so that a set graded against those values (`env.graded`) gets them back exactly.

// Neutral: the response of the first release.
export const PLAIN = {
  ev: 0,            // stops of exposure
  play: 0,          // further stops in play
  meter: 1,         // scales the brightness exposure adapts toward
  adapt: 0,         // 0..1 blend toward the firmer adaptation below
  amb: 1, bounce: 1, fill: 1, rim: 1, spec: 1, autoFill: 1,
  lamps: 1, pool: 0, // pool: 0..1, how soon the spill at the edge of a lamp's reach dies
  sun: 1,
  haze: 1, hazeCap: 1, vol: 1, beam: 1, fog: 1, sky: 1,
  deep: 0,          // stops taken from the shadows ahead of the tone curve
  deepAt: 0.08,     // exposed brightness below which shadows deepen
  sat: 1, con: 1, black: 0, knee: 0, vig: 1, bloom: 1, lift: 1,
  tone: 0, toneCol: [1, 1, 1], // drains colour and lays one tone over it
  cold: 0,          // memories turn cold
  split: 0,         // 0..1, draws cool and neutral colours to one tone and warm ones to another
  splitCool: [0.3, 1.45, 2.6], splitWarm: [0.8, 0.5, 0.2], // multipliers of brightness, so each tone has its own level
  splitAt: 0.2,     // warmth (red over blue, -1..1) above which a colour counts as warm
  splitDeep: 0.3,   // how far the darkest values lean to the cool tone
  fig: 0,           // extra fill and rim on figures in play
  hold: 0,          // eases the upper mids and highlights
  tame: 1, vib: 0, neutral: 0, // vibrance; share of the toe applied to brightness alone
  lev: 0,           // 0..1, how far flat frames are opened up
  tint: [1, 1, 1], shadows: [1, 1, 1], mid: [1, 1, 1], high: [1, 1, 1],
};

export const NIGHT = {
  ...PLAIN,
  ev: 0.28, play: 0.45, hold: 1.6, fig: 1.2, meter: 0.85, adapt: 1,
  amb: 0.65, bounce: 0.85, fill: 0.6, rim: 0.7, spec: 0.9, autoFill: 0.6,
  pool: 0.4, sun: 0.9,
  haze: 0.55, hazeCap: 0.6, vol: 0.8, beam: 0.8, fog: 0.85,
  deep: 0.35, deepAt: 0.05,
  sat: 1.08, vib: 0.5, neutral: 0.6, black: 0, lift: 0, tame: 0.85, lev: 1,
  shadows: [1, 1, 1.06], mid: [1, 1, 1.05],
};

// Firmer adaptation: overlit frames come down further, dark ones are lifted less.
export const ADAPT = { down: 0.7, up: 0.65, min: 0.3, max: 1.7, spread: 1.6, contrast: 1.4 };

const D = o => ({ ...NIGHT, ...o });
const P = o => ({ ...PLAIN, ...o });

export const REFIT = {
  night: D({ hold: 2.0, tint: [1.03, 1, 1.05] }),
  rain: D({ hold: 2.0 }),
  midnight: D({ deep: 0.5, vib: 0.6, hold: 2.2, tint: [0.96, 1, 1.02] }),
  alley: D({ ev: 0.35, sat: 1, vib: 0, hold: 2.0 }),
  rooftop: D({ ev: -0.1, amb: 0.45, fog: 0.6, sky: 0.8, deep: 0.6, deepAt: 0.05, vib: 0.6, hold: 1.8 }),
  interior: D({ ev: 0.2, deep: 0.55, hold: 2.6, tint: [0.96, 1, 1.1] }),
  dim: D({ ev: 0.05, hold: 2.2, tint: [0.96, 1, 1] }),
  warm: D({ ev: -0.1, amb: 0.5, deep: 0.55, hold: 2.0, tint: [0.9, 1, 1.15] }),
  club: D({ ev: 0.1, beam: 0.6, haze: 0.4, vib: 0.6, hold: 1.0, tint: [1.1, 1.02, 0.78], shadows: [1.0, 1.04, 0.9], mid: [1.06, 1.0, 0.9] }),
  office: D({ ev: 0.2, hold: 2.2, tint: [1.05, 1, 1] }),
  bath: D({ ev: -0.25, hold: 2.2, sat: 0.85, vib: 0.1, tint: [1.12, 1, 1.3] }),
  lab: D({ ev: 0.2, sat: 1, vib: 0 }),
  underworld: D({ ev: 0.35, sat: 1.05, vib: 0, deep: 0.3, hold: 1.0 }),
  subway: D({ ev: 0.5, deep: 0.25, tint: [1.04, 1, 0.95] }),
  aquarium: D({ ev: 0.15, hold: 2.2, tint: [1.08, 1, 1.08] }),
  space: P({ ev: 0.2, deep: 0.3, deepAt: 0.04, lift: 0, hold: 3.0, tint: [0.9, 1, 1] }),
  void: P({}),
  dream: P({ ev: -0.3, haze: 0.7, lift: 0.5 }),
  day: P({ ev: -0.2, amb: 0.7, deep: 0.6, deepAt: 0.12 }),
  dawn: P({ ev: -0.2, amb: 0.7, fill: 0.6, deep: 0.7, deepAt: 0.12, con: 1.06, fog: 0.9, sky: 0.95 }),
  // remembered days: a saturated cyan sky and sea over ochre sand
  memory: P({ ev: -0.75, adapt: 0.6, meter: 0.9, amb: 0.6, deep: 0.7, deepAt: 0.1, hold: 0.8, toneCol: [0.45, 1.06, 1.3], cold: 0.5, lift: 0, con: 1.1, vig: 1.1, knee: 0.2, split: 0.72, splitAt: 0.22, splitDeep: 0.35 }),
  flashback: P({ ev: -0.7, adapt: 0.5, amb: 0.7, deep: 0.7, deepAt: 0.1, hold: 0.6, toneCol: [0.6, 1.03, 1.25], cold: 0.6, lift: 0.3, knee: 0.3, split: 0.55 }),
};

const ADDS = new Set(['ev', 'play', 'adapt', 'pool', 'deep', 'black', 'knee', 'vib', 'neutral', 'lev', 'tone', 'cold', 'split', 'hold', 'fig']);
const KEEP = new Set(['deepAt', 'splitAt', 'splitDeep']);

// Blends a refit toward neutral; k = 1 is the full refit.
export function weigh(F, k) {
  if (k >= 1) return F;
  const o = {};
  for (const n in PLAIN) {
    const a = PLAIN[n], b = F[n] ?? a;
    if (KEEP.has(n)) o[n] = b;
    else if (Array.isArray(a)) o[n] = a.map((v, i) => v + (b[i] - v) * k);
    else if (ADDS.has(n)) o[n] = a + (b - a) * k;
    else o[n] = b > 0 ? a * Math.pow(b / a, k) : a * (1 - k);
  }
  return o;
}

// Lays the refit over a resolved look. `k` 0..1 is its strength; `more` overrides fields of the refit.
export function refit(L, k = 1, more, table = REFIT) {
  const base = table[L.id] || PLAIN;
  const F = k <= 0 ? PLAIN : weigh(more ? { ...base, ...more } : base, k);
  const mul = (c, s) => (s === 1 ? c : c.map(v => v * s)), by = (c, s) => c.map((v, i) => v * s[i]);
  return {
    ...L, fitK: Math.max(0, k),
    exp: L.exp * 2 ** F.ev, meter: (L.meter || 0) * F.meter,
    amb: mul(L.amb, F.amb), gnd: mul(L.gnd, F.amb), inFill: (L.inFill || 0) * F.amb, ambK: (L.ambK ?? 1) * F.amb,
    bounce: L.bounce * F.bounce, fill: mul(L.fill, F.fill), rim: mul(L.rim, F.rim), spec: L.spec * F.spec,
    lamps: L.lamps * F.lamps, sunI: L.sunI * F.sun,
    haze: L.haze * F.haze, vol: L.vol * F.vol, fogCol: mul(L.fogCol, F.fog),
    skyI: L.skyI * F.sky, skyTop: mul(L.skyTop, F.sky), skyHor: mul(L.skyHor, F.sky), skyGlow: mul(L.skyGlow, F.sky),
    sat: L.sat * F.sat, con: L.con * F.con, toe: (L.toe || 0) + F.black, knee: F.knee ? Math.min(1, (L.knee || 0) + F.knee) : L.knee || 0,
    vig: L.vig * F.vig, bloom: L.bloom * F.bloom, lift: mul(L.lift, F.lift), tame: (L.tame || 0) * F.tame,
    tint: by(L.tint, F.tint), shadow: by(L.shadow, F.shadows), mid: by(L.mid, F.mid), high: by(L.high, F.high),
    // carried as plain numbers so that they blend between looks
    fPlay: F.play, fAdapt: F.adapt, fAuto: F.autoFill, fPool: F.pool, fCap: F.hazeCap, fBeam: F.beam, fDeep: F.deep, fDeepAt: F.deepAt, fVib: F.vib, fTone: F.tone, fToneCol: F.toneCol, fCold: F.cold, fHold: F.hold, fFig: F.fig, fNeutral: F.neutral, fLev: F.lev, fSplit: F.split, fSplitCool: F.splitCool, fSplitWarm: F.splitWarm, fSplitAt: F.splitAt, fSplitDeep: F.splitDeep,
  };
}

// How strongly the refit applies, from env.graded: true means none, a number is the share already done.
export function fitStrength(graded) {
  if (graded === true) return 0;
  if (typeof graded === 'number' && Number.isFinite(graded)) return 1 - Math.min(1, Math.max(0, graded));
  return 1;
}
