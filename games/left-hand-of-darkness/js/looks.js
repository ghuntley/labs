// Lighting, weather and grade for each mood named in the script.
const MOON = (az = -1.9, el = 0.32, r = 0.06) => [[az, el, r, [0.75, 0.36, 0.24], 0]];
const OUT = { az: -2.2, dens: 0.0009, fall: 0.004, fogSky: 3000, exp: 1, amb: 1.1, shadowR: 40, ground: [0.5, 0.52, 0.56] };
const IN = { sky: 'grad', noSky: true, noShadow: true, ibl: 'hearth', iblGain: 1, amb: 0.5, az: 0.8, el: 0.9, power: 0.5, sun: 0xffc890, fog: 0x0a0806, dens: 0.01, fall: 0, fogSun: 0, exp: 1.25, hemi: 0.35, hemiC: 0xa08060, bounce: 0x201810, fill: 0.16, rim: 0.3, rays: 0, flare: 0, bloom: 0.09, vig: 0.5, lightK: 1 };

export const LOOKS = {
  day: { ...OUT, sky: 'day', power: 3.2, exp: 0.85, fogK: 0.6, amb: 1.1 },
  clear: { ...OUT, sky: 'day', az: -2.0, el: 0.3, tint: [0.9, 0.97, 1.1], power: 3.4, sun: 0xfff2e0, exp: 0.72, fogK: 0.55, dens: 0.0005, amb: 1.0, shade: [0.9, 0.98, 1.12], snow: 0.8, frost: 0.25, cold: 0.08, weather: 'spindrift', hemi: 0.4, bounce: 0x8090a8 },
  summer: { ...OUT, sky: 'clear', power: 3.2, exp: 0.85, fogK: 0.7, dens: 0.0015, high: [1.06, 1, 0.94], ground: [0.3, 0.3, 0.28] },
  sunbreak: { ...OUT, sky: 'broken', az: -2.4, el: 0.7, power: 3.4, sun: 0xfff0d8, exp: 1.1, amb: 1.5, hemi: 0.5, dens: 0.0012, wet: 0.3, rays: 0.9, fogK: 1.3 },
  golden: { ...OUT, sky: 'golden', az: -2.0, minEl: 0.3, power: 3.2, sun: 0xffc088, exp: 1.15, amb: 1.7, hemi: 0.6, hemiC: 0xa0a8c0, fill: 0.18, dens: 0.0014, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92] },
  dawn: { ...OUT, sky: 'dawn', az: -1.9, minEl: 0.28, power: 2.6, sun: 0xffb890, exp: 1.25, amb: 1.9, hemi: 0.6, hemiC: 0x90a0c8, dens: 0.0016, fogSun: 0.6, rays: 0.7, snow: 0.6, fill: 0.16 },
  dusk: { ...OUT, sky: 'dusk', az: -2.0, power: 0.9, sun: 0x9aa8e0, exp: 1.4, amb: 1.9, stars: 0.7, hemi: 0.6, hemiC: 0x7080b0, fill: 0.22, rim: 0.4, dens: 0.002, bodies: MOON(-1.2, 0.22), phase: 0.35, glowK: 1.2 },
  night: { ...OUT, sky: 'night', az: -2.2, power: 0.6, sun: 0x90a8ff, exp: 1.3, amb: 1.6, stars: 1.4, hemi: 0.35, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0.1, dens: 0.003, bodies: MOON(), phase: 0.4, glowK: 1.3 },
  moon: { ...OUT, sky: 'night', az: -1.9, el: 0.4, power: 0.9, sun: 0xc0b0d0, exp: 1.4, amb: 1.8, stars: 1.6, hemi: 0.4, disc: 0, glow: 0, hemiC: 0x7070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0.2, dens: 0.002, bodies: MOON(-1.9, 0.3, 0.09), phase: 0.5, snow: 0.6 },
  rainnight: { ...OUT, sky: 'night', gain: 1.2, power: 0.35, sun: 0x8090c0, exp: 1.5, amb: 1.6, hemi: 0.4, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, wet: 1, weather: 'rain', wlight: 0.35, dens: 0.006, flare: 0, rays: 0, glowK: 1.4, bloom: 0.1 },
  overcast: { ...OUT, sky: 'overcast', power: 1.1, sun: 0xdde4ee, minEl: 0.7, exp: 1.15, amb: 1.5, fogSun: 0.05, fogK: 1.5, rays: 0, flare: 0, sat: 0.9, dens: 0.002 },
  mist: { ...OUT, sky: 'mist', power: 1.8, exp: 1.0, amb: 1.3, dens: 0.009, fall: 0.02, white: 0.6, fogSun: 0.3, rays: 0.6, sat: 0.85 },
  rain: { ...OUT, sky: 'storm', tint: [0.85, 0.95, 1.1], power: 0.8, sun: 0xc0cce0, minEl: 0.8, exp: 1.5, amb: 2, wet: 0.9, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 0.5, fill: 0.2, weather: 'rain', wind: 1.6, dens: 0.006, fall: 0.01 },
  storm: { ...OUT, sky: 'storm', tint: [0.75, 0.8, 1.0], gain: 0.75, power: 0.7, sun: 0xa0a8e0, minEl: 0.8, exp: 1.5, amb: 2.2, wet: 0.8, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 0.6, fill: 0.22, weather: 'rain', wind: 2.4, dens: 0.006, fall: 0.01 },
  snow: { ...OUT, sky: 'overcast', tint: [0.92, 0.98, 1.1], power: 1.0, sun: 0xd0dcff, minEl: 0.6, exp: 1.1, amb: 1.5, sat: 0.85, fogSun: 0, fog: 0x9aa4b4, fogK: 1.3, flare: 0, rays: 0, weather: 'snow', snow: 0.8, frost: 0.2, dens: 0.007, fall: 0.004, white: 0.5 },
  blizzard: { ...OUT, sky: 'storm', tint: [0.9, 0.97, 1.1], power: 0.6, sun: 0xd0dcff, minEl: 0.7, exp: 1.25, amb: 1.8, sat: 0.7, fogSun: 0, fog: 0xa8b2c0, fogK: 1.1, flare: 0, rays: 0, weather: 'blizzard', snow: 1, frost: 0.6, cold: 0.3, white: 0.8, dens: 0.035, fall: 0.002, wind: 3, hemi: 0.5 },
  unshadow: { ...OUT, sky: 'grad', hor: [0.78, 0.8, 0.83], zen: [0.74, 0.76, 0.8], ground: [0.78, 0.8, 0.83], power: 0.05, glow: 0, noShadow: true, exp: 1.05, amb: 1.3, fog: 0xe4e6ea, fogK: 1.0, fogSun: 0, dens: 0.02, fall: 0, fogMax: 1, white: 1, rays: 0, flare: 0, sat: 0.6, con: 0.95, hemi: 1.2, hemiC: 0xffffff, bounce: 0xd0d4dc, vig: 0.2 },
  white: { ...OUT, sky: 'grad', hor: [1.3, 1.32, 1.38], zen: [0.7, 0.85, 1.1], ground: [1, 1, 1.05], el: 0.6, power: 2.2, glow: 0.6, sun: 0xffffff, exp: 0.95, amb: 1.2, fog: 0xf0f4ff, fogK: 1.4, dens: 0.006, fall: 0.01, sat: 0.5, bloom: 0.12, leaf: 0xffffff, snow: 1.6, weather: 'motes', hemi: 0.8, bounce: 0xffffff },
  blaze: { ...OUT, sky: 'night', tint: [1.6, 0.8, 0.6], gain: 1.2, power: 0.5, sun: 0xff7040, exp: 1.5, amb: 1.5, hemi: 0.5, disc: 0, glow: 0, hemiC: 0xc06030, fill: 0.25, rim: 0.7, fog: 0x2a120a, dens: 0.008, fall: 0.02, weather: 'embers', bodies: MOON(-1.3, 0.4), phase: 0.25, flare: 0, rays: 0, bloom: 0.1 },
  eruption: { ...OUT, sky: 'storm', tint: [1.0, 0.85, 0.8], gain: 0.6, az: -2.3, el: 0.35, power: 1.8, sun: 0xff9060, exp: 1.4, amb: 1.8, hemi: 0.5, hemiC: 0x807878, fog: 0x4a4040, fogK: 0.9, dens: 0.0016, fall: 0.003, weather: 'ash', snow: 0.35, frost: 0.3, fill: 0.2, rim: 0.5, flare: 0, rays: 0.2, shade: [0.95, 0.95, 1.1], high: [1.1, 0.98, 0.9] },
  ash: { ...OUT, sky: 'storm', tint: [1.0, 0.85, 0.8], gain: 0.55, power: 0.9, sun: 0xd0a090, minEl: 0.6, exp: 1.6, amb: 2.2, hemi: 0.7, hemiC: 0x908080, fog: 0x4a4244, dens: 0.008, fall: 0.01, weather: 'ash', snow: 0.3, fill: 0.22, rim: 0.4, flare: 0, rays: 0, sat: 0.8 },
  seeing: { sky: 'seeing', hor: [0.9, 0.55, 0.25], zen: [0.06, 0.1, 0.3], stars: 1.5, power: 2, sun: 0xfff0d0, el: 0.8, dens: 0, amb: 1.5, exp: 1.0, bloom: 0.14, hemi: 1, bounce: 0xffe0b0, noShadow: true, weather: 'stars', rays: 0, flare: 0, fill: 0.3, rim: 0.8 },
  // interiors
  fire: { ...IN },
  ash_: { ...IN, bake: 0.8, iblTint: [0.8, 0.85, 1], sun: 0xa0b0d0, hemiC: 0x707888, sat: 0.8, exp: 1.5 },
  dawnin: { ...IN, ibl: 'hall', sun: 0xc8d0ff, hemiC: 0x9098b0, power: 0.7, exp: 1.5, bake: 1.2 },
  dayin: { ...IN, ibl: 'hall', sun: 0xfff0e0, hemiC: 0xc0c0c8, power: 0.9, amb: 0.8, exp: 1.3 },
  lamp: { ...IN, sun: 0xffd8b0, power: 0.7, exp: 1.2 },
  bright: { ...IN, ibl: 'hall', sun: 0xfff4e8, hemiC: 0xd0d0d0, power: 1.0, amb: 0.9, exp: 1.05, vig: 0.35, dens: 0.004 },
  clinic: { ...IN, ibl: 'works', sun: 0xe8f0ff, hemiC: 0xb0c0c8, power: 0.9, amb: 0.8, exp: 1.1, sat: 0.85, shade: [0.95, 1.02, 1.04] },
  harsh: { ...IN, ibl: 'works', sun: 0xf0f8ff, hemiC: 0xa0b0c0, power: 1.1, exp: 1.1, sat: 0.75, con: 1.12 },
  works: { ...IN, ibl: 'works', sun: 0xe0e8f0, hemiC: 0x90a0b0, power: 0.8, exp: 1.3, dens: 0.02, sat: 0.85 },
  dim: { ...IN, ibl: 'works', sun: 0xb0b8c8, hemiC: 0x808898, power: 0.5, exp: 1.6, sat: 0.75 },
  dark: { ...IN, ibl: 'works', iblTint: [0.6, 0.7, 1], sun: 0x8090c0, hemiC: 0x5060a0, power: 0.7, amb: 0.5, exp: 2.2, bake: 2.2, fill: 0.2, rim: 0.3, sat: 0.7, vig: 0.6, lightK: 2 },
  moonhall: { ...IN, ibl: 'hall', iblTint: [0.6, 0.7, 1.1], sun: 0x90a8ff, hemiC: 0x6070a0, power: 0.7, exp: 1.7, fill: 0.2, rim: 0.5, dens: 0.02, weather: 'motes' },
  stove: { ...IN, sun: 0xffc090, hemiC: 0xc09878, power: 0.5, exp: 1.6, bake: 1.7, dens: 0, lightK: 1.6, rim: 0.4, sat: 0.9, face: 0.8 },
  ember: { ...IN, sun: 0xff8040, hemiC: 0x605080, power: 0.15, amb: 0.15, bake: 0.5, exp: 1.6, dens: 0, lightK: 0.6, hemi: 0.2, fill: 0.1, rim: 0.3, vig: 0.6, face: 0.4 },
};

export function lookFor(mood, L) {
  let k = mood;
  if (L.indoor) { if (k === 'ash') k = 'ash_'; else if (k === 'day') k = 'dayin'; if (!LOOKS[k]?.noSky) k = 'fire'; }
  else if (!LOOKS[k] || LOOKS[k].noSky) k = 'overcast';
  const o = { ...LOOKS[k], ...(L.grade || {}), key: k };
  // light facades from the side the camera usually stands on
  if (!L.indoor && !L.course && L.grade?.az === undefined && ['day', 'summer', 'sunbreak', 'golden', 'dawn', 'clear'].includes(k)) o.az = 2.5;
  if (!L.indoor && !L.course && ['summer', 'day'].includes(k)) o.az = 2.0;
  if (L.snowy && o.snow === undefined) o.snow = 0.7;
  if (L.snowy && ['night', 'moon', 'rainnight', 'blaze'].includes(k)) { o.exp *= 0.55; o.power *= 0.6; o.amb *= 0.6; o.shade = [0.85, 0.95, 1.2]; }
  if (L.snowy && k === 'dusk') { o.exp *= 0.85; o.power *= 0.8; }
  if (L.wood) { o.volK = 1.8; o.minEl = 0.85; o.hemi = (o.hemi ?? 0.3) + 1.1; o.hemiC ??= 0xb0c0d0; o.exp *= 1.3; o.fill = 0.25; o.amb *= 1.4; }
  if (!L.indoor && !L.snowy && !o.snow) o.moss = L.green ? 1 : 0.5;
  if (!L.indoor) o.albedo = L.snowy ? [0.8, 0.85, 0.95] : L.green ? [0.3, 0.3, 0.18] : [0.35, 0.32, 0.3];
  if (L.green) { o.snow = 0; o.frost = 0; o.cold = 0; if (o.weather === 'spindrift') o.weather = null; o.ground = [0.25, 0.25, 0.2]; o.bounce = 0x302820;
    // bare earth and turf return far less light than snow
    if (['overcast', 'mist', 'rain', 'storm'].includes(k)) { o.exp *= 1.2; o.amb *= 1.25; o.hemi = (o.hemi ?? 0.3) + 0.5; o.hemiC ??= 0xc0c8d4; o.bounce = 0x504838; }
    else if (['night', 'moon', 'rainnight', 'dusk'].includes(k)) { o.exp *= 1.15; o.hemi = (o.hemi ?? 0.3) + 0.25; } }
  return o;
}
