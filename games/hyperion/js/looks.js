// Lighting and grade presets.
const LAPIS = [0.82, 0.95, 1.25];
export const LOOKS = {
  day: { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.9, amb: 1.1, power: 3.2 },
  lapis: { sky: 'clouds', az: -2.2, tint: LAPIS, dens: 0.0016, fall: 0.012, power: 3, sun: 0xfff0dc, bodies: [[-1.1, 0.32, 0.05, 0xd8d0c0, 0], [-1.9, 0.5, 0.025, 0xc0c8d8, 0]], high: [1.03, 1, 0.98] },
  golden: { sky: 'golden', az: -2.1, dens: 0.0022, fall: 0.015, power: 3.2, sun: 0xffc890, fogSun: 0.7, rays: 0.7, exp: 1.05, amb: 1.2 },
  sunset: { sky: 'sunset', az: -1.9, dens: 0.003, fall: 0.015, power: 2.6, sun: 0xffa060, minEl: 0.14, fogSun: 0.6, fogK: 0.7, exp: 1.15, amb: 1.5, rays: 0.8 },
  clear: { sky: 'clear', az: -2.0, dens: 0.0018, fall: 0.012, power: 3, sun: 0xffb070, fogK: 0.55, fogSun: 0.5, exp: 1.0, amb: 1.4 },
  dusk: { sky: 'dusk', az: -2.0, dens: 0.004, fall: 0.02, power: 1.3, sun: 0xff9070, exp: 1.5, amb: 2.2, stars: 0.5, hemi: 0.5, fill: 0.2 },
  predawn: { sky: 'dusk', az: -1.7, tint: [0.7, 0.85, 1.3], dens: 0.004, fall: 0.02, power: 1.2, sun: 0xa0b0ff, exp: 1.6, amb: 2.4, stars: 1.2, hemi: 0.6, fill: 0.22 },
  night: { sky: 'night', az: -2.2, dens: 0.004, fall: 0.02, power: 1.1, sun: 0x90a8ff, exp: 1.7, amb: 3, stars: 1.5, hemi: 0.8, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0.2, rays: 0.2, glowK: 1.2 },
  overcast: { sky: 'overcast', az: -2.2, dens: 0.004, fall: 0.015, power: 1.2, sun: 0xdde4ee, minEl: 0.7, exp: 1.15, amb: 1.5, fogSun: 0.1, rays: 0, flare: 0, sat: 0.9 },
  rain: { sky: 'storm', az: -2.2, tint: [0.85, 0.95, 1.1], dens: 0.009, fall: 0.02, power: 0.9, sun: 0xc0cce0, minEl: 0.8, exp: 1.5, amb: 2, wet: 0.8, fogSun: 0, rays: 0, flare: 0, sat: 0.85, hemi: 0.5, fill: 0.2, weather: 'rain', wind: 1.6 },
  storm: { sky: 'storm', az: -2.2, tint: [0.7, 0.72, 1.0], gain: 0.7, dens: 0.008, fall: 0.02, power: 0.8, sun: 0xa0a8e0, minEl: 0.8, exp: 1.6, amb: 2.4, wet: 0.7, fogSun: 0, rays: 0, flare: 0, sat: 0.9, hemi: 0.6, fill: 0.22, weather: 'storm', wind: 2.2 },
  autumn: { sky: 'golden', az: -2.3, dens: 0.0025, power: 3, sun: 0xffb880, leaf: 0xffa050, exp: 1.05, amb: 1.2, bodies: [[-1.5, 0.12, 0.07, 0xff5020, 2]], high: [1.08, 1, 0.9] },
  red: { sky: 'sunset', az: -1.8, tint: [1.4, 0.45, 0.35], dens: 0.006, power: 2.4, sun: 0xff5030, exp: 1.2, amb: 1.6, fog: 0x501008, shade: [1.1, 0.9, 0.9], weather: 'embers', war: 2 },
  winter: { sky: 'overcast', az: -2.2, tint: [0.9, 1, 1.15], dens: 0.003, power: 1.4, sun: 0xd0dcff, minEl: 0.5, exp: 1.1, amb: 1.5, sat: 0.75, fogSun: 0.1, flare: 0, rays: 0.2, weather: 'dust' },
  dawn: { sky: 'clear', az: -1.2, tint: [0.95, 0.95, 1.15], dens: 0.004, power: 2.4, sun: 0xffc0a0, fogK: 0.5, exp: 1.1, amb: 1.5 },
  // interiors
  hall: { sky: 'grad', zen: 0x000000, hor: 0x000000, noSky: true, ibl: 'hall', iblGain: 1.2, amb: 0.9, az: -0.6, el: 0.9, power: 1.6, sun: 0xffe0b8, fog: 0x0c0a08, dens: 0.012, fall: 0, fogSun: 0, exp: 1.3, hemi: 0.5, hemiC: 0x908070, fill: 0.2, rim: 0.35, rays: 0, flare: 0, shadowR: 30 },
  warm: { sky: 'grad', noSky: true, ibl: 'bar', iblGain: 1.3, amb: 1, az: -0.8, el: 1.0, power: 1.0, sun: 0xffc890, fog: 0x120a06, dens: 0.015, fall: 0, fogSun: 0, exp: 1.35, hemi: 0.6, hemiC: 0xc09060, fill: 0.22, rim: 0.4, rays: 0, flare: 0, shadowR: 18 },
  lab: { sky: 'grad', noSky: true, ibl: 'lab', iblGain: 1.2, amb: 1.1, az: -0.8, el: 1.1, power: 1.4, sun: 0xe8f0ff, fog: 0x101418, dens: 0.01, fall: 0, fogSun: 0, exp: 1.1, hemi: 0.6, hemiC: 0xb0c0d0, fill: 0.18, rim: 0.3, rays: 0, flare: 0, shadowR: 18 },
  works: { sky: 'grad', noSky: true, ibl: 'works', iblGain: 1.2, amb: 0.9, az: -0.8, el: 1.0, power: 1.0, sun: 0xffd0a0, fog: 0x0c0c0e, dens: 0.02, fall: 0, fogSun: 0, exp: 1.4, hemi: 0.6, hemiC: 0x8090a0, fill: 0.22, rim: 0.45, rays: 0, flare: 0, shadowR: 22 },
  space: { sky: 'space', az: -0.7, el: 0.35, power: 3.4, sun: 0xfff4e8, fog: 0x0a0c18, dens: 0.00012, fall: 0, fogMax: 0.3, fogStart: 150, fogSky: 0, fogSun: 0, amb: 1.6, ibl: 'works', iblGain: 0.8, iblTint: [0.7, 0.8, 1.1], hemi: 0.25, hemiC: 0x8090c0, exp: 1.1, bloom: 0.09, streak: 0.8, flare: 0.8, rays: 0.3, shadowR: 60, fill: 0.15, rim: 0.4 },
};
const MOODS = { dusk: 'dusk', overcast: 'overcast', red: 'red', night: 'night', autumn: 'autumn', rain: 'rain', storm: 'storm', dawn: 'dawn', winter: 'winter', predawn: 'predawn' };

export function resolveLook(base, o = {}) {
  let L = typeof base === 'string' ? { ...LOOKS[base] } : { ...LOOKS[base.base || 'day'], ...base };
  const indoor = L.noSky || L.keep;
  if (o.mood && MOODS[o.mood] && !indoor) {
    const keep = {}; for (const k of ['bodies', 'az', 'shadowR', 'leaf']) if (L[k] !== undefined && !(k === 'leaf' && o.mood === 'autumn')) keep[k] = L[k];
    L = { ...LOOKS[MOODS[o.mood]], ...keep };
    if (base.dens && L.dens) L.dens = Math.max(L.dens, 0) * (base.densK || 1);
  }
  if (o.skywar) L.war = o.skywar;
  return L;
}
