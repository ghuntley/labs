// Lighting and grade presets.
const IN = { sky: 'grad', zen: 0x000000, hor: 0x000000, noSky: true, iblGain: 1.1, con: 1.08, vig: 0.38, lamps: 1.5, az: -0.8, el: 1.0, fall: 0, fogSun: 0, rays: 0, flare: 0, wind: 0.3 };
export const LOOKS = {
  day: { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 1.0, amb: 1.2, power: 3.2, fill: 0.14 },
  golden: { sky: 'golden', az: -2.1, dens: 0.0022, fall: 0.015, power: 3.2, sun: 0xffc890, fogSun: 0.7, rays: 0.7, exp: 1.05, amb: 1.3, minEl: 0.28, hemi: 0.5, fill: 0.16 },
  sunset: { sky: 'sunset', az: -1.9, dens: 0.003, fall: 0.015, power: 2.6, sun: 0xffa060, minEl: 0.14, fogSun: 0.6, fogK: 0.7, exp: 1.15, amb: 1.5, rays: 0.8, fill: 0.16 },
  dusk: { sky: 'dusk', az: -2.0, dens: 0.004, fall: 0.02, power: 1.3, sun: 0xff9070, exp: 1.5, amb: 2.2, stars: 0.5, hemi: 0.5, fill: 0.2 },
  night: { sky: 'night', az: -2.2, dens: 0.003, fall: 0.02, power: 1.8, sun: 0x90a8ff, exp: 1.7, amb: 2.6, stars: 1.5, hemi: 0.9, hemiC: 0x6070a0, fogK: 0.6, tint: [0.7, 0.8, 1.2], fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0.2, rays: 0.2, glowK: 1.2 },
  overcast: { sky: 'overcast', az: -2.2, dens: 0.004, fall: 0.015, power: 1.2, sun: 0xdde4ee, minEl: 0.7, exp: 1.15, amb: 1.5, fogSun: 0.1, rays: 0, flare: 0, sat: 0.9 },
  red: { sky: 'sunset', az: -1.8, tint: [1.25, 0.62, 0.5], dens: 0.005, power: 2.6, sun: 0xff7a50, minEl: 0.3, exp: 1.25, amb: 1.7, fog: 0x4a2018, shade: [0.95, 0.95, 1.1], hemi: 0.5, hemiC: 0x9088b0, fill: 0.18, weather: 'embers', war: 2, rim: 0.5, air: 0.0007 },
  hall: { ...IN, ibl: 'hall', amb: 0.9, az: -0.6, el: 0.9, power: 1.6, sun: 0xffe0b8, fog: 0x0c0a08, dens: 0.012, exp: 1.3, hemi: 0.5, hemiC: 0x908070, fill: 0.2, rim: 0.35, shadowR: 30 },
  warm: { ...IN, ibl: 'bar', iblGain: 1.3, iblTint: [0.85, 1.05, 1.5], amb: 1, power: 1.0, sun: 0xffc890, fog: 0x120a06, dens: 0.015, exp: 1.35, hemi: 0.6, hemiC: 0xc09060, fill: 0.22, rim: 0.4, shadowR: 18 },
  lab: { ...IN, ibl: 'lab', amb: 1.1, el: 1.1, power: 1.4, sun: 0xe8f0ff, fog: 0x101418, dens: 0.01, exp: 1.1, hemi: 0.6, hemiC: 0xb0c0d0, fill: 0.18, rim: 0.3, shadowR: 18 },
  works: { ...IN, ibl: 'works', amb: 0.9, power: 1.0, sun: 0xffd0a0, fog: 0x0c0c0e, dens: 0.02, exp: 1.4, hemi: 0.6, hemiC: 0x8090a0, fill: 0.22, rim: 0.45, shadowR: 22 },
  gloom: { ...IN, ibl: 'works', iblTint: [0.6, 0.7, 1.1], amb: 0.8, power: 0.9, sun: 0x90a8ff, fog: 0x05060c, dens: 0.02, exp: 1.6, hemi: 0.7, hemiC: 0x6070b0, fill: 0.26, rim: 0.7, shadowR: 26, bloom: 0.1 },
  alarm: { ...IN, ibl: 'works', iblTint: [1.2, 0.7, 0.65], amb: 0.9, power: 1.2, sun: 0xff8070, fog: 0x140808, dens: 0.016, exp: 1.5, hemi: 0.7, hemiC: 0xb08088, fill: 0.24, rim: 0.6, shadowR: 22 },
  space: { sky: 'space', az: -0.7, el: 0.35, power: 3.0, sun: 0xfff4e8, dens: 0, amb: 1.6, ibl: 'works', iblGain: 0.8, iblTint: [0.7, 0.8, 1.1], hemi: 0.35, hemiC: 0x8090c0, exp: 1.1, bloom: 0.09, streak: 0.8, flare: 0.8, rays: 0.3, shadowR: 30, fill: 0.2, rim: 0.5 },
  dream: { sky: 'grad', zen: 0x04060e, hor: 0x1c2a48, ground: 0x030408, stars: 1, glow: 0.4, az: -1.57, el: 0.35, power: 1.2, sun: 0xa0c0ff, fog: 0x141e36, dens: 0.014, fall: 0, fogSun: 0.3, fogSky: 400,
    ibl: 'works', iblTint: [0.6, 0.75, 1.2], amb: 1, hemi: 0.8, hemiC: 0x7088c0, exp: 1.5, fill: 0.28, rim: 0.7, weather: 'gossamer', rays: 0.4, flare: 0, bloom: 0.12 },
};
// Exposure trims measured place by place.
const TRIM = { medica: 0.85, teahouse: 0.75, vision: 0.9, cubiculum: 1.15, den: 1.3, imperial_alarm: 1.2, hangar_alarm: 1.15, cell: 1.25, oracle: 1.35, menagerie: 1.2, demiurge: 1.15, demiurge_dark: 1.2, arsenal: 1.15, hold: 1.25, brig: 1.1, bay: 1.1, observatory_dark: 1.1, delos: 0.9 };
export function resolveLook(b, id) {
  const L = typeof b === 'string' ? { ...LOOKS[b] } : { ...LOOKS[b.base || 'day'], ...b };
  if (TRIM[id]) L.exp = (L.exp ?? 1) * TRIM[id];
  return L;
}
