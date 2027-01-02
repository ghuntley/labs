// Lighting, weather and grade for each time of day named in the script.
// The camera looks toward -z, so a sun near az = 2 lights faces from the front left.
const OUT = { az: 2.3, dens: 0.0012, fogStart: 20, fall: 0.006, fogSky: 2500, exp: 1, amb: 1.1, shadowR: 26, ground: [0.2, 0.19, 0.17], hemi: 0.5, bounce: 0x4a4034, fill: 0.14, rim: 0.3,
  room: 0.55, day: 0.35, lampK: 0.8, pane: [[0.35, 0.55, 0.95], [0.85, 0.88, 0.9]], vig: 0.35 };
const MOON = [[-1.25, 0.2, 0.035, [0.8, 0.82, 0.9], 0]];

export const LOOKS = {
  day: { ...OUT, sky: 'day', minEl: 0.6, power: 3.2, sun: 0xfff0dc, exp: 0.9, fogK: 0.8, fogStart: 30, amb: 1.1, hemi: 0.6, hemiC: 0xc8d4e8 },
  clear: { ...OUT, sky: 'clear', minEl: 0.55, power: 3.4, sun: 0xfff0dc, exp: 0.85, fogK: 0.6, dens: 0.0006, amb: 1.2, hemi: 0.6, hemiC: 0xc8d4e8, bounce: 0x6a5040 },
  golden: { ...OUT, sky: 'golden', az: -2.4, minEl: 0.3, power: 3.0, sun: 0xffb878, exp: 1.15, amb: 1.7, hemi: 0.8, hemiC: 0xa0a8c8, fill: 0.2, rim: 0.5, dens: 0.0016, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92], room: 0.4, day: 0.25, lampK: 1, pane: [[0.3, 0.32, 0.5], [1.2, 0.7, 0.4]], night: 0.3 },
  dawn: { ...OUT, sky: 'dawn', az: -0.8, minEl: 0.3, power: 2.4, sun: 0xffb890, exp: 1.3, amb: 1.9, hemi: 0.9, hemiC: 0x98a4c8, fill: 0.2, rim: 0.45, dens: 0.0022, fogSun: 0.6, rays: 0.7, room: 0.4, day: 0.2, lampK: 1, pane: [[0.25, 0.3, 0.5], [1.0, 0.65, 0.5]], night: 0.4 },
  dusk: { ...OUT, sky: 'dusk', az: -2.3, minEl: 0.3, power: 1.3, sun: 0xff9a78, exp: 1.5, amb: 2.0, stars: 0.5, hemi: 1.0, hemiC: 0x8090c0, fill: 0.24, rim: 0.5, dens: 0.002, glowK: 1.1, room: 0.3, day: 0.1, lampK: 1.1, pane: [[0.06, 0.08, 0.18], [0.5, 0.25, 0.2]], night: 0.7 },
  night: { ...OUT, sky: 'night', az: 2.2, el: 0.6, power: 0.9, sun: 0x90a8ff, exp: 1.5, amb: 2.0, stars: 1.4, hemi: 0.9, disc: 0, glow: 0, hemiC: 0x6878b0, bounce: 0x302830, fill: 0.28, rim: 0.6, fogSun: 0.1, flare: 0, rays: 0, dens: 0.003, bodies: MOON, phase: 0.4, glowK: 1.2, bloom: 0.09, room: 0.22, day: 0.05, lampK: 1.15, pane: [[0.01, 0.015, 0.04], [0.05, 0.06, 0.1]], night: 1, face: 0.5 },
  overcast: { ...OUT, sky: 'overcast', power: 1.2, sun: 0xdde4ee, minEl: 0.8, exp: 1.35, amb: 1.8, hemi: 1.0, hemiC: 0xc0c8d4, fogSun: 0.05, fogK: 1.5, rays: 0, flare: 0, sat: 0.9, dens: 0.0025, fill: 0.18, room: 0.5, day: 0.3, pane: [[0.6, 0.63, 0.68], [0.7, 0.72, 0.75]] },
  rain: { ...OUT, sky: 'storm', tint: [0.85, 0.95, 1.1], power: 0.8, sun: 0xc0cce0, minEl: 0.8, exp: 1.45, amb: 1.9, wet: 0.9, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 1.0, hemiC: 0xb0b8c8, fill: 0.22, weather: 'rain', wind: 1.6, dens: 0.006, fall: 0.01, room: 0.4, day: 0.2, lampK: 1, pane: [[0.35, 0.38, 0.44], [0.45, 0.48, 0.52]], night: 0.3 },
  storm: { ...OUT, sky: 'storm', tint: [0.7, 0.78, 1.0], gain: 0.6, power: 0.7, sun: 0xa0a8e0, minEl: 0.8, exp: 1.5, amb: 1.8, wet: 1, fogSun: 0, rays: 0, flare: 0, sat: 0.8, hemi: 1.0, hemiC: 0x8890b0, fill: 0.26, rim: 0.5, weather: 'rain', wind: 2.4, dens: 0.008, fall: 0.01, lightning: true, room: 0.3, day: 0.1, lampK: 1.1, pane: [[0.12, 0.14, 0.2], [0.2, 0.22, 0.28]], night: 0.7, glowK: 1.2 },
  snow: { ...OUT, sky: 'overcast', tint: [0.92, 0.98, 1.1], power: 1.1, sun: 0xd0dcff, minEl: 0.7, exp: 1.15, amb: 1.5, hemi: 0.7, hemiC: 0xc8d0e0, bounce: 0x9098a8, sat: 0.88, fogSun: 0, fog: 0x9aa4b4, fogK: 1.2, flare: 0, rays: 0, weather: 'snow', snow: 0.8, dens: 0.006, fall: 0.004, white: 0.4, room: 0.45, day: 0.3, pane: [[0.6, 0.65, 0.75], [0.8, 0.82, 0.88]], night: 0.2 },
  // windowless places
  dark: { ...OUT, sky: 'night', el: 0.8, power: 0.25, sun: 0x8090c0, exp: 1.6, amb: 1.0, hemi: 0.5, hemiC: 0x5060a0, disc: 0, glow: 0, fill: 0.25, rim: 0.6, flare: 0, rays: 0, dens: 0.004, room: 0.07, day: 0, lampK: 0.12, sat: 0.75, vig: 0.55, pane: [[0.01, 0.012, 0.03], [0.03, 0.035, 0.06]], night: 1, glowK: 0.25, face: 0.45, noSky: false },
  dim: { ...OUT, sky: 'day', power: 1.5, exp: 1.2, amb: 1, room: 0.22, day: 0.05, lampK: 0.6, sat: 0.9, vig: 0.5, pane: [[0.5, 0.3, 0.12], [0.7, 0.4, 0.15]], glowK: 0.6 },
  lit: { ...OUT, sky: 'day', power: 1.5, exp: 1.1, amb: 1, room: 0.6, day: 0.05, lampK: 1.1, vig: 0.4 },
};

export function lookFor(mood, L) {
  let k = LOOKS[mood] ? mood : 'day';
  if (k === 'day' && L.sunny) k = 'clear';
  if (k === 'dusk' && L.sunny) k = 'golden';
  const o = { ...LOOKS[k], ...(L.grade || {}), ...(L.grade?.[k] || {}), key: k };
  if (L.sealed) { o.noSky = true; o.noShadow = true; o.fog = 0x050505; o.dens = 0; o.ibl = 'works'; o.power = 0.2; o.weather = null; o.lightning = false; o.face = o.face ?? 0.5; }
  if (L.city && k === 'night') { o.ibl = 'city'; o.iblGain = 0.25; o.hemiC = 0x8078a0; o.bounce = 0x503828; o.fog = 0x1a1824; o.stars = 0.3; }
  if (L.grade?.over?.[k]) Object.assign(o, L.grade.over[k]);
  return o;
}
