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
// rim, fill      outline light and soft fill that keep figures readable
// exp, bloom, sat, con, tint, shadow, mid, high, lift, vig, grain, toe
// olive          leans oranges and browns toward green-gold
// meter          mean scene brightness that exposure adapts toward (0 = fixed exposure)

const NIGHT = {
  env: 'street', envI: 0.14, envTint: [0.8, 1.05, 1.0], envSat: 0.3, spec: 0.7,
  sky: 'night', skyMap: 'nightsky', skyI: 1, skyTop: [0.003, 0.005, 0.009], skyHor: [0.014, 0.019, 0.022], skyGlow: [0.022, 0.02, 0.011], clouds: 0.7, stars: 0, disc: 0,
  sun: [38, 140], sunCol: [0.5, 0.75, 0.8], sunI: 0.22, sunIn: 0, inFill: 0,
  amb: [0.045, 0.07, 0.068], gnd: [0.03, 0.036, 0.018],
  fog: 0.01, fogCol: [0.014, 0.022, 0.018], fogH: 0.035, fogMax: 0.92,
  haze: 1, vol: 0.6, wet: 0.8, rain: 0, lamps: 1, lampTint: [1, 1, 1], lampCast: 0.55, lampCol: [1, 0.8, 0.46], bounce: 1, neglect: 0.6,
  rim: [0.05, 0.075, 0.085], rimL: 0.25, fill: [0.035, 0.04, 0.042],
  exp: 1.5, bloom: 0.16, sat: 0.92, con: 1.12, tint: [1, 1, 1],
  shadow: [0.8, 1.08, 1.1], mid: [0.95, 1.1, 0.86], high: [0.98, 1.04, 0.96], lift: [0.0, 0.003, 0.005],
  vig: 0.75, grain: 0.022, toe: 0.008, ao: 0.85, memory: 0, dream: 0, night: 1, olive: 0.7, meter: 0.012,
};
const ROOM = {
  ...NIGHT, env: 'room', envI: 0.25, envTint: [1, 1, 1], envSat: 0.7, spec: 1,
  sunI: 0, sunIn: 0, amb: [0.085, 0.125, 0.115], gnd: [0.05, 0.062, 0.045],
  fog: 0.006, fogCol: [0.012, 0.015, 0.014], fogH: 0.02, fogMax: 0.6,
  vol: 1, wet: 0, neglect: 0.5, lampTint: [1, 1, 1], lampCast: 0.5, lampCol: [1, 0.84, 0.6], rim: [0.04, 0.05, 0.055], fill: [0.03, 0.032, 0.03],
  exp: 1.4, bloom: 0.14, sat: 0.88, indoor: 1, meter: 0.016, olive: 0.6, haze: 0.5,
};
const DAY = {
  ...NIGHT, env: 'day', envI: 1.1, envTint: [1, 1, 1], envSat: 1, spec: 1, sky: 'photo', skyMap: 'day', skyI: 0.9, disc: 1, clouds: 0,
  sun: [42, 150], sunCol: [1.0, 0.92, 0.8], sunI: 3.8, sunIn: 1, inFill: 2.6, amb: [0.12, 0.13, 0.15], gnd: [0.14, 0.12, 0.09],
  fog: 0.0012, fogCol: [0.55, 0.65, 0.8], fogH: 0.01, fogMax: 0.85, haze: 0.05, vol: 0.35, wet: 0, lamps: 0.4, neglect: 0.3,
  rim: [0.06, 0.06, 0.06], rimL: 0.1, fill: [0.06, 0.06, 0.06],
  exp: 0.85, bloom: 0.08, sat: 1.15, con: 1.06, shadow: [1, 1, 1.03], mid: [1.03, 1.0, 0.96], high: [1.04, 1.0, 0.95], lift: [0, 0, 0],
  vig: 0.45, grain: 0.012, toe: 0, night: 0, olive: 0, meter: 0.12, lampCast: 0,
};
const L = (base, o) => ({ ...base, ...o });

export const LOOKS = {
  night: L(NIGHT, {}),
  rain: L(NIGHT, { sunI: 0.12, wet: 1, rain: 1, fog: 0.018, fogCol: [0.018, 0.025, 0.028], haze: 1.4, clouds: 1, skyHor: [0.014, 0.019, 0.022], skyGlow: [0.014, 0.016, 0.014], sat: 0.85, exp: 1.5, lampTint: [0.95, 1.0, 1.05], lampCol: [0.95, 0.9, 0.7], mid: [0.94, 1.08, 0.95] }),
  midnight: L(NIGHT, { sunI: 0.4, sunCol: [0.45, 0.75, 0.85], amb: [0.04, 0.075, 0.085], fog: 0.015, fogCol: [0.012, 0.03, 0.034], skyGlow: [0.008, 0.026, 0.03], skyHor: [0.01, 0.024, 0.03],
    lamps: 0.8, lampCast: 0.7, lampCol: [0.75, 0.95, 0.8], lampTint: [0.95, 1.02, 1.05], haze: 1.3, sat: 0.85, con: 1.15, shadow: [0.72, 1.05, 1.2], mid: [0.86, 1.08, 1.04], high: [0.9, 1.05, 1.05], rim: [0.05, 0.11, 0.12], vig: 0.9 }),
  alley: L(NIGHT, { sunI: 0.16, sun: [62, 120], sunCol: [0.6, 0.8, 0.7], amb: [0.045, 0.065, 0.05], gnd: [0.03, 0.035, 0.02], fog: 0.02, fogH: 0.08, fogCol: [0.014, 0.022, 0.016], haze: 1.1, vol: 0.8,
    wet: 0.9, neglect: 0.85, lampCast: 0.75, lampCol: [0.95, 0.95, 0.45], exp: 1.55, con: 1.16, mid: [0.94, 1.12, 0.82], vig: 1.0, olive: 0.9 }),
  rooftop: L(NIGHT, { env: 'square', envI: 0.16, sunI: 0.35, sun: [28, 160], amb: [0.06, 0.08, 0.08], fog: 0.007, fogH: 0.02, fogCol: [0.03, 0.036, 0.026], skyHor: [0.028, 0.032, 0.024], skyGlow: [0.05, 0.042, 0.016],
    clouds: 0.9, wet: 0.6, lampCast: 0.75, lampCol: [1, 0.9, 0.4], mid: [1.0, 1.12, 0.78], rim: [0.07, 0.09, 0.08], olive: 0.9 }),
  interior: L(ROOM, {}),
  dim: L(ROOM, { env: 'dim', envI: 0.15, envSat: 0.4, amb: [0.07, 0.085, 0.095], gnd: [0.04, 0.042, 0.042], lamps: 0.8, lampCol: [0.95, 0.9, 0.75], exp: 1.5, meter: 0.008, sat: 0.78, con: 1.16, vig: 1.05, rim: [0.05, 0.07, 0.08], fill: [0.045, 0.05, 0.055], shadow: [0.75, 1.02, 1.22], mid: [0.95, 1.04, 0.95] }),
  warm: L(ROOM, { env: 'room', envI: 0.4, amb: [0.2, 0.21, 0.12], gnd: [0.12, 0.12, 0.06], fogCol: [0.022, 0.022, 0.01], lamps: 1.15, lampCast: 0.6, lampCol: [1, 0.8, 0.42], exp: 1.4, sat: 0.95, con: 1.06, shadow: [1.0, 1.08, 0.85], mid: [1.04, 1.08, 0.82], high: [1.03, 1.04, 0.9], neglect: 0.35, fill: [0.06, 0.055, 0.035], vig: 0.65, meter: 0.022, olive: 0.8 }),
  club: L(ROOM, { env: 'club', envI: 0.3, envTint: [0.7, 1.0, 0.95], envSat: 0.5, amb: [0.05, 0.14, 0.14], gnd: [0.05, 0.06, 0.05], fog: 0.014, fogCol: [0.008, 0.022, 0.024], haze: 1.3, vol: 1.3, lampCast: 0.7, lampCol: [0.85, 0.95, 0.85], meter: 0.011,
    bloom: 0.22, sat: 0.95, con: 1.15, shadow: [0.7, 1.1, 1.15], mid: [0.92, 1.08, 1.0], high: [0.96, 1.04, 1.02], rim: [0.06, 0.1, 0.12], rimL: 0.45, neglect: 0.3, vig: 0.95 }),
  office: L(ROOM, { env: 'office', envI: 0.35, amb: [0.2, 0.25, 0.19], gnd: [0.11, 0.13, 0.09], lampCast: 0.7, lampCol: [0.85, 0.95, 0.8], exp: 1.4, meter: 0.017, sat: 0.8, con: 1.08, shadow: [0.88, 1.08, 1.0], mid: [0.97, 1.09, 0.88], high: [0.98, 1.04, 0.97], neglect: 0.45, vig: 0.65 }),
  bath: L(ROOM, { env: 'bath', envI: 0.35, envTint: [0.85, 1.05, 0.95], amb: [0.14, 0.24, 0.2], gnd: [0.06, 0.15, 0.13], fog: 0.018, fogCol: [0.018, 0.035, 0.03], haze: 1.3, vol: 1.3, lampCast: 0.7, lampCol: [0.85, 0.95, 0.75], meter: 0.018,
    mid: [0.92, 1.1, 0.96], high: [0.95, 1.04, 1.02], shadow: [0.85, 1.1, 1.02], spec: 1.2, neglect: 0.55 }),
  lab: L(ROOM, { env: 'lab', envI: 0.3, envTint: [0.6, 1.0, 1.05], amb: [0.08, 0.2, 0.22], gnd: [0.04, 0.1, 0.11], fog: 0.012, fogCol: [0.008, 0.024, 0.028], haze: 1.1, vol: 1.2, lampCast: 0.85, lampCol: [0.5, 0.95, 1.0], meter: 0.016,
    shadow: [0.7, 1.08, 1.18], mid: [0.85, 1.08, 1.08], high: [0.9, 1.05, 1.06], rim: [0.04, 0.1, 0.11], fill: [0.035, 0.055, 0.06], neglect: 0.4 }),
  underworld: L(ROOM, { env: 'under', envI: 0.35, envTint: [0.35, 1.0, 1.05], envSat: 0.3, amb: [0.04, 0.16, 0.16], gnd: [0.02, 0.08, 0.08], fog: 0.02, fogH: 0.03, fogCol: [0.006, 0.03, 0.032], fogMax: 0.9,
    haze: 1.4, vol: 1.5, lampCast: 1, lampCol: [0.35, 1.0, 0.95], lampTint: [0.85, 1.05, 1.05], exp: 1.5, meter: 0.012, bloom: 0.2, sat: 1.0, con: 1.16, tint: [0.95, 1.03, 1.02], shadow: [0.75, 1.1, 1.1], mid: [0.85, 1.1, 1.05], high: [0.92, 1.06, 1.04], lift: [0, 0.005, 0.008],
    rim: [0.04, 0.14, 0.15], rimL: 0.5, fill: [0.03, 0.065, 0.07], vig: 0.95 }),
  subway: L(ROOM, { env: 'subway', envI: 0.35, amb: [0.2, 0.23, 0.14], gnd: [0.1, 0.11, 0.06], fog: 0.014, fogCol: [0.022, 0.028, 0.016], fogMax: 0.85, haze: 1.0, lampCast: 0.7, lampCol: [0.95, 0.95, 0.6], meter: 0.02, olive: 0.8,
    shadow: [0.95, 1.08, 0.88], mid: [1.0, 1.1, 0.84], high: [1.02, 1.05, 0.92], neglect: 0.7 }),
  aquarium: L(ROOM, { env: 'aquarium', envI: 0.35, amb: [0.07, 0.15, 0.13], gnd: [0.08, 0.08, 0.04], fog: 0.01, fogCol: [0.01, 0.022, 0.022], haze: 1.0, sat: 1.05, lampCast: 0.5, lampCol: [1, 0.85, 0.5], meter: 0.011, olive: 0.8,
    shadow: [0.8, 1.06, 1.12], mid: [0.98, 1.08, 0.92], rim: [0.04, 0.1, 0.12], neglect: 0.55 }),
  memory: L(DAY, { env: 'golden', skyMap: 'day', sun: [34, 160], sunCol: [1.0, 0.86, 0.68], sunI: 3.8, envI: 1.0, exp: 1.0, bloom: 0.2, sat: 1.2, con: 1.06, tint: [1.06, 1.0, 0.9],
    mid: [1.04, 1.0, 0.94], high: [1.06, 1.01, 0.92], lift: [0.008, 0.006, 0.003], vig: 0.7, grain: 0.03, memory: 0.5 }),
  flashback: L(DAY, { env: 'day', sun: [50, 170], sunCol: [0.95, 0.97, 1.0], sunI: 4.0, exp: 1.0, bloom: 0.22, sat: 0.95, con: 1.16, tint: [0.95, 1.0, 1.08], shadow: [0.9, 1.0, 1.12], mid: [0.97, 1.01, 1.05], high: [1, 1, 1.02],
    lift: [0.008, 0.01, 0.014], vig: 0.9, grain: 0.04, memory: 0.25 }),
  dawn: L(DAY, { env: 'dawn', skyMap: 'dawn', skyI: 1.1, envI: 0.8, sun: [9, 120], sunCol: [1.0, 0.6, 0.34], sunI: 3.4, inFill: 0.8, fog: 0.003, fogH: 0.03, fogCol: [0.36, 0.27, 0.26], vol: 0.6, haze: 0.3, lamps: 0.7,
    amb: [0.1, 0.11, 0.16], gnd: [0.08, 0.06, 0.05], exp: 0.9, bloom: 0.16, sat: 1.2, con: 1.12, shadow: [0.9, 1.0, 1.14], mid: [1.07, 1.0, 0.93], high: [1.07, 1.0, 0.9], vig: 0.6, night: 0.3, wet: 0.25, meter: 0.08 }),
  day: L(DAY, {}),
  space: L(NIGHT, { env: 'stars', envI: 0.12, envTint: [0.6, 0.8, 1.2], spec: 1, sky: 'space', skyMap: 'stars', skyI: 1, stars: 1, clouds: 0, sun: [25, 130], sunCol: [0.6, 0.75, 1.0], sunI: 1.8,
    amb: [0.04, 0.06, 0.11], gnd: [0.01, 0.015, 0.03], fog: 0, fogMax: 0, fogCol: [0, 0, 0], haze: 0.3, vol: 0, wet: 0, exp: 1.4, bloom: 0.2, sat: 1, con: 1.1,
    shadow: [0.8, 1.0, 1.2], mid: [0.9, 1.02, 1.12], high: [0.95, 1.02, 1.08], lift: [0, 0, 0.004], vig: 0.6, grain: 0.015, toe: 0, rim: [0.06, 0.09, 0.14], olive: 0, meter: 0, lampCast: 0.3, lampCol: [0.8, 0.9, 1] }),
  void: L(ROOM, { env: 'under', envI: 0.08, envSat: 0, sky: 'flat', skyTop: [0, 0, 0], skyHor: [0, 0, 0], amb: [0.04, 0.045, 0.05], gnd: [0.01, 0.01, 0.012], fog: 0.03, fogH: 0, fogCol: [0, 0, 0], fogMax: 1,
    haze: 0.8, sat: 0.7, con: 1.15, vig: 1.0, rim: [0.08, 0.1, 0.12], fill: [0.06, 0.065, 0.07], indoor: 0, meter: 0 }),
  dream: L(NIGHT, { env: 'nightsky', envI: 0.2, envTint: [0.8, 0.95, 1.1], spec: 1, sun: [30, 200], sunCol: [0.7, 0.85, 1.0], sunI: 0.7, sunIn: 0.5, inFill: 0.15, amb: [0.1, 0.12, 0.15], gnd: [0.05, 0.06, 0.07],
    skyTop: [0.015, 0.022, 0.04], skyHor: [0.06, 0.08, 0.1], skyGlow: [0.03, 0.04, 0.05], fog: 0.025, fogH: 0.05, fogCol: [0.06, 0.08, 0.1], fogMax: 0.97, haze: 1.4, vol: 1.0, wet: 0.5, lampTint: [0.9, 1.0, 1.15],
    exp: 1.35, bloom: 0.26, sat: 0.65, con: 1.08, shadow: [0.9, 1.0, 1.12], mid: [0.96, 1.02, 1.06], high: [1, 1.02, 1.04], lift: [0.006, 0.01, 0.014], vig: 0.9, dream: 0.5, rim: [0.1, 0.12, 0.15], olive: 0.2, lampCast: 0.4, lampCol: [0.9, 0.95, 1], meter: 0.03 }),
};

const ALIAS = { exposure: 'exp', exposure_: 'exp', saturation: 'sat', contrast: 'con', fogDensity: 'fog', fogColor: 'fogCol', fogColour: 'fogCol', sunColor: 'sunCol', sunIntensity: 'sunI', key: 'sunI',
  ambient: 'amb', vignette: 'vig', envIntensity: 'envI', wear: 'neglect', wetness: 'wet' };

const isCol = k => ['envTint', 'lampTint', 'skyTop', 'skyHor', 'skyGlow', 'sunCol', 'amb', 'gnd', 'fogCol', 'rim', 'fill', 'tint', 'shadow', 'mid', 'high', 'lift', 'lampCol'].includes(k);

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
