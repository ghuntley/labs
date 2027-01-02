// Lighting and grade presets, one for every id in core/vocab.js LOOKS.
const room = (ibl, o) => ({ sky: 'grad', zen: 0x000000, hor: 0x000000, noSky: true, ibl, iblGain: 1.2, amb: 1, az: -0.8, el: 1.0, power: 1.3, sun: 0xfff0e0, fog: 0x0c0c10, dens: 0.01, fall: 0, fogSun: 0,
  exp: 1.25, hemi: 0.6, hemiC: 0x9098a8, fill: 0.2, rim: 0.4, rays: 0, flare: 0, shadowR: 16, indoors: true, ...o });

export const LOOKS = {
  space: { sky: 'space', az: -0.7, el: 0.4, power: 3.4, sun: 0xfff4e8, fog: 0x0a0c18, dens: 0.0001, fall: 0, fogMax: 0.3, fogStart: 200, fogSky: 0, fogSun: 0, amb: 1.6, ibl: 'works', iblGain: 0.8, iblTint: [0.7, 0.8, 1.1], hemi: 0.3, hemiC: 0x8090c0, exp: 1.1, bloom: 0.09, streak: 0.8, flare: 0.8, rays: 0.3, shadowR: 60, fill: 0.15, rim: 0.4, aloft: true },
  spaceWarm: { sky: 'space', az: 2.2, el: 0.25, power: 3.2, sun: 0xffc890, neb1: [0.4, 0.15, 0.1], neb2: [0.3, 0.1, 0.35], seed: 3, fog: 0x140c10, dens: 0.0001, fall: 0, fogMax: 0.3, fogStart: 200, fogSky: 0, fogSun: 0, amb: 1.6, ibl: 'works', iblGain: 0.8, iblTint: [1.1, 0.85, 0.8], hemi: 0.3, hemiC: 0xc09080, exp: 1.1, bloom: 0.09, streak: 0.8, flare: 0.8, rays: 0.3, shadowR: 60, fill: 0.15, rim: 0.4, aloft: true },
  bridge: room('works', { sun: 0xd8e4ff, power: 1.2, fog: 0x080a10, dens: 0.012, hemiC: 0x7080a0, rim: 0.55, shadowR: 22, shade: [0.92, 0.98, 1.12] }),
  bridgeRed: room('works', { iblTint: [1.4, 0.5, 0.45], sun: 0xff8070, fog: 0x180606, dens: 0.014, hemiC: 0xc06060, hemi: 0.9, exp: 1.5, fill: 0.3, rim: 0.6, shadowR: 22 }),
  rv: room('bar', { iblGain: 1.3, sun: 0xffd8a8, power: 1.1, fog: 0x140e08, dens: 0.006, hemiC: 0xc0a080, fill: 0.24, shadowR: 8, el: 1.1 }),
  car: room('lab', { sun: 0xfff4f0, power: 1.3, fog: 0x101018, dens: 0.004, hemiC: 0xc0b8c8, fill: 0.24, shadowR: 6 }),
  chapel: room('hall', { sun: 0xffe4c0, power: 2.0, el: 0.8, fog: 0x1a140e, dens: 0.008, hemiC: 0xb0a090, hemi: 0.7, shadowR: 26, vol: 0.004, exp: 1.3 }),
  palace: room('hall', { sun: 0xfff0d8, power: 1.8, fog: 0x16120e, dens: 0.006, hemiC: 0xb8a898, hemi: 0.8, exp: 1.35, shadowR: 20 }),
  day: { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.9, amb: 1.1, power: 3.2, shadowR: 30 },
  golden: { sky: 'golden', az: -2.1, dens: 0.0022, fall: 0.015, power: 3.2, sun: 0xffc890, fogSun: 0.7, rays: 0.7, exp: 1.05, amb: 1.2, shadowR: 30 },
  desert: { sky: 'day', az: -2.0, dens: 0.0016, fall: 0.012, exp: 0.9, amb: 1.1, power: 3.4, sun: 0xfff0d8, fog: 0xd8c0a0, high: [1.06, 1, 0.92], bodies: [[-1.2, 0.3, 0.09, 0xd0b0a0, 1]], shadowR: 30 },
  desertHarsh: { sky: 'day', az: -1.6, el: 1.1, dens: 0.0025, fall: 0.012, exp: 1.05, amb: 1.1, power: 3.6, sun: 0xffe0b0, fog: 0xe8c8a0, high: [1.1, 1, 0.86], con: 1.12, sat: 0.95, shadowR: 30 },
  dusk: { sky: 'dusk', az: -2.0, dens: 0.004, fall: 0.02, power: 1.3, sun: 0xff9070, exp: 1.5, amb: 2.2, stars: 0.5, hemi: 0.5, fill: 0.2, shadowR: 30 },
  night: { sky: 'night', az: -2.2, dens: 0.004, fall: 0.02, power: 1.1, sun: 0x90a8ff, exp: 1.7, amb: 3, stars: 1.5, hemi: 0.8, hemiC: 0x6070a0, fill: 0.25, rim: 0.5, fogSun: 0.1, flare: 0.2, rays: 0.2, glowK: 1.2, shadowR: 26 },
  temple: room('works', { iblTint: [1.3, 0.95, 0.6], sun: 0xffb870, power: 1.2, fog: 0x140c06, dens: 0.02, hemiC: 0xa08060, exp: 1.45, fill: 0.25, rim: 0.5, shadowR: 22, weather: 'motes', vol: 0.004 }),
  lair: room('bar', { iblTint: [1.2, 0.7, 0.6], sun: 0xffa080, power: 1.0, fog: 0x140806, hemiC: 0xa07060, exp: 1.4, shadowR: 10 }),
  office: room('bar', { iblTint: [1.0, 0.9, 1.1], sun: 0xffe0c8, fog: 0x0e0a12, hemiC: 0xa090b0, shadowR: 14 }),
  control: room('lab', { iblTint: [0.8, 0.95, 1.2], sun: 0xc8dcff, fog: 0x080c14, hemiC: 0x8098c0, rim: 0.5, shadowR: 20 }),
  city: { sky: 'night', az: -2.2, tint: [1.2, 0.8, 1.1], dens: 0.008, fall: 0.02, fog: 0x1a1020, power: 1.2, sun: 0xa0a8ff, exp: 1.7, amb: 3, hemi: 0.9, hemiC: 0x8070a0, fill: 0.28, rim: 0.6, fogSun: 0.1, flare: 0.2, rays: 0.2, glowK: 1.2, shadowR: 28 },
  prison: room('works', { iblTint: [0.9, 1.0, 1.1], sun: 0xd0e0ff, fog: 0x0a0c10, dens: 0.016, hemiC: 0x8090a0, exp: 1.4, shadowR: 18 }),
  alarm: room('works', { iblTint: [1.5, 0.4, 0.35], sun: 0xff6050, fog: 0x1c0505, dens: 0.016, hemiC: 0xd05050, hemi: 1, exp: 1.55, fill: 0.32, rim: 0.7, shadowR: 20 }),
  canal: room('works', { iblTint: [1.1, 0.7, 0.7], sun: 0xffc0b0, power: 1.0, fog: 0x100808, dens: 0.012, hemiC: 0xa08080, exp: 1.4, shadowR: 40 }),
  diner: room('bar', { iblGain: 1.4, sun: 0xfff0e0, power: 1.4, fog: 0x141010, dens: 0.005, hemiC: 0xc0b0b0, hemi: 0.8, exp: 1.3, shadowR: 14 }),
  beach: { sky: 'clouds', az: -2.2, dens: 0.0016, fall: 0.012, power: 3, sun: 0xfff0dc, shadowR: 40 },
  studio: room('lab', { sun: 0xffffff, power: 1.6, el: 0.8, fog: 0x18181c, dens: 0.008, hemiC: 0xb0b0b8, hemi: 0.7, exp: 1.15 }),
};

// A look is an id, or { base, ...overrides }.
export function resolveLook(l, more) {
  const o = typeof l === 'string' ? { ...(LOOKS[l] || LOOKS.studio) } : { ...(LOOKS[l?.base] || LOOKS.studio), ...l };
  return more ? { ...o, ...more } : o;
}
