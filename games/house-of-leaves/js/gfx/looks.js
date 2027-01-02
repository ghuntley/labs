// Lighting and grade for each time of day and mood.
import { SKIES } from './matinfo.js';
import { T } from '../tuning.js';

const mulc = (c, k) => c.map(v => v * k);
function sun(az, el) { return [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]; }

const BASE = {
  sky: null, skyRot: 0, envI: 1, sunDir: [0.3, 0.8, 0.5], sunCol: [0, 0, 0], ambSky: [0.1, 0.1, 0.12], ambGnd: [0.05, 0.05, 0.05], ambIn: [0.05, 0.05, 0.06],
  fog: [0.01, 0.05, 0, 1], fogCol: [0, 0, 0], fill: [0.03, 0.03, 0.035], key: [0.4, 0.6, -0.7, 0.6], keyCol: [0.8, 0.85, 1],
  exposure: 1, bloom: 0.07, grade: [1, 1.04, 0.45, 0.035], lift: [0, 0, 0], gain: [1, 1, 1], shadowT: [1, 1, 1], vol: [0.012, 0, 0.012],
  daylight: 0, winCol: [0.6, 0.7, 0.9], torch: 1,
};
function outdoor(sky, o) {
  const S = SKIES[sky], az = o.az ?? 2.4, el = o.el ?? Math.max(S.el, 0.2), I = o.envI ?? 1;
  const hor = mulc(S.hor, I * (o.fogK ?? 0.8));
  // envAt rotates the lookup by +rot, so the sun seen at azimuth `az` needs rot = -az
  return { sky, skyRot: -az, envI: I, sunDir: sun(az, el), ambSky: mulc(S.zen.map((v, i) => (v + S.hor[i]) / 2), I * (o.ambK ?? 0.8)), ambGnd: mulc(S.gnd, I * 0.9), fogCol: hor, ...o };
}

export const LOOKS = {
  day: outdoor('day', { sunCol: [3.4, 3.1, 2.7], envI: 0.9, exposure: 0.62, fog: [0.0018, 0.02, 0, 0.8], daylight: 1, winCol: [0.75, 0.85, 1], ambIn: [0.2, 0.2, 0.21], vol: [0, 0.0008, 0], torch: 0, key: [0.4, 0.6, -0.7, 0.3], grade: [1.05, 1.05, 0.35, 0.02], fill: [0.04, 0.04, 0.04] }),
  golden: outdoor('dusk', { el: 0.22, az: 0.6, sunCol: [3.6, 2.1, 1.1], envI: 0.8, fogK: 0.6, exposure: 0.8, fog: [0.003, 0.03, 0, 0.85], daylight: 0.7, winCol: [1, 0.7, 0.45], ambIn: [0.12, 0.1, 0.09], vol: [0, 0.0025, 0.006], torch: 0, dusk: true, gain: [1.08, 1, 0.92], shadowT: [0.9, 0.95, 1.1], keyCol: [1, 0.7, 0.4], key: [0.4, 0.5, -0.7, 1] }),
  dusk: outdoor('dusk', { el: 0.3, az: 0.4, sunCol: [1.3, 0.7, 0.5], envI: 0.4, fogK: 0.5, exposure: 1.15, fog: [0.008, 0.03, 0, 0.92], daylight: 0.3, winCol: [0.8, 0.55, 0.6], ambIn: [0.08, 0.075, 0.09], vol: [0.008, 0.003, 0.012], torch: 0.6, dusk: true, shadowT: [0.85, 0.92, 1.15], gain: [1.08, 0.98, 0.92] }),
  overcast: outdoor('overcast', { sunCol: [0.7, 0.72, 0.75], envI: 1.3, ambK: 1.1, exposure: 0.95, fog: [0.012, 0.03, 0, 0.95], daylight: 0.7, winCol: [0.75, 0.8, 0.88], ambIn: [0.13, 0.135, 0.145], vol: [0, 0, 0.004], torch: 0, grade: [0.85, 1.05, 0.45, 0.03], haze: 0.9 }),
  storm: outdoor('overcast', { sunCol: [0.25, 0.28, 0.34], envI: 0.45, ambK: 1.1, exposure: 1.3, fog: [0.025, 0.03, 0, 0.97], daylight: 0.25, winCol: [0.5, 0.6, 0.8], ambIn: [0.07, 0.075, 0.09], wet: 1, weather: 'rain', vol: [0.012, 0, 0.015], torch: 0.8, night: true, grade: [0.75, 1.08, 0.55, 0.04], shadowT: [0.85, 0.95, 1.15], skyMix: 0.4, haze: 1 }),
  night: outdoor('night', { el: 0.7, az: 2.2, sunCol: [0.22, 0.3, 0.5], envI: 0.05, ambK: 1.6, fogK: 0.5, exposure: 1.5, fog: [0.012, 0.04, 0, 0.95], daylight: 0.05, winCol: [0.25, 0.35, 0.7], ambIn: [0.045, 0.05, 0.07], night: true, stars: 1.5, vol: [0.012, 0.004, 0.014], shadowT: [0.8, 0.92, 1.2], gain: [1.08, 1, 0.92], fill: [0.05, 0.06, 0.09], keyCol: [0.5, 0.65, 1], key: [0.4, 0.6, -0.7, 1.2], grade: [0.95, 1.06, 0.55, 0.04] }),
  citynight: outdoor('night', { el: 0.7, sunCol: [0.12, 0.14, 0.24], envI: 0.06, ambK: 2.2, fogK: 0.6, exposure: 1.4, fog: [0.014, 0.03, 0, 0.95], daylight: 0.08, winCol: [0.9, 0.6, 0.5], ambIn: [0.06, 0.055, 0.07], night: true, wet: 0.7, torch: 0.5, vol: [0.01, 0, 0.02], shadowT: [0.85, 0.9, 1.2], gain: [1.1, 0.98, 0.95], fill: [0.07, 0.06, 0.08], keyCol: [1, 0.6, 0.5], key: [0.4, 0.6, -0.7, 1.2], bloom: 0.1, grade: [1.1, 1.06, 0.5, 0.04] }),
  // interiors
  interior: { ambIn: [0.07, 0.068, 0.066], daylight: 0.8, winCol: [0.75, 0.85, 1], exposure: 1.0, fog: [0.008, 0, 0, 0.6], fogCol: [0.05, 0.05, 0.05], torch: 0, vol: [0, 0, 0.006], fill: [0.06, 0.06, 0.06], keyCol: [1, 0.9, 0.8] },
  warm: { ambIn: [0.16, 0.12, 0.08], daylight: 1.2, winCol: [1, 0.8, 0.55], exposure: 1.2, fog: [0.01, 0, 0, 0.6], fogCol: [0.2, 0.14, 0.08], torch: 0, vol: [0, 0, 0.01], fill: [0.08, 0.07, 0.05], keyCol: [1, 0.8, 0.5], gain: [1.08, 1, 0.9], bloom: 0.1 },
  dim: { ambIn: [0.05, 0.05, 0.06], daylight: 0.1, winCol: [0.3, 0.4, 0.7], exposure: 1.4, fog: [0.02, 0, 0, 0.8], fogCol: [0.01, 0.01, 0.014], torch: 0.7, night: true, fill: [0.06, 0.06, 0.08], key: [0.4, 0.6, -0.7, 1], shadowT: [0.9, 0.95, 1.1], grade: [0.95, 1.06, 0.55, 0.045] },
  cold: { ambIn: [0.09, 0.11, 0.13], daylight: 0.5, winCol: [0.7, 0.85, 1], exposure: 1.15, fog: [0.012, 0, 0, 0.7], fogCol: [0.04, 0.05, 0.06], torch: 0, shadowT: [0.88, 1, 1.1], grade: [0.85, 1.05, 0.45, 0.03], vol: [0, 0, 0.006], fill: [0.06, 0.07, 0.08] },
  dark: { ambIn: [0.022, 0.024, 0.03], daylight: 0.04, winCol: [0.25, 0.35, 0.7], exposure: 1.6, fog: [0.04, 0, 0, 1], fogCol: [0.002, 0.002, 0.003], night: true, dark: true, fill: [0.07, 0.075, 0.09], key: [0.4, 0.6, -0.7, 1.3], vol: [0.016, 0, 0.014], grade: [0.9, 1.08, 0.6, 0.05] },
  // the labyrinth
  deep: { ambIn: [0.035, 0.037, 0.045], exposure: 1.7, fog: [0.045, 0, 0, 1], fogCol: [0.0015, 0.0017, 0.0022], night: true, dark: true, deep: true, fill: [0.09, 0.095, 0.11], key: [0.4, 0.6, -0.7, 1.6], keyCol: [0.6, 0.7, 1], vol: [0.016, 0, 0.012], grade: [0.85, 1.08, 0.6, 0.05], shadowT: [0.9, 0.97, 1.1], bloom: 0.09 },
  vast: { ambIn: [0.06, 0.062, 0.075], exposure: 1.7, fog: [0.022, 0, -20, 1], fogCol: [0.004, 0.0045, 0.006], night: true, dark: true, deep: true, fill: [0.1, 0.105, 0.12], key: [0.4, 0.6, -0.7, 1.6], keyCol: [0.6, 0.7, 1], vol: [0.016, 0, 0.015], grade: [0.85, 1.08, 0.6, 0.05], bloom: 0.1 },
  red: { ambIn: [0.07, 0.025, 0.022], exposure: 1.6, fog: [0.035, 0, 0, 1], fogCol: [0.012, 0.002, 0.002], night: true, dark: true, deep: true, fill: [0.12, 0.07, 0.07], key: [0.4, 0.6, -0.7, 1.8], keyCol: [1, 0.35, 0.25], vol: [0.014, 0, 0.012], grade: [1, 1.1, 0.65, 0.05], bloom: 0.1 },
  dream: { ambIn: [0.06, 0.08, 0.16], exposure: 1.5, fog: [0.03, 0, 0, 1], fogCol: [0.01, 0.015, 0.04], night: true, dark: true, fill: [0.1, 0.12, 0.2], key: [0.4, 0.6, -0.7, 1.8], keyCol: [0.4, 0.6, 1], vol: [0.015, 0, 0.022], bloom: 0.11, torch: 0.5 },
  void: { ambIn: [0.03, 0.035, 0.05], exposure: 1.6, fog: [0.02, 0, 0, 1], fogCol: [0, 0, 0], night: true, dark: true, deep: true, fill: [0.16, 0.17, 0.22], key: [0.3, 0.8, -0.5, 2.5], keyCol: [0.5, 0.65, 1], vol: [0, 0, 0.018], bloom: 0.1, torch: 0 },
  vhs: { ambIn: [0.06, 0.06, 0.06], exposure: 1.6, fog: [0.04, 0, 0, 1], fogCol: [0.005, 0.005, 0.005], night: true, dark: true, deep: true, fill: [0.1, 0.1, 0.1], vhs: 1, grade: [0.35, 1.15, 0.7, 0.09], vol: [0.02, 0, 0.02] },
};

export function makeEnv(name, over = {}) {
  const L = LOOKS[name] || LOOKS.deep;
  const e = { ...BASE, ...L, ...over, name };
  if (over.az !== undefined && e.sky) { const el = Math.asin(e.sunDir[1]); e.sunDir = sun(over.az, el); e.skyRot = -over.az; }
  for (const k of ['fog', 'grade', 'vol', 'key', 'sunCol', 'ambIn', 'fogCol']) e[k] = [...e[k]];
  Object.assign(e, { time: 0, echo: [0, 0, 0, 0], echoK: 0, fx: [0, 0, 0, 0], spot: null, flashCol: [1, 1, 1], warp: 0, aber: 0, white: 0 });
  return e;
}

// Turn irradiance terms about the vertical so that they can be read with a world normal.
// envAt looks up (c*x - s*z, s*x + c*z).
export function turnSH(S, rot, o) {
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let i = 0; i < 3; i++) {
    const g = k => S[k * 3 + i];
    o[i] = g(0); o[3 + i] = g(1);
    o[6 + i] = c * g(2) - s * g(3); o[9 + i] = s * g(2) + c * g(3);
    o[12 + i] = c * g(4) + s * g(5); o[15 + i] = c * g(5) - s * g(4);
    // second band as a quadratic form q(x,y,z), rotated and refitted
    const a = g(6), b = g(7), d = g(8);
    // f = a(3z^2-1) + b xz + d(x^2-y^2) in sky space; express in world space
    const xx = 3 * a * s * s + b * c * s + d * c * c, zz = 3 * a * c * c - b * c * s + d * s * s, xz = 6 * a * c * s + b * (c * c - s * s) - 2 * d * c * s;
    // f = xx x^2 + zz z^2 + xz xz - d y^2 - a  =  A(3z^2-1) + B xz + D(x^2-y^2) + K
    const A = (zz - (xx - d) / 2) / 3, D = (xx + d) / 2, K = -a + (xx - d) / 2 + A;
    o[i] += K; o[18 + i] = A; o[21 + i] = xz; o[24 + i] = D;
  }
  return o;
}

// Depth of field for a subject f metres away: [focus, sharp depth behind, strength, sharp depth before].
// Gentle in play and gentler in a fight; shallow for conversations and close photographs.
export function lensFor(mode, f, o = {}) {
  if (mode === 'talk') { const s = o.spread || 0; return [f, T.dofTalkDeepM + (o.wide ? 1.5 : 0) + s, T.dofTalk, T.dofTalkNearM + s]; }
  if (mode === 'photo') return [f, 0.6 + f * 0.15, T.dofPhoto, 0.5 + f * 0.15];
  if (mode === 'vista') return [f, f, T.dofPlay * 0.6, f * 0.6];
  if (mode === 'free') return [f, Math.max(4, f), T.dofPlay, Math.max(1, f * 0.6)];
  return [f, T.dofPlayDeepM * (o.vast ? 2 : 1), o.combat ? T.dofFight : T.dofPlay, T.dofPlayNearM];
}
