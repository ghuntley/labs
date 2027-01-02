// Lighting, weather and grade.
const OUT = { az: 2.3, dens: 0.0012, fall: 0.006, fogSky: 3000, exp: 1, amb: 1.1, shadowR: 40, ground: [0.25, 0.25, 0.2] };
const IN = { sky: 'grad', noSky: true, ibl: 'hall', iblGain: 1, amb: 0.8, az: 0.8, el: 1.0, power: 0.9, sun: 0xffe0c0, fog: 0x0a0806, dens: 0.006, fall: 0, fogSun: 0, exp: 1.3, hemi: 0.6, hemiC: 0xb0a090, bounce: 0x302820, fill: 0.18, rim: 0.3, rays: 0, flare: 0, bloom: 0.09, vig: 0.5, shadowR: 16 };
const SPACE = { sky: 'space', az: 0.6, el: 0.35, power: 3, sun: 0xfff4e8, dens: 0, amb: 1.2, exp: 1.1, hemi: 0.5, hemiC: 0x6070a0, bounce: 0x201828, fill: 0.2, rim: 0.6, rays: 0.2, flare: 0.5, bloom: 0.1, streak: 0.3, vig: 0.35, ibl: 'studio', iblGain: 0.35, face: 0.45 };
const VOID = { sky: 'void', az: 0.8, el: 0.7, power: 1.6, glow: 0.1, dens: 0, amb: 1.4, exp: 1.1, hemi: 0.8, bounce: 0x201830, fill: 0.22, rim: 0.6, rays: 0, flare: 0, bloom: 0.13, noShadow: true, vig: 0.45, ibl: 'neon', iblGain: 0.5, face: 0.45, fogSky: 120, fogMax: 0.85 };

export const space = (o = {}) => ({ ...SPACE, ...o });
export const dream = (o = {}) => ({ ...VOID, hor: [0.01, 0.01, 0.03], zen: [0.02, 0.03, 0.08], ...o });
export const inside = (o = {}) => ({ ...IN, ...o });
export const out = (o = {}) => ({ ...OUT, ...o });

export const LOOKS = {
  day: { ...OUT, sky: 'day', power: 3.2, exp: 0.85, fogK: 0.7, amb: 1.2, hemi: 0.5, hemiC: 0xa0b8d8 },
  golden: { ...OUT, sky: 'golden', az: -2.0, minEl: 0.3, power: 3.2, sun: 0xffc088, exp: 1.15, amb: 1.7, hemi: 0.7, hemiC: 0xa0a8c0, fill: 0.18, dens: 0.0016, fogSun: 0.7, rays: 0.8, high: [1.06, 1, 0.92] },
  sunset: { ...OUT, sky: 'sunset', az: -1.9, minEl: 0.25, power: 2.6, sun: 0xffa060, exp: 1.15, amb: 1.7, hemi: 0.7, hemiC: 0x9088b0, fill: 0.2, dens: 0.0016, fogSun: 0.7, rays: 0.8 },
  dawn: { ...OUT, sky: 'dawn', az: -1.9, minEl: 0.35, power: 2.6, sun: 0xffc8a0, exp: 1.3, amb: 1.9, hemi: 0.8, hemiC: 0x90a0c8, dens: 0.004, fogSun: 0.6, rays: 0.7, fill: 0.2 },
  overcast: { ...OUT, sky: 'overcast', power: 1.3, sun: 0xffe8d0, minEl: 0.7, exp: 1.3, amb: 1.6, fogSun: 0.05, fogK: 1.4, rays: 0, flare: 0, sat: 0.95, dens: 0.002, hemi: 0.7, hemiC: 0xc0c0c8 },
  night: { ...OUT, sky: 'night', az: -2.2, gain: 0.5, tint: [0.7, 0.85, 1.3], ground: [0.02, 0.03, 0.04], power: 0.7, sun: 0x90a8ff, exp: 1.4, amb: 1.6, stars: 1.6, hemi: 0.45, lampGlow: 0.5, vol: 0.3, disc: 0, glow: 0, hemiC: 0x6070a0, fill: 0.28, rim: 0.5, fogSun: 0.1, flare: 0, rays: 0.1, dens: 0.002, glowK: 1.3, fog: 0x0c1224 },
  storm: { ...OUT, sky: 'storm', tint: [0.8, 0.75, 1.0], gain: 0.45, power: 0.8, sun: 0xa0a8e0, minEl: 0.8, exp: 1.5, amb: 2, wet: 0.7, fogSun: 0, rays: 0, flare: 0, sat: 0.95, hemi: 0.7, hemiC: 0x8070a0, fill: 0.25, rim: 0.5, weather: 'rain', wind: 2.4, dens: 0.008, fall: 0.01, fog: 0x1c1824, aurora: 0.8, storm: true, bloom: 0.1 },
  // the burnt-orange sky of the Konishi forum
  forum: { ...OUT, sky: 'grad', hor: [1.0, 0.42, 0.14], zen: [0.42, 0.12, 0.04], ground: [0.3, 0.15, 0.08], cloud: 0.5, neb1: [1.2, 0.6, 0.25], neb2: [0.8, 0.3, 0.12], az: 1.9, el: 0.75, power: 3.2, sun: 0xffd0a0, disc: 20, glow: 0.4, exp: 1.15, amb: 1.4, hemi: 0.9, hemiC: 0xffb080, fog: 0xc06028, dens: 0.0018, fogSun: 0.5, rays: 0.5 },
  moon: { ...SPACE, az: 0.9, el: 0.3, power: 3.6, amb: 0.8, hemi: 0.35, hemiC: 0x8090b0, bounce: 0x404040, exp: 1.05, stars: 1.2, band: 1.2, neb1: [0.05, 0.07, 0.15], neb2: [0.1, 0.05, 0.08], shadowR: 45 },
  desert: { ...OUT, sky: 'grad', hor: [0.75, 0.2, 0.1], zen: [0.22, 0.03, 0.04], ground: [0.3, 0.08, 0.04], cloud: 0.35, neb1: [0.9, 0.35, 0.15], neb2: [0.5, 0.1, 0.08], az: -2.1, el: 0.32, power: 3.2, sun: 0xffa070, disc: 0, glow: 0.6, bodies: [[-2.1, 0.32, 0.05, [1, 0.5, 0.25], 2]], exp: 1.05, amb: 1.3, hemi: 0.9, hemiC: 0xffb090, bounce: 0x602010, fog: 0x8a3c20, dens: 0.0022, fall: 0.01, fogSun: 0.6, weather: 'dust', fill: 0.2, rim: 0.4 },
  glass: { ...OUT, sky: 'grad', hor: [1.0, 0.5, 0.2], zen: [0.4, 0.16, 0.08], ground: [0.4, 0.2, 0.1], cloud: 0.7, neb1: [1.0, 1.0, 1.05], neb2: [0.6, 0.62, 0.7], az: 0.9, el: 0.5, power: 2.6, sun: 0xffe0c0, disc: 20, glow: 0.4, exp: 0.95, amb: 1.2, hemi: 0.8, hemiC: 0xffd0b0, fog: 0xc07a48, dens: 0.003, fogSun: 0.4, vol: 0.4 },
  crystal: { ...OUT, sky: 'grad', hor: [0.12, 0.2, 0.45], zen: [0.01, 0.02, 0.08], ground: [0.05, 0.08, 0.2], az: -2.0, el: 0.5, power: 2.2, sun: 0xc0d8ff, glow: 0.3, stars: 0.8, exp: 1.15, amb: 1.5, hemi: 0.8, hemiC: 0x80a0ff, bounce: 0x203060, fog: 0x1c3060, dens: 0.004, fall: 0.01, weather: 'cobalt', bloom: 0.1, ibl: 'neon', iblGain: 0.6, glowK: 0.6, fill: 0.22, rim: 0.6 },
  janus: { ...OUT, sky: 'grad', hor: [0.7, 0.22, 0.06], zen: [0.06, 0.02, 0.05], ground: [0.5, 0.15, 0.04], cloud: 0.5, neb1: [0.5, 0.15, 0.08], neb2: [0.2, 0.06, 0.1], az: 2.6, el: 0.45, power: 3, sun: 0xffb080, glow: 0.3, exp: 1.5, amb: 1.8, hemi: 2.4, hemiC: 0xc0a0c0, lampGlow: 0.4, bounce: 0xff7030, fog: 0x7a2c14, dens: 0.005, fall: 0.02, weather: 'embers', fill: 0.25, rim: 0.7, bloom: 0.11, stars: 0.3 },
};
export const look = (k, o = {}) => ({ ...LOOKS[k], ...o });
