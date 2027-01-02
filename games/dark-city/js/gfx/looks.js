// Lighting and grade for every look. Colours are linear [r, g, b].
//
// env, envI      HDR panorama lighting the scene, and its strength
// sky            'night' | 'photo' | 'space' | 'flat' | 'none';  skyMap, skyI, skyTop, skyHor, skyGlow
// sun            [elevation, azimuth] in degrees; sunCol, sunI: the key light (moon, sun, or a cold fill)
// amb, gnd       soft light from above and below
// fog, fogCol, fogH   density at the base, colour, falloff per metre of height
// haze           light scattered by lamps in the air;  vol: strength of shadowed shafts
// wet, rain      standing water and falling drops
// lamps          multiplier on practical lights;  bounce: multiplier on bounced light
// rim, fill      outline light and soft fill that keep figures readable
// exp, bloom, sat, con, tint, shadow, mid, high, lift, vig, grain, toe

const NIGHT = {
  env: 'street', envI: 0.16, envTint: [0.75, 0.95, 1.05], envSat: 0.5, spec: 1.6,
  sky: 'night', skyMap: 'nightsky', skyI: 1, skyTop: [0.004, 0.007, 0.012], skyHor: [0.03, 0.04, 0.042], skyGlow: [0.05, 0.042, 0.022], clouds: 0.7, stars: 0, disc: 0,
  sun: [38, 140], sunCol: [0.5, 0.7, 0.85], sunI: 0.22, sunIn: 0,
  amb: [0.05, 0.07, 0.08], gnd: [0.035, 0.035, 0.022],
  fog: 0.01, fogCol: [0.016, 0.022, 0.022], fogH: 0.035, fogMax: 0.92,
  haze: 1, vol: 0.6, wet: 0.8, rain: 0, lamps: 1, bounce: 1, neglect: 0.6,
  rim: [0.05, 0.075, 0.085], rimL: 0.25, fill: [0.035, 0.04, 0.042],
  exp: 1.5, bloom: 0.16, sat: 0.9, con: 1.1, tint: [1, 1, 1],
  shadow: [0.8, 1.06, 1.14], mid: [0.97, 1.08, 0.84], high: [1.02, 1.03, 0.92], lift: [0.0, 0.003, 0.006],
  vig: 0.75, grain: 0.022, toe: 0, ao: 0.85, memory: 0, dream: 0, night: 1,
};
const ROOM = {
  ...NIGHT, env: 'room', envI: 0.25, envTint: [1, 1, 1], envSat: 0.7, spec: 1,
  sunI: 0, sunIn: 0, amb: [0.09, 0.1, 0.09], gnd: [0.05, 0.045, 0.035],
  fog: 0.006, fogCol: [0.012, 0.015, 0.014], fogH: 0.02, fogMax: 0.6,
  haze: 0.6, vol: 1, wet: 0, neglect: 0.5, rim: [0.04, 0.05, 0.055], fill: [0.03, 0.032, 0.03],
  exp: 1.5, bloom: 0.14, indoor: 1,
};
const DAY = {
  ...NIGHT, env: 'day', envI: 0.9, envTint: [1, 1, 1], envSat: 1, sky: 'photo', skyMap: 'day', skyI: 1.1, disc: 1, clouds: 0,
  sun: [40, 210], sunCol: [1.0, 0.92, 0.8], sunI: 3.2, sunIn: 1, amb: [0.05, 0.05, 0.05], gnd: [0.08, 0.07, 0.05],
  fog: 0.0015, fogCol: [0.55, 0.65, 0.8], fogH: 0.01, fogMax: 0.9, haze: 0.1, vol: 0.5, wet: 0, lamps: 0.5, neglect: 0.3,
  rim: [0.06, 0.06, 0.06], rimL: 0.15, fill: [0.04, 0.04, 0.04],
  exp: 0.95, bloom: 0.08, sat: 1.12, con: 1.04, shadow: [1, 1, 1.02], mid: [1.02, 1.0, 0.97], high: [1.03, 1.0, 0.96], lift: [0, 0, 0],
  vig: 0.45, grain: 0.012, night: 0,
};
const L = (base, o) => ({ ...base, ...o });

export const LOOKS = {
  night: L(NIGHT, {}),
  rain: L(NIGHT, { sunI: 0.14, wet: 1, rain: 1, fog: 0.02, fogCol: [0.026, 0.034, 0.036], haze: 1.6, clouds: 1, skyHor: [0.03, 0.038, 0.04], sat: 0.82, exp: 1.6 }),
  midnight: L(NIGHT, { sunI: 0.4, sunCol: [0.45, 0.75, 0.8], amb: [0.04, 0.07, 0.075], fog: 0.016, fogCol: [0.016, 0.032, 0.034], skyGlow: [0.02, 0.05, 0.05], skyHor: [0.02, 0.045, 0.05],
    lamps: 0.8, haze: 1.3, sat: 0.8, con: 1.14, shadow: [0.75, 1.05, 1.15], mid: [0.9, 1.08, 0.98], high: [0.92, 1.05, 1.02], rim: [0.05, 0.1, 0.11], vig: 0.9 }),
  alley: L(NIGHT, { sunI: 0.18, sun: [62, 120], sunCol: [0.6, 0.8, 0.7], amb: [0.06, 0.075, 0.06], gnd: [0.04, 0.04, 0.025], fog: 0.022, fogH: 0.08, fogCol: [0.02, 0.028, 0.022], haze: 1.4, vol: 1,
    wet: 0.9, neglect: 0.85, exp: 1.65, con: 1.14, mid: [0.96, 1.1, 0.82], vig: 0.95 }),
  rooftop: L(NIGHT, { env: 'square', envI: 0.2, sunI: 0.35, sun: [28, 160], amb: [0.06, 0.08, 0.08], fog: 0.007, fogH: 0.02, fogCol: [0.03, 0.038, 0.03], skyHor: [0.05, 0.058, 0.04], skyGlow: [0.09, 0.075, 0.03],
    clouds: 0.9, wet: 0.6, mid: [1.02, 1.1, 0.8], rim: [0.07, 0.09, 0.09] }),
  interior: L(ROOM, {}),
  dim: L(ROOM, { env: 'dim', envI: 0.15, envSat: 0.4, amb: [0.05, 0.06, 0.065], gnd: [0.03, 0.03, 0.028], exp: 1.7, sat: 0.82, con: 1.14, vig: 0.95, rim: [0.05, 0.065, 0.075], fill: [0.06, 0.065, 0.07], shadow: [0.8, 1.02, 1.18] }),
  warm: L(ROOM, { env: 'room', envI: 0.4, amb: [0.14, 0.12, 0.07], gnd: [0.08, 0.06, 0.03], fogCol: [0.02, 0.017, 0.01], exp: 1.45, sat: 1.0, shadow: [1.0, 1.02, 0.9], mid: [1.08, 1.04, 0.8], high: [1.06, 1.02, 0.88], neglect: 0.35, fill: [0.07, 0.06, 0.045] }),
  club: L(ROOM, { env: 'club', envI: 0.3, envTint: [0.7, 1.0, 0.95], envSat: 0.5, amb: [0.05, 0.08, 0.075], gnd: [0.04, 0.035, 0.03], fog: 0.014, fogCol: [0.01, 0.02, 0.02], haze: 1.3, vol: 1.3,
    bloom: 0.2, sat: 0.95, con: 1.12, shadow: [0.78, 1.06, 1.1], mid: [0.98, 1.05, 0.95], high: [1.0, 1.03, 1.0], rim: [0.05, 0.09, 0.1], rimL: 0.7, neglect: 0.3 }),
  office: L(ROOM, { env: 'office', envI: 0.35, amb: [0.11, 0.13, 0.1], gnd: [0.06, 0.065, 0.045], exp: 1.45, sat: 0.85, shadow: [0.88, 1.06, 1.0], mid: [1.0, 1.08, 0.86], high: [1.0, 1.03, 0.96], neglect: 0.45 }),
  bath: L(ROOM, { env: 'bath', envI: 0.35, envTint: [0.85, 1.05, 0.95], amb: [0.09, 0.13, 0.11], gnd: [0.04, 0.08, 0.07], fog: 0.016, fogCol: [0.015, 0.028, 0.025], haze: 1.3, vol: 1.3,
    mid: [0.95, 1.08, 0.95], high: [0.95, 1.04, 1.02], shadow: [0.85, 1.08, 1.02], spec: 1.2, neglect: 0.55 }),
  lab: L(ROOM, { env: 'lab', envI: 0.3, envTint: [0.6, 1.0, 1.05], amb: [0.05, 0.11, 0.12], gnd: [0.03, 0.06, 0.065], fog: 0.012, fogCol: [0.008, 0.022, 0.025], haze: 1.1, vol: 1.2,
    shadow: [0.7, 1.08, 1.15], mid: [0.85, 1.08, 1.06], high: [0.9, 1.05, 1.06], rim: [0.04, 0.1, 0.11], fill: [0.04, 0.06, 0.065], neglect: 0.4 }),
  underworld: L(ROOM, { env: 'under', envI: 0.35, envTint: [0.35, 1.0, 1.05], envSat: 0.3, amb: [0.03, 0.1, 0.11], gnd: [0.015, 0.05, 0.055], fog: 0.02, fogH: 0.03, fogCol: [0.006, 0.03, 0.034], fogMax: 0.9,
    haze: 1.4, vol: 1.5, exp: 1.7, bloom: 0.2, sat: 1.05, con: 1.14, tint: [0.8, 1.05, 1.08], shadow: [0.6, 1.12, 1.15], mid: [0.72, 1.14, 1.12], high: [0.85, 1.08, 1.08], lift: [0, 0.006, 0.008],
    rim: [0.04, 0.13, 0.14], rimL: 0.8, fill: [0.035, 0.07, 0.075], vig: 0.9 }),
  subway: L(ROOM, { env: 'subway', envI: 0.35, amb: [0.12, 0.13, 0.09], gnd: [0.06, 0.06, 0.04], fog: 0.014, fogCol: [0.02, 0.024, 0.016], fogMax: 0.85, haze: 1.0,
    shadow: [0.95, 1.06, 0.9], mid: [1.02, 1.08, 0.86], high: [1.02, 1.05, 0.92], neglect: 0.7 }),
  aquarium: L(ROOM, { env: 'aquarium', envI: 0.35, amb: [0.06, 0.1, 0.09], gnd: [0.05, 0.05, 0.03], fog: 0.01, fogCol: [0.01, 0.02, 0.018], haze: 1.0, sat: 1.05,
    shadow: [0.85, 1.05, 1.05], mid: [1.02, 1.07, 0.88], rim: [0.04, 0.09, 0.1], neglect: 0.55 }),
  memory: L(DAY, { env: 'golden', skyMap: 'day', sun: [32, 200], sunCol: [1.0, 0.88, 0.7], sunI: 3.4, envI: 1.0, exp: 1.25, bloom: 0.22, sat: 1.15, con: 0.98, tint: [1.06, 1.0, 0.9],
    mid: [1.04, 1.0, 0.94], high: [1.06, 1.01, 0.92], lift: [0.02, 0.015, 0.01], vig: 0.7, grain: 0.03, memory: 0.55 }),
  flashback: L(DAY, { env: 'day', sun: [50, 180], sunCol: [0.95, 0.97, 1.0], sunI: 3.6, exp: 1.2, bloom: 0.25, sat: 0.75, con: 1.15, tint: [0.95, 1.0, 1.08], shadow: [0.9, 1.0, 1.12], mid: [0.97, 1.01, 1.05], high: [1, 1, 1.02],
    lift: [0.01, 0.012, 0.016], vig: 0.9, grain: 0.04, memory: 0.3 }),
  dawn: L(DAY, { env: 'dawn', skyMap: 'dawn', skyI: 1.2, envI: 0.8, sun: [7, 100], sunCol: [1.0, 0.62, 0.36], sunI: 2.6, fog: 0.004, fogH: 0.03, fogCol: [0.5, 0.38, 0.34], vol: 1, haze: 0.4, lamps: 0.8,
    amb: [0.06, 0.07, 0.1], exp: 1.15, bloom: 0.16, sat: 1.12, con: 1.06, shadow: [0.92, 1.0, 1.1], mid: [1.06, 1.0, 0.94], high: [1.06, 1.0, 0.92], vig: 0.55, night: 0.3, wet: 0.3 }),
  day: L(DAY, {}),
  space: L(NIGHT, { env: 'stars', envI: 0.12, envTint: [0.6, 0.8, 1.2], sky: 'space', skyMap: 'stars', skyI: 1, stars: 1, clouds: 0, sun: [25, 130], sunCol: [0.6, 0.75, 1.0], sunI: 1.6,
    amb: [0.03, 0.05, 0.09], gnd: [0.01, 0.015, 0.03], fog: 0, fogMax: 0, fogCol: [0, 0, 0], haze: 0.3, vol: 0, wet: 0, exp: 1.4, bloom: 0.2, sat: 1, con: 1.1,
    shadow: [0.8, 1.0, 1.2], mid: [0.9, 1.02, 1.12], high: [0.95, 1.02, 1.08], lift: [0, 0, 0.004], vig: 0.6, grain: 0.015, rim: [0.06, 0.09, 0.14] }),
  void: L(ROOM, { env: 'under', envI: 0.08, envSat: 0, sky: 'flat', skyTop: [0, 0, 0], skyHor: [0, 0, 0], amb: [0.03, 0.035, 0.04], gnd: [0.01, 0.01, 0.012], fog: 0.03, fogH: 0, fogCol: [0, 0, 0], fogMax: 1,
    haze: 0.8, sat: 0.7, con: 1.15, vig: 1.0, rim: [0.08, 0.1, 0.12], fill: [0.06, 0.065, 0.07], indoor: 0 }),
  dream: L(NIGHT, { env: 'nightsky', envI: 0.3, envTint: [0.8, 0.95, 1.1], sun: [30, 200], sunCol: [0.7, 0.85, 1.0], sunI: 0.9, sunIn: 0.5, amb: [0.12, 0.15, 0.18], gnd: [0.06, 0.07, 0.08],
    skyTop: [0.02, 0.03, 0.05], skyHor: [0.1, 0.13, 0.16], skyGlow: [0.05, 0.06, 0.08], fog: 0.03, fogH: 0.06, fogCol: [0.1, 0.13, 0.16], fogMax: 0.97, haze: 1.5, vol: 1.2, wet: 0.5,
    exp: 1.5, bloom: 0.3, sat: 0.6, con: 1.05, shadow: [0.9, 1.0, 1.12], mid: [0.96, 1.02, 1.06], high: [1, 1.02, 1.04], lift: [0.01, 0.015, 0.02], vig: 0.9, dream: 0.6, rim: [0.1, 0.12, 0.15] }),
};

const ALIAS = { exposure: 'exp', exposure_: 'exp', saturation: 'sat', contrast: 'con', fogDensity: 'fog', fogColor: 'fogCol', fogColour: 'fogCol', sunColor: 'sunCol', sunIntensity: 'sunI', key: 'sunI',
  ambient: 'amb', vignette: 'vig', envIntensity: 'envI', wear: 'neglect', wetness: 'wet' };

const isCol = k => ['envTint', 'skyTop', 'skyHor', 'skyGlow', 'sunCol', 'amb', 'gnd', 'fogCol', 'rim', 'fill', 'tint', 'shadow', 'mid', 'high', 'lift'].includes(k);

// Resolves a look id and overrides into a full description. `toRGB` turns a colour into linear [r, g, b].
export function resolveLook(id, over = {}, toRGB) {
  const base = LOOKS[id] || LOOKS.night, out = { ...base, id: LOOKS[id] ? id : 'night' };
  for (let k in over || {}) {
    let v = over[k]; if (v === undefined || v === null) continue;
    const k2 = ALIAS[k] || k;
    if (k2 === 'amb' && typeof v === 'number' && k === 'ambient') { out.amb = base.amb.map(c => c * v); out.gnd = base.gnd.map(c => c * v); continue; }
    if (k2 === 'fog' && typeof v === 'object' && !Array.isArray(v)) { if (v.density !== undefined) out.fog = v.density; if (v.color !== undefined) out.fogCol = toRGB(v.color); if (v.height !== undefined) out.fogH = v.height; continue; }
    if (k2 === 'sun' && !Array.isArray(v) && typeof v === 'object') { if (v.dir) out.sunDir = v.dir; if (v.color !== undefined) out.sunCol = toRGB(v.color); if (v.intensity !== undefined) { out.sunI = v.intensity; out.sunIn = 1; } continue; }
    if (k2 === 'sun' && Array.isArray(v) && v.length === 3) { out.sunDir = v; continue; }
    if (k2 === 'sunI' || k2 === 'sunDir') out.sunIn = 1;
    if (k === 'sky' && v === false) v = 'none';
    if (isCol(k2) && !Array.isArray(v)) v = toRGB(v);
    if (k2 === 'exp' && k === 'exposure') v = base.exp * v;
    out[k2] = v;
  }
  return out;
}

export function mixLook(a, b, t) {
  if (t >= 1) return b;
  const o = { ...b };
  for (const k in b) {
    const x = a[k], y = b[k];
    if (typeof y === 'number' && typeof x === 'number') o[k] = x + (y - x) * t;
    else if (Array.isArray(y) && Array.isArray(x) && x.length === y.length) o[k] = y.map((v, i) => x[i] + (v - x[i]) * t);
    else o[k] = t < 0.5 && x !== undefined ? x : y;
  }
  return o;
}
