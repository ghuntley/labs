// Lighting, weather and grade for each mood named in the script.
import { themeOf } from './clutter.js';

const MOON = (az = -1.9, el = 0.32, r = 0.05) => [[az, el, r, [0.8, 0.8, 0.85], 0]];
const OUT = { az: -2.2, dens: 0.0009, fall: 0.004, fogSky: 3000, exp: 1, amb: 1.1, shadowR: 40, ground: [0.25, 0.24, 0.2], bounce: 0x302820, phase: 0.35, vol: 0.5, volG: 0.6 };
const IN = { sky: 'grad', noSky: true, noShadow: true, ibl: 'hearth', iblGain: 1, amb: 0.5, az: 0.8, el: 0.9, power: 0.5, sun: 0xffc890, fog: 0x0a0806, dens: 0.01, fall: 0, fogSun: 0, exp: 1.25, bake: 1.12, hemi: 0.35, hemiC: 0xa08060, bounce: 0x201810, fill: 0.16, rim: 0.3, rays: 0, flare: 0, bloom: 0.09, vig: 0.5, lightK: 1 };

export const LOOKS = {
  summer: { ...OUT, sky: 'clear', power: 3.2, exp: 0.85, fogK: 0.7, dens: 0.0012, high: [1.06, 1, 0.94], sat: 1.08, glowK: 0.3, vol: 0.35 },
  golden: { ...OUT, sky: 'golden', az: -2.0, minEl: 0.3, power: 3.2, sun: 0xffc088, exp: 1.15, amb: 1.7, hemi: 0.6, hemiC: 0xa0a8c0, fill: 0.18, dens: 0.0014, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92], glowK: 0.4, vol: 1, volG: 0.7 },
  dawn: { ...OUT, sky: 'dawn', az: -1.9, minEl: 0.28, power: 2.6, sun: 0xffb890, exp: 1.25, amb: 1.9, hemi: 0.6, hemiC: 0x90a0c8, dens: 0.0016, fogSun: 0.6, rays: 0.7, fill: 0.16, glowK: 0.4, vol: 1.1, volG: 0.65 },
  dusk: { ...OUT, sky: 'dusk', az: -2.0, power: 0.9, sun: 0x9aa8e0, exp: 1.55, amb: 1.9, stars: 0.7, hemi: 0.85, hemiC: 0x7080b0, fill: 0.22, rim: 0.4, dens: 0.002, bodies: MOON(-1.2, 0.22, 0.025), glowK: 0.8, vol: 0.6 },
  night: { ...OUT, sky: 'night', az: -2.2, power: 0.7, sun: 0x90a8ff, exp: 1.5, amb: 1.7, stars: 1.4, hemi: 0.6, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0.1, dens: 0.003, bodies: MOON(-1.9, 0.32, 0.03), phase: 0.4, glowK: 1.3, vol: 0.6 },
  evening: { ...OUT, sky: 'sunset', az: -2.0, minEl: 0.25, power: 1.8, sun: 0xffa060, exp: 1.4, amb: 1.8, stars: 0.5, hemi: 0.8, hemiC: 0x8090c0, fill: 0.22, rim: 0.5, dens: 0.0015, glowK: 1.4, lightK: 1.6, bloom: 0.1, vol: 0.9, volG: 0.7 },
  overcast: { ...OUT, sky: 'overcast', power: 1.1, sun: 0xdde4ee, minEl: 0.7, exp: 1.35, amb: 1.85, hemi: 0.8, hemiC: 0xc0c8d4, bounce: 0x504838, fogSun: 0.05, fogK: 1.5, rays: 0, flare: 0, sat: 0.9, dens: 0.002, glowK: 0.25, vol: 0.3, volG: 0.3 },
  rain: { ...OUT, sky: 'storm', tint: [0.85, 0.95, 1.1], power: 0.8, sun: 0xc0cce0, minEl: 0.8, exp: 1.5, amb: 2.0, wet: 0.6, face: 0.25, rim: 0.15, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 1, bounce: 0x504838, fill: 0.2, weather: 'rain', wlight: 0.8, wind: 1.6, dens: 0.006, fall: 0.01, glowK: 0.18, vol: 0.4, volG: 0.3 },
  snow: { ...OUT, sky: 'overcast', tint: [0.92, 0.98, 1.1], power: 1.0, sun: 0xd0dcff, minEl: 0.6, exp: 1.1, amb: 1.5, sat: 0.85, fogSun: 0, fog: 0x9aa4b4, fogK: 1.3, flare: 0, rays: 0, weather: 'snow', snow: 0.8, frost: 0.2, dens: 0.007, fall: 0.004, white: 0.5, glowK: 0.5, ground: [0.5, 0.52, 0.56], bounce: 0x8090a8, vol: 0.4, volG: 0.3 },
  // the front at night
  front: { ...OUT, sky: 'storm', tint: [0.5, 0.6, 0.9], gain: 0.35, power: 0.8, sun: 0x90a8e0, minEl: 0.6, exp: 1.9, amb: 2.4, hemi: 0.9, hemiC: 0x7080a8, bounce: 0x302820, fill: 0.18, rim: 0.35, stars: 0.6, disc: 0, glow: 0, fog: 0x1c2028, fogSun: 0, rays: 0, flare: 0, sat: 0.8, dens: 0.006, fall: 0.01, wet: 0.1, weather: 'ash', vol: 0.8, volG: 0.4 },
  void: { sky: 'seeing', hor: [0.32, 0.34, 0.4], zen: [0.03, 0.035, 0.05], stars: 0.8, power: 1.6, sun: 0xd0d8ff, el: 0.8, dens: 0, amb: 1.5, exp: 1.1, bloom: 0.12, hemi: 1, bounce: 0x808890, noShadow: true, weather: 'stars', rays: 0, flare: 0, fill: 0.3, rim: 0.8, sat: 0.6, age: 0 },
  space: { sky: 'space', az: 0.6, el: 0.45, power: 3.4, sun: 0xfff4e8, hor: [0.08, 0.1, 0.16], zen: [0.06, 0.08, 0.14], dens: 0, fogSun: 0, amb: 3, exp: 1.2, hemi: 1.1, hemiC: 0x8098c8, bounce: 0x403040, bloom: 0.1, rays: 0.3, flare: 0.5, weather: 'dust', shadowR: 30, streak: 0.3, vol: 0, age: 0.3 },
  // interiors
  dayin: { ...IN, ibl: 'hall', sun: 0xfff0e0, hemiC: 0xc0c0c8, power: 0.9, amb: 0.8, exp: 1.3 },
  lamp: { ...IN, sun: 0xffd8b0, power: 0.7, exp: 1.25 },
  bright: { ...IN, ibl: 'lab', sun: 0xfff4e8, hemiC: 0xd0d0d0, power: 1.0, amb: 0.9, exp: 1.15, vig: 0.35, dens: 0.004 },
  clinic: { ...IN, ibl: 'lab', sun: 0xe8f0ff, hemiC: 0xb0c0c8, power: 0.9, amb: 0.8, exp: 1.15, sat: 0.9, shade: [0.95, 1.02, 1.04] },
  works: { ...IN, ibl: 'works', sun: 0xd0e0ff, hemiC: 0x90a0c0, power: 0.8, exp: 1.35, dens: 0.01 },
};

export function lookFor(mood, L) {
  let k = mood;
  if (L.course?.C.space) k = 'space';
  else if (L.indoor) { if (!LOOKS[k]?.noSky) k = 'lamp'; }
  else if (k === 'night' && (L.id === 'trench' || L.id === 'noman')) k = 'front';
  else if (!LOOKS[k] || LOOKS[k].noSky) k = LOOKS[k] ? 'evening' : 'overcast';
  const T = themeOf(L), g = L.ground;
  // how worn the place is, and the colour of the ground that throws light back up
  const place = T ? { age: T.age, moss: T.moss, dust: T.dust } : {};
  if (g && !L.air) { const under = g.mask && g.mask(L.cx || 0, L.cz || 0) > 0.5; place.soil = under ? [g.b || g.a, g.tintB] : [g.a, g.tintA]; }
  if (L.indoor) place.soil = ['boards'];
  const o = { ...LOOKS[k], ...place, ...(L.grade || {}), key: k };
  if (o.noSky) delete o.bodies;
  // light facades from the side the camera usually stands on
  if (!L.indoor && !L.course && L.grade?.az === undefined) { if (['golden', 'dawn'].includes(k)) o.az = 2.5; if (k === 'summer') o.az = 2.0; }
  if (L.air && !L.void) { o.glowK = 0.7; o.vol = 0; o.dens = 0.0005; o.shadowR = 20; o.weather = 'dust'; }
  if (L.snowy && o.snow === undefined) o.snow = 0.7;
  return o;
}
