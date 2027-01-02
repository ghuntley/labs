// Lighting and grade for every look. Colours are linear [r, g, b].
//
// env, envI      HDR panorama lighting the scene, and its strength
// sky            'night' | 'photo' | 'space' | 'flat' | 'none';  skyMap, skyI, skyTop, skyHor, skyGlow
// sun            [elevation, azimuth] in degrees; sunCol, sunI: the key light; sunIn scales it indoors
// amb, gnd       soft light from above and below; inFill: extra fill when used indoors
// fog, fogCol, fogH   density at the base, colour, falloff per metre of height
// haze           light scattered by lamps in the air;  vol: strength of shadowed shafts
// wet, rain      standing water and falling drops
// lamps, lampTint   multiplier and colour cast on practical lights;  bounce: multiplier on bounced light
// lampCast, lampCol  how far incandescent lamps are drawn toward the look's lamp colour
// coolCast, coolCol  the same for bluish and near-white lamps;  tame: drains saturation from coloured lamps
// knee           holds highlights down as the print did
// rim, fill      outline light and soft fill that keep figures readable
// exp, bloom, sat, con, tint, shadow, mid, high, lift, vig, grain, toe
// olive          leans oranges and browns toward green-gold
// meter          mean scene brightness that exposure adapts toward (0 = fixed exposure)

const NIGHT = {
  env: 'street', envI: 0.12, envTint: [0.8, 1.05, 1.0], envSat: 0.3, spec: 0.7,
  sky: 'night', skyMap: 'nightsky', skyI: 1, skyTop: [0.003, 0.005, 0.008], skyHor: [0.012, 0.017, 0.018], skyGlow: [0.022, 0.02, 0.01], clouds: 0.7, stars: 0, disc: 0, skyTint: [1, 1, 1],
  sun: [38, 140], sunCol: [0.55, 0.78, 0.72], sunI: 0.22, sunIn: 0, inFill: 0,
  amb: [0.04, 0.062, 0.055], gnd: [0.028, 0.033, 0.016],
  fog: 0.01, fogCol: [0.013, 0.02, 0.015], fogH: 0.035, fogMax: 0.92,
  haze: 1, vol: 0.6, wet: 0.8, rain: 0, lamps: 1, lampTint: [1, 1, 1], lampCast: 0.55, lampCol: [1, 0.82, 0.42], coolCast: 0.3, coolCol: [0.7, 0.95, 0.9], tame: 0.25, bounce: 1, neglect: 0.6,
  rim: [0.06, 0.085, 0.09], rimL: 0.3, fill: [0.045, 0.05, 0.05],
  exp: 1.4, bloom: 0.15, sat: 1.0, con: 1.14, tint: [1, 1, 1],
  shadow: [0.9, 1.1, 0.98], mid: [1.0, 1.12, 0.78], high: [1.02, 1.06, 0.88], lift: [0.0, 0.002, 0.003],
  vig: 0.8, grain: 0.022, toe: 0.014, ao: 0.9, memory: 0, dream: 0, night: 1, olive: 0.7, meter: 0.014, knee: 0.6,
};
const ROOM = {
  ...NIGHT, env: 'room', envI: 0.25, envTint: [1, 1, 1], envSat: 0.7, spec: 1,
  sunI: 0, sunIn: 0, amb: [0.075, 0.105, 0.095], gnd: [0.045, 0.055, 0.04],
  fog: 0.005, fogCol: [0.01, 0.013, 0.012], fogH: 0.02, fogMax: 0.6,
  vol: 1, wet: 0, neglect: 0.5, lampTint: [1, 1, 1], lampCast: 0.5, lampCol: [1, 0.84, 0.6], rim: [0.05, 0.06, 0.065], fill: [0.045, 0.047, 0.045],
  exp: 1.2, bloom: 0.14, sat: 0.9, indoor: 1, meter: 0.016, olive: 0.6, haze: 0.5, knee: 0.7,
  shadow: [0.95, 1.08, 0.95], mid: [0.98, 1.08, 0.9], high: [0.99, 1.03, 0.97],
};
const DAY = {
  ...NIGHT, env: 'day', envI: 1.0, envTint: [1, 1, 1], envSat: 1, spec: 1, sky: 'photo', skyMap: 'day', skyI: 0.9, disc: 1, clouds: 0,
  sun: [42, 150], sunCol: [1.0, 0.92, 0.8], sunI: 3.8, sunIn: 1, inFill: 2.0, amb: [0.12, 0.13, 0.15], gnd: [0.14, 0.12, 0.09],
  fog: 0.0012, fogCol: [0.55, 0.65, 0.8], fogH: 0.01, fogMax: 0.85, haze: 0.05, vol: 0.35, wet: 0, lamps: 0.4, neglect: 0.3,
  rim: [0.06, 0.06, 0.06], rimL: 0.1, fill: [0.06, 0.06, 0.06],
  exp: 0.85, bloom: 0.08, sat: 1.15, con: 1.08, shadow: [1, 1, 1.03], mid: [1.03, 1.0, 0.96], high: [1.04, 1.0, 0.95], lift: [0, 0, 0],
  vig: 0.45, grain: 0.012, toe: 0, night: 0, olive: 0, meter: 0.12, lampCast: 0, coolCast: 0, tame: 0, knee: 0,
};
const L = (base, o) => ({ ...base, ...o });

export const LOOKS = {
  night: L(NIGHT, {}),
  rain: L(NIGHT, { sunI: 0.12, wet: 1, rain: 1, fog: 0.018, fogCol: [0.018, 0.025, 0.028], haze: 1.4, clouds: 1, skyHor: [0.014, 0.019, 0.022], skyGlow: [0.014, 0.016, 0.014], sat: 0.88, exp: 1.5, lampTint: [0.95, 1.0, 1.05], lampCol: [0.95, 0.9, 0.7], mid: [0.94, 1.08, 0.95], high: [0.98, 1.04, 0.98] }),
  midnight: L(NIGHT, { sunI: 0.4, sunCol: [0.5, 0.8, 0.75], amb: [0.04, 0.072, 0.068], fog: 0.015, fogCol: [0.013, 0.028, 0.024], skyGlow: [0.014, 0.028, 0.02], skyHor: [0.012, 0.024, 0.024],
    lamps: 0.85, lampCast: 0.7, lampCol: [0.9, 0.95, 0.55], coolCast: 0.5, coolCol: [0.5, 0.95, 0.9], haze: 1.3, sat: 0.95, con: 1.16, shadow: [0.8, 1.12, 1.05], mid: [0.95, 1.14, 0.88], high: [0.92, 1.05, 1.04], rim: [0.06, 0.12, 0.12], vig: 0.9 }),
  alley: L(NIGHT, { sunI: 0.16, sun: [62, 120], sunCol: [0.75, 0.85, 0.5], amb: [0.055, 0.065, 0.03], gnd: [0.035, 0.035, 0.012], fog: 0.02, fogH: 0.08, fogCol: [0.018, 0.022, 0.008], haze: 1.1, vol: 0.8,
    wet: 0.9, neglect: 0.85, lampCast: 0.85, lampCol: [1, 0.9, 0.3], coolCast: 0.7, coolCol: [0.9, 0.95, 0.4], exp: 1.5, con: 1.16, sat: 1.1, tint: [1.02, 1.05, 0.86], shadow: [1.0, 1.12, 0.82], mid: [1.06, 1.12, 0.76], high: [1.04, 1.08, 0.84], vig: 1.0, olive: 1 }),
  rooftop: L(NIGHT, { env: 'square', envI: 0.14, sunI: 0.32, sun: [28, 160], sunCol: [0.65, 0.85, 0.65], amb: [0.05, 0.075, 0.06], fog: 0.007, fogH: 0.02, fogCol: [0.024, 0.032, 0.02], skyHor: [0.022, 0.028, 0.02], skyGlow: [0.045, 0.042, 0.014],
    clouds: 0.9, wet: 0.6, lampCast: 0.75, lampCol: [1, 0.9, 0.4], exp: 1.35, shadow: [0.92, 1.12, 0.94], mid: [1.02, 1.12, 0.78], high: [1.0, 1.08, 0.88], rim: [0.07, 0.1, 0.08], olive: 0.9 }),
  interior: L(ROOM, {}),
  dim: L(ROOM, { env: 'dim', envI: 0.15, envSat: 0.4, amb: [0.065, 0.085, 0.085], gnd: [0.038, 0.042, 0.04], lamps: 0.8, lampCol: [0.95, 0.9, 0.72], exp: 1.4, meter: 0.011, sat: 0.85, con: 1.16, vig: 0.95, rim: [0.06, 0.085, 0.09], fill: [0.06, 0.065, 0.065], shadow: [0.85, 1.05, 1.12], mid: [0.95, 1.06, 0.98], high: [0.97, 1.02, 1.01] }),
  warm: L(ROOM, { env: 'room', envI: 0.4, amb: [0.16, 0.16, 0.1], gnd: [0.1, 0.095, 0.05], fogCol: [0.02, 0.02, 0.01], lamps: 1.0, lampCast: 0.6, lampCol: [1, 0.8, 0.45], tame: 0.6, exp: 1.2, sat: 0.92, con: 1.1, shadow: [1.02, 1.06, 0.88], mid: [1.05, 1.06, 0.86], high: [1.02, 1.03, 0.94], neglect: 0.35, fill: [0.07, 0.065, 0.045], vig: 0.75, meter: 0.018, olive: 0.8 }),
  club: L(ROOM, { env: 'club', envI: 0.3, envTint: [0.9, 1.0, 0.9], envSat: 0.5, amb: [0.09, 0.12, 0.1], gnd: [0.06, 0.06, 0.04], fog: 0.012, fogCol: [0.012, 0.018, 0.016], haze: 1.2, vol: 1.2, lampCast: 0.6, lampCol: [0.95, 0.92, 0.75], coolCast: 0.7, coolCol: [0.7, 0.95, 0.85], tame: 0.5, meter: 0.011,
    bloom: 0.2, sat: 0.9, con: 1.16, shadow: [1.0, 1.08, 0.9], mid: [0.98, 1.08, 0.94], high: [0.98, 1.03, 1.0], rim: [0.08, 0.11, 0.11], rimL: 0.45, neglect: 0.3, vig: 0.95 }),
  office: L(ROOM, { env: 'office', envI: 0.35, amb: [0.12, 0.155, 0.15], gnd: [0.07, 0.085, 0.08], lampCast: 0.7, lampCol: [0.88, 0.95, 0.82], exp: 1.25, meter: 0.015, sat: 0.85, con: 1.14, shadow: [0.95, 1.06, 1.0], mid: [1.0, 1.04, 0.97], high: [0.98, 1.01, 1.02], neglect: 0.45, vig: 0.8 }),
  bath: L(ROOM, { env: 'bath', envI: 0.35, envTint: [0.85, 1.05, 0.95], amb: [0.09, 0.14, 0.11], gnd: [0.05, 0.09, 0.07], fog: 0.014, fogCol: [0.012, 0.024, 0.02], haze: 1.1, vol: 1.2, lamps: 0.4, bounce: 0.5, lampCast: 0.7, lampCol: [0.9, 0.95, 0.72], coolCast: 0.6, coolCol: [0.8, 1.0, 0.8], meter: 0.012, exp: 1.05, sat: 1.0,
    mid: [0.95, 1.1, 0.95], high: [0.98, 1.03, 1.0], shadow: [1.08, 1.08, 0.88], spec: 1.1, neglect: 0.55, vig: 0.9 }),
  lab: L(ROOM, { env: 'lab', envI: 0.3, envTint: [0.3, 1.0, 1.0], amb: [0.02, 0.17, 0.17], gnd: [0.01, 0.08, 0.08], fog: 0.012, fogCol: [0.003, 0.022, 0.023], haze: 1.1, vol: 1.2, lampCast: 1, lampCol: [0.18, 1.0, 0.98], coolCast: 1, coolCol: [0.18, 1.0, 0.98], tame: 0, meter: 0.012, sat: 1.05, con: 1.18, tint: [0.7, 1.05, 1.05],
    shadow: [0.5, 1.15, 1.15], mid: [0.7, 1.12, 1.12], high: [0.8, 1.08, 1.08], rim: [0.03, 0.13, 0.13], fill: [0.02, 0.065, 0.065], neglect: 0.4, vig: 0.95 }),
  underworld: L(ROOM, { env: 'under', envI: 0.35, envTint: [0.25, 1.0, 0.95], envSat: 0.3, amb: [0.02, 0.13, 0.12], gnd: [0.01, 0.065, 0.06], fog: 0.018, fogH: 0.03, fogCol: [0.003, 0.024, 0.023], fogMax: 0.9,
    haze: 1.2, vol: 1.3, lamps: 0.85, lampCast: 1, lampCol: [0.25, 1.0, 0.95], coolCast: 1, coolCol: [0.25, 1.0, 0.95], tame: 0, lampTint: [1, 1.02, 1.0], exp: 1.2, meter: 0.01, bloom: 0.2, sat: 1.0, con: 1.18, tint: [0.95, 1.02, 1.02], shadow: [0.6, 1.12, 1.08], mid: [1.0, 1.06, 1.04], high: [1.05, 1.03, 1.02], lift: [0, 0.003, 0.004],
    rim: [0.04, 0.15, 0.15], rimL: 0.5, fill: [0.025, 0.075, 0.075], vig: 0.95 }),
  subway: L(ROOM, { env: 'subway', envI: 0.35, amb: [0.13, 0.13, 0.075], gnd: [0.07, 0.065, 0.035], fog: 0.012, fogCol: [0.02, 0.023, 0.012], fogMax: 0.85, haze: 1.0, lampCast: 0.7, lampCol: [1, 0.92, 0.55], meter: 0.016, olive: 0.8, exp: 1.15,
    shadow: [1.06, 1.05, 0.86], mid: [1.08, 1.05, 0.86], high: [1.02, 1.05, 0.93], neglect: 0.7, vig: 0.85 }),
  aquarium: L(ROOM, { env: 'aquarium', envI: 0.35, envTint: [1.2, 1.0, 0.7], amb: [0.1, 0.12, 0.07], gnd: [0.08, 0.08, 0.035], fog: 0.01, fogCol: [0.014, 0.02, 0.014], haze: 0.9, sat: 0.85, lampCast: 0.5, lampCol: [1, 0.85, 0.5], coolCast: 0.8, coolCol: [0.9, 1.0, 0.7], tame: 0.5, meter: 0.011, olive: 0.8, tint: [1.2, 1.02, 0.78],
    shadow: [1.02, 1.08, 0.88], mid: [1.02, 1.08, 0.9], high: [1.0, 1.05, 0.95], rim: [0.06, 0.1, 0.09], neglect: 0.55 }),
  memory: L(DAY, { env: 'golden', skyMap: 'day', sun: [34, 160], sunCol: [1.0, 0.9, 0.76], sunI: 3.6, envI: 0.85, inFill: 1.5, exp: 0.75, meter: 0.3, bloom: 0.16, sat: 1.3, con: 1.12, tint: [1.03, 1.0, 0.97],
    shadow: [0.95, 1.0, 1.08], mid: [1.03, 1.0, 0.97], high: [1.05, 1.01, 0.95], lift: [0.004, 0.004, 0.004], vig: 0.7, grain: 0.028, memory: 0.5 }),
  flashback: L(DAY, { env: 'day', sun: [50, 170], sunCol: [0.95, 0.97, 1.0], sunI: 4.0, exp: 0.9, bloom: 0.2, sat: 1.05, con: 1.16, tint: [0.92, 1.0, 1.1], shadow: [0.88, 1.0, 1.14], mid: [0.95, 1.01, 1.07], high: [1, 1, 1.02],
    lift: [0.006, 0.008, 0.012], vig: 0.9, grain: 0.04, memory: 0.3 }),
  dawn: L(DAY, { env: 'day', skyMap: 'day', skyI: 0.95, skyTint: [0.88, 1.0, 1.12], envI: 0.8, sun: [20, 140], sunCol: [1.0, 0.78, 0.56], sunI: 4.0, inFill: 0.8, fog: 0.0012, fogH: 0.02, fogCol: [0.45, 0.58, 0.78], vol: 0.2, haze: 0.3, lamps: 0.7,
    amb: [0.1, 0.13, 0.17], gnd: [0.1, 0.09, 0.07], exp: 0.8, bloom: 0.12, sat: 1.3, con: 1.16, shadow: [0.9, 1.02, 1.12], mid: [1.0, 1.01, 1.01], high: [1.05, 1.01, 0.96], vig: 0.5, night: 0.2, wet: 0.2, meter: 0.3 }),
  day: L(DAY, {}),
  space: L(NIGHT, { env: 'stars', envI: 0.12, envTint: [0.7, 0.95, 1.1], spec: 1, sky: 'space', skyMap: 'stars', skyI: 1, stars: 1, clouds: 0, sun: [25, 130], sunCol: [0.65, 0.85, 1.0], sunI: 1.8,
    amb: [0.04, 0.07, 0.09], gnd: [0.01, 0.018, 0.025], fog: 0, fogMax: 0, fogCol: [0, 0, 0], haze: 0.3, vol: 0, wet: 0, exp: 1.4, bloom: 0.2, sat: 0.95, con: 1.1,
    shadow: [0.85, 1.06, 1.1], mid: [0.9, 1.04, 1.08], high: [0.95, 1.03, 1.05], lift: [0, 0.002, 0.003], vig: 0.6, grain: 0.015, toe: 0, rim: [0.06, 0.1, 0.13], olive: 0, meter: 0, lampCast: 0.3, lampCol: [0.8, 0.95, 1], knee: 0.3 }),
  void: L(ROOM, { env: 'under', envI: 0.08, envSat: 0, sky: 'flat', skyTop: [0, 0, 0], skyHor: [0, 0, 0], amb: [0.04, 0.045, 0.05], gnd: [0.01, 0.01, 0.012], fog: 0.03, fogH: 0, fogCol: [0, 0, 0], fogMax: 1,
    haze: 0.8, sat: 0.7, con: 1.15, vig: 1.0, rim: [0.08, 0.1, 0.12], fill: [0.06, 0.065, 0.07], indoor: 0, meter: 0 }),
  dream: L(NIGHT, { env: 'nightsky', envI: 0.2, envTint: [0.8, 0.95, 1.1], spec: 1, sun: [30, 200], sunCol: [0.7, 0.85, 1.0], sunI: 0.7, sunIn: 0.5, inFill: 0.15, amb: [0.1, 0.12, 0.15], gnd: [0.05, 0.06, 0.07],
    skyTop: [0.015, 0.022, 0.04], skyHor: [0.06, 0.08, 0.1], skyGlow: [0.03, 0.04, 0.05], fog: 0.025, fogH: 0.05, fogCol: [0.06, 0.08, 0.1], fogMax: 0.97, haze: 1.4, vol: 1.0, wet: 0.5, lampTint: [0.9, 1.0, 1.15],
    exp: 1.35, bloom: 0.26, sat: 0.65, con: 1.08, shadow: [0.9, 1.0, 1.12], mid: [0.96, 1.02, 1.06], high: [1, 1.02, 1.04], lift: [0.006, 0.01, 0.014], vig: 0.9, dream: 0.5, rim: [0.1, 0.12, 0.15], olive: 0.2, lampCast: 0.4, lampCol: [0.9, 0.95, 1], meter: 0.03, knee: 0.3 }),
};

const ALIAS = { exposure: 'exp', exposure_: 'exp', saturation: 'sat', contrast: 'con', fogDensity: 'fog', fogColor: 'fogCol', fogColour: 'fogCol', sunColor: 'sunCol', sunIntensity: 'sunI', key: 'sunI',
  ambient: 'amb', vignette: 'vig', envIntensity: 'envI', wear: 'neglect', wetness: 'wet' };

const isCol = k => ['envTint', 'lampTint', 'skyTop', 'skyHor', 'skyGlow', 'sunCol', 'amb', 'gnd', 'fogCol', 'rim', 'fill', 'tint', 'shadow', 'mid', 'high', 'lift', 'lampCol', 'coolCol', 'skyTint'].includes(k);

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
  if (a.meter > 0 && b.meter > 0) o.meter = a.meter * Math.pow(b.meter / a.meter, t); else o.meter = a.meter || b.meter || 0;
  return o;
}
