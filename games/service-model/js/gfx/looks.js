// Light and grade for each kind of place and hour.
import { ENVS } from './manifest.js';
import { norm } from './kit.js';

const post = o => ({ exposure: 1, bloom: 0.06, sat: 0.9, vig: 0.4, contrast: 0.35, grain: 0.022, lift: [0.008, 0.01, 0.014], gain: [1, 1, 1], gamma: [1, 1, 1], streak: 0.12, halation: 0.02, ...o });

// Turn the sky so its sun stands at azimuth `az` (radians, 0 = toward -z, clockwise toward +x).
function aim(env, az, minEl = 0.25) {
  const s = ENVS[env].sun || [0.5, 0.6, 0.5], a0 = Math.atan2(s[0], -s[2]), d = az - a0;
  const el = Math.max(minEl, Math.asin(s[1]));
  // skyRot shifts u; envRot rotates the lookup direction the same way
  return { sunDir: norm([Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)]), skyRot: -d / (Math.PI * 2), envRot: -d };
}
const hor = (env, k = 1, t = [1, 1, 1]) => ENVS[env].hor.map((v, i) => v * k * t[i]);

function outdoor(env, az, o) {
  const { post: p, el, ...rest } = o;
  const E = { env, ...aim(env, az, el), sunCol: [2.4, 2.2, 2.0], sunGlow: [0.3, 0.25, 0.2], sunSize: 0, ibl: 1.0, spec: 1.0, skyGain: 1.1, skyHaze: 0.6,
    fogCol: hor(env, 0.9), fogSun: [0.2, 0.16, 0.1], fog: [0.0022, 0.012, 30, 0.9], misc: [0, 0.2, 0, 1], shadowR: 30, shadowSoft: 1.8,
    fill: [0.08, 0.08, 0.09], key: [-0.5, 0.5, -0.7, 1.0], keyCol: [1, 0.95, 0.9], heroKey: [0.2, 0.2, 0.2], bakeCol: [1, 0.8, 0.6], lightK: 0.5,
    aoK: 1.5, aoR: 0.8, bloomThr: 1.6, outdoor: true, ...rest };
  E.below ||= E.fogCol.map(v => v * 0.6);
  E.post = post(p);
  return E;
}
function indoor(env, o) {
  const { post: p, ...rest } = o;
  return { env, vista: 'day', noSky: true, clear: [0.01, 0.01, 0.012], sunDir: norm([-0.35, 0.85, 0.4]), sunCol: [0.25, 0.24, 0.22], sunGlow: [0, 0, 0], ibl: 0.55, spec: 0.9,
    fogCol: [0.02, 0.02, 0.022], fog: [0.012, 0, 15, 0.8], misc: [0, 0.3, 0, 1], shadowR: 16, shadowSoft: 3, bakeCol: [1.1, 1.05, 1.0], lightK: 1.1,
    fill: [0.1, 0.1, 0.1], key: [0.6, 0.6, -0.5, 1.2], keyCol: [1, 0.9, 0.8], heroKey: [0.35, 0.33, 0.3], vistaGain: 1.6, aoK: 1.7, aoR: 0.7, bloomThr: 1.2, mirrorY: 0,
    ...rest, post: post({ exposure: 1.35, bloom: 0.08, vig: 0.48, ...p }) };
}

export const LOOKS = {
  day: () => outdoor('day', 2.3, { sunCol: [2.8, 2.6, 2.3], ibl: 1.1, skyGain: 1.3, fogCol: [0.55, 0.65, 0.8], fog: [0.0016, 0.01, 40, 0.85], post: { exposure: 0.95 } }),
  morning: () => outdoor('gold', 1.9, { el: 0.3, sunCol: [2.8, 2.1, 1.4], sunGlow: [0.6, 0.4, 0.2], ibl: 0.9, skyGain: 1.2, fogCol: [0.62, 0.6, 0.6], fogSun: [0.5, 0.3, 0.12], fog: [0.003, 0.02, 25, 0.9], post: { gain: [1.03, 1, 0.96] } }),
  overcast: () => outdoor('storm', 2.2, { sunCol: [1.0, 1.0, 1.05], sunGlow: [0.05, 0.05, 0.05], ibl: 2.0, spec: 1.8, skyGain: 1.6, fogCol: [0.42, 0.45, 0.5], fogSun: [0.03, 0.03, 0.03], fog: [0.004, 0.01, 20, 0.93], shadowSoft: 3.5, post: { exposure: 1.15, sat: 0.75 } }),
  yard: () => outdoor('storm', 2.0, { el: 0.4, sunCol: [1.7, 1.6, 1.5], sunGlow: [0.2, 0.18, 0.15], ibl: 1.35, spec: 1.3, envTint: [0.95, 1, 1.08], skyGain: 1.35, skyTint: [0.95, 1, 1.06], fogCol: [0.36, 0.39, 0.44], fogSun: [0.15, 0.12, 0.08], fog: [0.0035, 0.012, 25, 0.92], misc: [0.55, 0.6, 0, 1.2], shadowSoft: 2.6, lightK: 1.1, mirrorY: 0.03, bloomThr: 1.3, fill: [0.1, 0.1, 0.11], heroKey: [0.3, 0.3, 0.32], post: { exposure: 1.1, sat: 0.85, contrast: 0.42, gain: [0.99, 1, 1.02] } }),
  rain: () => outdoor('city', 2.2, { el: 0.9, sunCol: [0.6, 0.66, 0.78], sunGlow: [0, 0, 0], ibl: 1.5, spec: 1.5, envTint: [0.94, 1, 1.1], skyGain: 1.4, skyTint: [0.93, 1, 1.1], skyHaze: 0.8, fogCol: [0.25, 0.29, 0.35], fogSun: [0, 0, 0], fog: [0.008, 0.006, 12, 0.95], misc: [1, 0.5, 0, 1.2], shadowSoft: 3.5, lightK: 1.2, fill: [0.12, 0.13, 0.15], heroKey: [0.4, 0.43, 0.48], weather: 'rain', mirrorY: 0, bloomThr: 1.2, post: { exposure: 1.3, sat: 0.7, gain: [0.95, 1, 1.06] } }),
  dusk: () => outdoor('dusk', -1.9, { el: 0.2, sunCol: [2.6, 1.5, 0.8], sunGlow: [0.8, 0.4, 0.15], ibl: 0.9, skyGain: 1.2, fogCol: [0.5, 0.42, 0.42], fogSun: [0.7, 0.32, 0.1], fog: [0.003, 0.015, 25, 0.9], misc: [0, 0.5, 0, 1.1], lightK: 1, post: { exposure: 1.1, gain: [1.04, 0.99, 0.95] } }),
  evening: () => outdoor('dusk', -2.3, { el: 0.16, sunCol: [2.0, 1.0, 0.5], sunGlow: [0.9, 0.4, 0.15], ibl: 0.6, envTint: [0.95, 0.9, 1.1], skyGain: 0.9, fogCol: [0.36, 0.28, 0.34], fogSun: [0.7, 0.3, 0.1], fog: [0.004, 0.015, 20, 0.92], misc: [0, 0.5, 0, 1.1], lightK: 1.6, fill: [0.1, 0.09, 0.13], heroKey: [0.4, 0.3, 0.24], keyCol: [1, 0.75, 0.5], bloomThr: 1.2, post: { exposure: 1.05, bloom: 0.09, sat: 1.0, gain: [1.05, 0.98, 0.95], halation: 0.04 } }),
  waste: () => outdoor('waste', 2.0, { el: 0.32, sunCol: [2.8, 2.1, 1.4], sunGlow: [0.6, 0.4, 0.2], envTint: [1.15, 1.0, 0.85], skyTint: [1.2, 1.0, 0.8], ibl: 0.85, skyGain: 1.1, fogCol: [0.62, 0.5, 0.38], fogSun: [0.5, 0.3, 0.1], fog: [0.0045, 0.02, 20, 0.92], skyHaze: 0.85, misc: [0, 0, 0.5, 1], cover: [0.32, 0.25, 0.18], weather: 'dust', post: { sat: 0.85, gain: [1.05, 1, 0.92], contrast: 0.4 } }),
  ash: () => outdoor('dawn', 2.0, { el: 0.35, sunCol: [1.5, 1.0, 0.7], sunGlow: [0.4, 0.2, 0.1], envTint: [1.1, 0.95, 0.9], skyTint: [1.1, 0.9, 0.85], ibl: 0.9, fogCol: [0.36, 0.3, 0.28], fogSun: [0.4, 0.18, 0.06], fog: [0.006, 0.015, 15, 0.94], misc: [0, 0, 0.4, 1.2], cover: [0.12, 0.11, 0.1], weather: 'ash', lightK: 1.2, fill: [0.12, 0.1, 0.1], post: { exposure: 1.15, sat: 0.8 } }),
  night: () => outdoor('night', 2.4, { el: 0.6, sunCol: [0.35, 0.45, 0.7], sunGlow: [0.05, 0.07, 0.1], envTint: [0.6, 0.75, 1.1], skyTint: [0.5, 0.65, 1.0], ibl: 0.35, spec: 0.4, skyGain: 0.12, stars: 1.5, fogCol: [0.03, 0.045, 0.08], fogSun: [0.02, 0.03, 0.05], fog: [0.005, 0.01, 15, 0.9], misc: [0, 0.8, 0, 1.4], lightK: 1.6, fill: [0.08, 0.1, 0.14], heroKey: [0.35, 0.4, 0.55], key: [-0.5, 0.5, -0.7, 1.5], keyCol: [0.6, 0.75, 1], bloomThr: 1.0, post: { exposure: 1.5, bloom: 0.1, sat: 0.85 } }),
  neon: () => outdoor('night', 2.4, { el: 0.7, sunCol: [0.3, 0.32, 0.5], sunGlow: [0, 0, 0], envTint: [0.9, 0.7, 1.1], skyTint: [0.9, 0.6, 1.0], ibl: 0.45, spec: 0.6, skyGain: 0.15, fogCol: [0.09, 0.06, 0.12], fogSun: [0, 0, 0], fog: [0.006, 0.006, 15, 0.92], misc: [0.8, 0.9, 0, 1.4], lightK: 1.6, fill: [0.12, 0.1, 0.14], heroKey: [0.45, 0.4, 0.55], mirrorY: 0, bloomThr: 1.0, post: { exposure: 1.4, bloom: 0.1, sat: 1.0, streak: 0.25 } }),
  dawn: () => outdoor('gold', -2.2, { el: 0.22, sunCol: [3.0, 2.2, 1.5], sunGlow: [0.8, 0.5, 0.25], ibl: 1.0, skyGain: 1.3, fogCol: [0.7, 0.62, 0.58], fogSun: [0.6, 0.35, 0.15], fog: [0.0025, 0.02, 30, 0.88], post: { exposure: 1.05, sat: 1.0, gain: [1.04, 1.0, 0.95] } }),

  manor: () => indoor('hotel', { envRot: 2.2, vista: 'gold', sunCol: [0.3, 0.24, 0.17], ibl: 0.55, spec: 1.0, bakeCol: [1.3, 0.92, 0.58], fogCol: [0.02, 0.014, 0.01], fill: [0.14, 0.11, 0.09], keyCol: [1, 0.75, 0.5], heroKey: [0.45, 0.36, 0.28], vistaGain: 2.2, weather: 'mote', post: { exposure: 1.35, sat: 0.82, contrast: 0.42, gain: [1.03, 1, 0.95], halation: 0.04 } }),
  manorNight: () => indoor('hotel', { envRot: 2.2, vista: 'night', vistaGain: 0.25, sunCol: [0.12, 0.14, 0.22], ibl: 0.5, envTint: [0.8, 0.85, 1.1], bakeCol: [1.0, 0.65, 0.38], fogCol: [0.008, 0.008, 0.012], fill: [0.1, 0.1, 0.12], heroKey: [0.4, 0.34, 0.3], post: { exposure: 1.5 } }),
  office: () => indoor('works', { sunCol: [0.3, 0.32, 0.3], ibl: 0.55, envTint: [0.95, 1.02, 1.0], bakeCol: [1.1, 1.2, 1.15], fogCol: [0.04, 0.045, 0.045], keyCol: [0.85, 0.95, 1], post: { sat: 0.8, gain: [0.98, 1.01, 1.0] } }),
  works: () => indoor('works', { sunCol: [0.35, 0.32, 0.28], ibl: 0.45, bakeCol: [1.3, 1.1, 0.85], fogCol: [0.03, 0.03, 0.03], fog: [0.018, 0, 10, 0.85], weather: 'mote', shadowR: 22 }),
  clinic: () => indoor('clinic', { sunCol: [0.3, 0.32, 0.34], ibl: 0.7, envTint: [0.9, 1.0, 1.15], bakeCol: [1.05, 1.15, 1.25], fogCol: [0.05, 0.055, 0.06], keyCol: [0.8, 0.9, 1], post: { exposure: 1.3, sat: 0.85 } }),
  alarm: () => indoor('clinic', { sunCol: [0.4, 0.1, 0.08], ibl: 0.6, envTint: [1.4, 0.6, 0.6], bakeCol: [1.2, 0.4, 0.3], fogCol: [0.06, 0.01, 0.01], keyCol: [1, 0.4, 0.3], heroKey: [0.5, 0.3, 0.3], pulse: 1 }),
  library: () => indoor('nave', { sunCol: [0.5, 0.4, 0.28], ibl: 0.55, bakeCol: [1.3, 0.98, 0.62], fogCol: [0.05, 0.04, 0.03], fog: [0.012, 0, 15, 0.7], keyCol: [1, 0.8, 0.55], heroKey: [0.4, 0.33, 0.26], weather: 'mote', shadowR: 24, aoR: 1.0, post: { gain: [1.03, 1, 0.95] } }),
  vault: () => indoor('bunker', { sunCol: [0.1, 0.2, 0.18], ibl: 0.6, envTint: [0.6, 1.0, 0.95], bakeCol: [0.4, 1.0, 0.8], fogCol: [0.005, 0.02, 0.018], keyCol: [0.4, 1, 0.8], heroKey: [0.3, 0.45, 0.42], post: { exposure: 1.5, bloom: 0.1 } }),
  foundry: () => indoor('foundry', { sunCol: [0.4, 0.2, 0.1], ibl: 0.6, envTint: [1.2, 0.8, 0.6], bakeCol: [1.3, 0.6, 0.25], fogCol: [0.06, 0.025, 0.01], fog: [0.02, 0, 10, 0.85], keyCol: [1, 0.55, 0.25], heroKey: [0.5, 0.32, 0.22], weather: 'ember', post: { exposure: 1.4 } }),
  crypt: () => indoor('bunker', { sunCol: [0.12, 0.13, 0.16], ibl: 0.5, bakeCol: [1.0, 0.7, 0.45], fogCol: [0.01, 0.01, 0.012], fog: [0.03, 0, 8, 0.9], heroKey: [0.5, 0.42, 0.35], fill: [0.1, 0.1, 0.11], post: { exposure: 1.6 } }),
  bunker: () => indoor('hall', { sunCol: [0.25, 0.25, 0.25], ibl: 0.55, bakeCol: [1.2, 1.1, 1.0], fogCol: [0.03, 0.03, 0.03], vista: 'waste' }),
  court: () => indoor('nave', { sunCol: [0.45, 0.42, 0.4], ibl: 0.5, envTint: [0.95, 0.97, 1.05], bakeCol: [1.3, 1.1, 0.9], fogCol: [0.03, 0.03, 0.035], fog: [0.014, 0, 12, 0.8], keyCol: [0.9, 0.9, 1], weather: 'mote', shadowR: 22, post: { contrast: 0.42 } }),
};
// How hard the years have been on each kind of place: weathering, moss, dust, wear.
const AGE = {
  day: [0.45, 0.3, 0.15, 0.5], morning: [0.35, 0.2, 0.1, 0.45], dawn: [0.4, 0.2, 0.15, 0.5], dusk: [0.7, 0.3, 0.3, 0.7], evening: [0.7, 0.3, 0.3, 0.7],
  overcast: [0.8, 0.6, 0.2, 0.8], yard: [0.7, 0.15, 0.25, 0.75], rain: [0.7, 0.3, 0, 0.7], waste: [0.85, 0, 0.7, 0.9], ash: [0.9, 0, 0.6, 0.9],
  night: [0.7, 0.2, 0.3, 0.7], neon: [0.55, 0, 0.1, 0.6],
  manor: [0.12, 0, 0.05, 0.4], manorNight: [0.12, 0, 0.05, 0.4], office: [0.25, 0, 0.1, 0.5], works: [0.6, 0, 0.3, 0.8], clinic: [0.08, 0, 0, 0.25], alarm: [0.1, 0, 0, 0.3],
  library: [0.3, 0, 0.3, 0.5], vault: [0.2, 0, 0.1, 0.4], foundry: [0.7, 0, 0.4, 0.9], crypt: [0.7, 0.4, 0.5, 0.8], bunker: [0.45, 0, 0.3, 0.6], court: [0.15, 0, 0.05, 0.35],
};
// districts kept better or worse than their weather suggests
export const DISTRICT_AGE = { manor: [0.3, 0.2, 0.05, 0.4], estates: [0.5, 0.4, 0.15, 0.55], library: [0.5, 0.35, 0.2, 0.55], highway: [0.85, 0.4, 0.3, 0.85], crossing: [0.85, 0.6, 0.3, 0.85] };
// thickness of the air that catches light: sun shafts, lamp glow
const AIR = { day: [0.5, 0.3], morning: [1.0, 0.5], dawn: [1.1, 0.5], dusk: [1.0, 0.7], evening: [1.1, 0.9], overcast: [0.5, 0.6], yard: [0.7, 0.8], rain: [0.5, 1.2],
  waste: [1.1, 0.8], ash: [1.0, 1.0], night: [0.8, 1.2], neon: [0.5, 1.2], works: [0, 1.1], foundry: [0, 1.3], crypt: [0, 1.2], library: [0, 0.9], clinic: [0, 0.4], office: [0, 0.5], court: [0, 0.5] };

export function look(name, over) {
  const E = (LOOKS[name] || LOOKS.day)();
  E.age = AGE[name] || AGE.day; E.air = AIR[name] || (E.outdoor ? [0.7, 0.6] : [0, 0.7]);
  if (over) { const { post: p, az, ...rest } = over; Object.assign(E, rest); if (az !== undefined) Object.assign(E, aim(E.env, az, 0.25)); if (p) Object.assign(E.post, p); }
  E.name = name; return E;
}

// Light returned by the ground and walls around a point, and the rim that
// separates figures from what stands behind them. `fwd` is the view direction.
export function indirect(E, ground, wall, y, fwd) {
  const b = E.bounce ||= [0, 0, 0], b2 = E.bounce2 ||= [0, 0, 0], s = E.sunCol;
  // keep some of the hue and lift it, as interreflection deepens colour
  const l = (ground[0] + ground[1] + ground[2]) / 3 + 1e-3, lw = (wall[0] + wall[1] + wall[2]) / 3 + 1e-3;
  for (let i = 0; i < 3; i++) {
    const g = Math.min(0.6, Math.max(0.04, l + (ground[i] - l) * 1.4)), w = Math.min(0.6, Math.max(0.04, lw + (wall[i] - lw) * 1.4));
    if (E.outdoor) { b[i] = s[i] * Math.max(E.sunDir[1], 0.15) * g * 0.4; b2[i] = s[i] * w * 0.04; }
    else { b[i] = (E.bakeCol[i] * 0.5 + s[i]) * g * 0.2; b2[i] = E.bakeCol[i] * w * 0.06; }
  }
  E.groundY = y; E.lampBounce = E.outdoor ? 0.04 : 0.05;
  const L = Math.hypot(fwd[0], fwd[2]) || 1, ux = fwd[0] / L, uz = fwd[2] / L;
  const r = E.rimL ||= [0, 0, 0, 0], c = E.rimC ||= [0, 0, 0];
  // from behind and above, on the side the key comes from
  let d = norm([ux * 0.8 + uz * 0.45, 0.55, uz * 0.8 - ux * 0.45]);
  if (E.outdoor) {
    const back = Math.max(0, (E.sunDir[0] * ux + E.sunDir[2] * uz));
    d = norm([d[0] + (E.sunDir[0] - d[0]) * back * 0.6, d[1], d[2] + (E.sunDir[2] - d[2]) * back * 0.6]);
    for (let i = 0; i < 3; i++) c[i] = s[i] * 0.35 + E.fogCol[i] * 0.5 + (E.keyCol[i] * 0.15);
    r[3] = 0.9;
  } else { for (let i = 0; i < 3; i++) c[i] = E.keyCol[i] * 0.55 + E.bakeCol[i] * 0.2; r[3] = 0.9; }
  r[0] = d[0]; r[1] = d[1]; r[2] = d[2];
  return E;
}
