// Lighting, weather and grade for each mood named in the script.
// Phobos and Deimos hang over every Martian night.
const MOONS = (az = -1.9, el = 0.32) => [[az, el, 0.045, [0.8, 0.72, 0.66], 0], [az + 0.35, el + 0.14, 0.022, [0.7, 0.68, 0.7], 0]];
const OUT = { az: -2.2, dens: 0.0009, fall: 0.004, fogSky: 3000, exp: 1, amb: 1.1, shadowR: 40, ground: [0.3, 0.28, 0.24] };
const IN = { sky: 'grad', noSky: true, noShadow: true, ibl: 'hearth', iblGain: 1, amb: 0.5, az: 0.8, el: 0.9, power: 0.5, sun: 0xffc890, fog: 0x0a0806, dens: 0.01, fall: 0, fogSun: 0, exp: 1.25, hemi: 0.35, hemiC: 0xa08060, bounce: 0x201810, fill: 0.16, rim: 0.3, rays: 0, flare: 0, bloom: 0.09, vig: 0.5, lightK: 1 };
// Caverns are lit live, by lamps and one broad source overhead.
const UNDER = { ...IN, noShadow: false, ibl: 'works', iblTint: [1.1, 0.95, 0.85], az: 0.9, el: 1.0, power: 1.6, amb: 1.2, sun: 0xffc890, fog: 0x1c1410, dens: 0.008, hemi: 1.2, hemiC: 0xc8a890, bounce: 0x40302a, exp: 1.4, sat: 0.9, shadowR: 40, fill: 0.2, rim: 0.5, bloom: 0.1, weather: 'motes', lightK: 1.2 };

export const LOOKS = {
  day: { ...OUT, sky: 'clear', power: 3.2, exp: 0.95, amb: 1.3, hemi: 0.6, hemiC: 0xb8c4d8, fogK: 0.7, dens: 0.0012, high: [1.05, 1, 0.95] },
  golden: { ...OUT, sky: 'golden', az: -2.0, minEl: 0.3, power: 3.2, sun: 0xffc088, exp: 1.15, amb: 1.7, hemi: 0.6, hemiC: 0xa0a8c0, fill: 0.18, dens: 0.0014, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92] },
  dawn: { ...OUT, sky: 'dawn', az: -1.9, minEl: 0.28, power: 2.6, sun: 0xffb890, exp: 1.25, amb: 1.9, hemi: 0.6, hemiC: 0x90a0c8, dens: 0.0016, fogSun: 0.6, rays: 0.7, fill: 0.16 },
  dusk: { ...OUT, sky: 'dusk', az: -2.0, power: 0.9, sun: 0x9aa8e0, exp: 1.4, amb: 1.9, stars: 0.7, hemi: 0.6, hemiC: 0x7080b0, fill: 0.22, rim: 0.4, dens: 0.002, bodies: MOONS(-1.2, 0.22), phase: 0.35, glowK: 1.2 },
  night: { ...OUT, sky: 'night', az: -2.2, power: 0.6, sun: 0x90a8ff, exp: 1.3, amb: 1.6, stars: 1.4, hemi: 0.35, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0.1, dens: 0.003, bodies: MOONS(), phase: 0.4, glowK: 1.3 },
  campfire: { ...OUT, sky: 'night', az: -2.2, power: 0.5, sun: 0x8098e0, exp: 1.4, amb: 1.5, stars: 1.4, hemi: 0.4, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0, dens: 0.004, bodies: MOONS(), phase: 0.4, glowK: 1.3, lightK: 1.6, bloom: 0.08 },
  overcast: { ...OUT, sky: 'overcast', power: 1.1, sun: 0xdde4ee, minEl: 0.7, exp: 1.15, amb: 1.5, fogSun: 0.05, fogK: 1.5, rays: 0, flare: 0, sat: 0.9, dens: 0.002 },
  mist: { ...OUT, sky: 'mist', power: 1.8, exp: 1.0, amb: 1.3, dens: 0.008, fall: 0.02, white: 0.5, fogSun: 0.3, rays: 0.6, sat: 0.88 },
  storm: { ...OUT, sky: 'storm', tint: [0.75, 0.8, 1.0], gain: 0.75, power: 0.7, sun: 0xa0a8e0, minEl: 0.8, exp: 1.5, amb: 2.2, wet: 0.8, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 0.6, fill: 0.22, weather: 'rain', wind: 2.4, dens: 0.006, fall: 0.01, lightning: 1 },
  snow: { ...OUT, sky: 'overcast', tint: [0.92, 0.98, 1.1], power: 1.0, sun: 0xd0dcff, minEl: 0.6, exp: 1.1, amb: 1.5, sat: 0.85, fogSun: 0, fog: 0x9aa4b4, fogK: 1.3, flare: 0, rays: 0, weather: 'snow', snow: 0.8, frost: 0.2, dens: 0.007, fall: 0.004, white: 0.5 },
  // interiors
  fire: { ...IN },
  dawnin: { ...IN, ibl: 'hall', sun: 0xc8d0ff, hemiC: 0x9098b0, power: 0.7, exp: 1.5, bake: 1.2 },
  dayin: { ...IN, ibl: 'hall', sun: 0xfff0e0, hemiC: 0xc0c0c8, power: 0.9, amb: 0.8, exp: 1.3 },
  lamp: { ...IN, sun: 0xffd8b0, power: 0.7, exp: 1.2 },
  bright: { ...IN, ibl: 'hall', sun: 0xfff4e8, hemiC: 0xd0d0d0, power: 1.0, amb: 0.9, exp: 0.9, bake: 0.85, vig: 0.35, dens: 0.004 },
  clinic: { ...IN, ibl: 'works', sun: 0xe8f0ff, hemiC: 0xb0c0c8, power: 0.9, amb: 0.8, exp: 1.1, sat: 0.85, shade: [0.95, 1.02, 1.04] },
  harsh: { ...IN, ibl: 'works', sun: 0xf0f8ff, hemiC: 0xa0b0c0, power: 1.1, exp: 1.1, sat: 0.75, con: 1.12 },
  works: { ...IN, ibl: 'works', sun: 0xe0e8f0, hemiC: 0x90a0b0, power: 0.8, exp: 1.3, dens: 0.02, sat: 0.85 },
  dim: { ...IN, ibl: 'works', sun: 0xb0b8c8, hemiC: 0x808898, power: 0.5, exp: 1.6, sat: 0.75 },
  dark: { ...IN, ibl: 'works', iblTint: [0.6, 0.7, 1], sun: 0x8090c0, hemiC: 0x5060a0, power: 0.7, amb: 0.5, exp: 2.2, bake: 2.2, fill: 0.2, rim: 0.3, sat: 0.7, vig: 0.6, lightK: 2 },
  mine: { ...IN, ibl: 'works', iblTint: [1.1, 0.95, 0.85], sun: 0xffc090, hemiC: 0xc0a088, power: 0.8, exp: 1.3, bake: 0.7, fog: 0x1a100c, dens: 0.02, rim: 0.5, weather: 'embers', lightK: 0.8, sat: 0.6 },
  club: { ...IN, ibl: 'hearth', iblTint: [1.1, 0.6, 1.2], sun: 0xff80c0, hemiC: 0x8050a0, power: 0.7, exp: 1.6, bake: 1.5, fog: 0x14081a, dens: 0.03, rim: 0.7, bloom: 0.12, lightK: 1.6 },
  // caverns
  u_cave: { ...UNDER },
  u_mine: { ...UNDER, sun: 0xffb080, fog: 0x2a1a12, dens: 0.006, hemiC: 0xc8a088, power: 1.6, weather: 'embers', exp: 1.4, el: 0.5 },
  u_works: { ...UNDER, iblTint: [1, 1, 1.05], sun: 0xffe0c0, fog: 0x1a1816, hemiC: 0xb0a8a0, hemi: 1.4, power: 1.8, bounce: 0x302820, sat: 0.9 },
  u_dim: { ...UNDER, iblTint: [0.8, 0.9, 1.1], sun: 0xa0b0d0, fog: 0x10141c, dens: 0.015, hemiC: 0x8090b0, hemi: 1.6, bounce: 0x202028, power: 1.3, exp: 1.8, sat: 0.8 },
  u_harsh: { ...UNDER, iblTint: [1, 1, 1.1], sun: 0xf0f8ff, fog: 0x10141a, dens: 0.015, hemiC: 0xa0b0c0, bounce: 0x303038, power: 1.6, exp: 1.3, sat: 0.75, con: 1.12, weather: null },
  u_dark: { ...UNDER, fog: 0x0c0604, dens: 0.014, power: 1.0, exp: 1.6, weather: null },
};

export function lookFor(mood, L) {
  let k = mood;
  if (L.indoor) { if (k === 'day') k = 'dayin'; if (!LOOKS[k]?.noSky) k = 'fire'; }
  else if (L.under) { k = 'u_' + k; if (!LOOKS[k]) k = 'u_cave'; }
  else {
    k = { fire: 'campfire', lamp: 'night', dawnin: 'dawn', bright: 'day' }[k] || k;
    if (!LOOKS[k] || LOOKS[k].noSky) k = 'overcast';
  }
  const o = { ...LOOKS[k], ...(L.grade || {}), key: k };
  if (L.indoor || L.under) return o;
  // light facades from the side the camera usually stands on
  if (!L.course && L.grade?.az === undefined && ['day', 'golden', 'dawn'].includes(k)) o.az = k === 'day' ? 2.0 : 2.5;
  if (L.snowy) {
    if (o.snow === undefined) o.snow = 0.7;
    o.ground = [0.5, 0.52, 0.56]; o.bounce = 0x8090a8;
    if (['night', 'campfire'].includes(k)) { o.exp *= 0.75; o.power *= 0.8; o.amb *= 0.8; o.shade = [0.85, 0.95, 1.2]; }
    if (k === 'dusk') { o.exp *= 0.85; o.power *= 0.8; }
    if (k === 'storm') { o.weather = 'blizzard'; o.wet = 0; o.dens = Math.max(o.dens, L.air ? 0 : 0.01); }
  }
  if (L.wood) { o.minEl = 0.85; o.hemi = (o.hemi ?? 0.3) + 0.5; o.hemiC ??= 0xb0c0d0; o.exp *= k === 'mist' ? 0.9 : 1.15; o.fill = 0.25; o.amb *= k === 'mist' ? 1 : 1.2; if (k === 'mist') { o.dens = 0.005; o.fogK = 0.7; o.white = 0.3; } }
  if (L.green && !L.grade?.sky) {
    o.bounce = 0x3a3020;
    // bare earth and turf return far less light than snow
    if (['overcast', 'mist', 'storm'].includes(k)) { o.exp *= 1.2; o.amb *= 1.25; o.hemi = (o.hemi ?? 0.3) + 0.5; o.hemiC ??= 0xc0c8d4; o.bounce = 0x504838; }
    else if (['night', 'dusk', 'campfire'].includes(k)) { o.exp *= 1.3; o.hemi = (o.hemi ?? 0.3) + 0.6; o.power *= 1.5; }
  }
  if (L.walled) { o.minEl = Math.max(o.minEl || 0, 1.0); o.hemi = (o.hemi ?? 0.3) + 0.4; o.exp *= 1.1; }
  if (L.green && L.ground?.a === 'mud' && k === 'night') { o.exp *= 1.3; o.hemi += 0.8; o.power *= 1.5; }
  if (L.course?.axis === 'up') { o.exp = 1.35; o.power = 1.2; o.amb = 1.4; o.hemi = 0.7; o.hemiC = 0x8090c0; o.az = 1.2; o.minEl = 0.6; o.fill = 0.12; o.face = 0.25; o.rim = 0.3; o.lightK = 1.5; o.shade = [0.95, 1, 1.1]; }
  return o;
}
