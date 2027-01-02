// Lighting and grade for every place in the story.
// meter: [target luminance, strength, lowest, highest] of metered exposure.
// ibl: photographed light for places without a photographed sky. age: grime, rain streaks, moss, dust. vol: haze that catches the light.
// ben: [azimuth, elevation, angular radius, glow, tilt, storm] of Big Ben. Azimuth -1.57 lies straight ahead, toward -z.
const AHEAD = -1.57;
const IN = { sky: 'grad', noSky: true, az: -0.7, el: 1.0, dens: 0.008, fall: 0, fogSun: 0, rays: 0, flare: 0, shadowR: 9, fill: 0.22, rim: 0.3, hemi: 0.9, amb: 1.3, exp: 1.3, power: 1.0, bloom: 0.09, shadowK: 0.6, age: [0.4, 0.1, 0, 0.2] };
const SPACE = { sky: 'space', ibl: 'stars', iblK: 0.35, zen: [0.12, 0.14, 0.22], hor: [0.14, 0.14, 0.2], ground: [0.06, 0.06, 0.1], az: 0.6, el: 0.4, power: 3, sun: 0xfff0e0, dens: 0, amb: 1.4, hemi: 0.5, hemiC: 0x8090c0, bounce: 0x201820, exp: 1.15, bloom: 0.12, streak: 0.6, flare: 0.5, rays: 0.2, shadowR: 40, fill: 0.25, rim: 0.6, edgeRim: 0.9, vig: 0.55, age: [0.5, 0, 0, 0], vol: 0, gain: 0.9, neb1: [0.12, 0.16, 0.4], neb2: [0.3, 0.1, 0.2] };
const BEN = { ...SPACE, zen: [0.2, 0.1, 0.14], hor: [0.24, 0.12, 0.14], ground: [0.2, 0.07, 0.08], sun: 0xffb8a0, power: 2.6, hemiC: 0xa07080, bounce: 0x602028, neb1: [0.2, 0.08, 0.2], neb2: [0.35, 0.1, 0.12], gain: 0.8, shade: [0.95, 0.95, 1.1], high: [1.08, 0.98, 0.95], exp: 1.25, flare: 0, rays: 0 };

const room = o => ({ ...IN, ibl: 'home', zen: [0.5, 0.4, 0.3], hor: [0.35, 0.27, 0.2], ground: [0.15, 0.1, 0.07], sun: 0xffc890, fog: 0x120c08, hemiC: 0xc8a080, bounce: 0x6a5040, pane: 0x203050, ...o });
// Theseus: an interior whose dome opens onto the stars.
const SHIP = room({ sky: 'space', noSky: false, inside: true, ibl: 'ship', iblK: 0.9, fogSky: 0, zen: [0.3, 0.34, 0.42], hor: [0.24, 0.27, 0.33], ground: [0.1, 0.11, 0.13], sun: 0xc8d8ff, power: 0.9, fog: 0x0a0e16, dens: 0.012, hemiC: 0x90a8c8, hemi: 1.1, bounce: 0x30343c, exp: 1.5, shadowR: 14, fill: 0.28, rim: 0.55, bloom: 0.11, vig: 0.5, vol: 1.1, age: [0.6, 0.3, 0, 0.3], shade: [0.92, 1.0, 1.12], high: [1.04, 1.0, 0.96], gain: 1.1, neb1: [0.12, 0.18, 0.45], neb2: [0.3, 0.12, 0.25], seed: 0.4, sunDisc: 0 });
const GUT = room({ ibl: 'cave', iblK: 0.7, zen: [0.16, 0.1, 0.1], hor: [0.14, 0.08, 0.08], ground: [0.06, 0.03, 0.03], sun: 0xff9070, power: 0.35, fog: 0x0c0505, dens: 0.055, fogStart: 3, hemiC: 0xa08080, hemi: 0.7, bounce: 0x402020, exp: 1.6, shadowR: 12, shadowK: 0.4, fill: 0.2, rim: 0.6, bloom: 0.12, vig: 0.65, vol: 1.0, age: [0.8, 0.6, 0, 0.2], torch: 19, torchC: 0xffe8d0, weather: 'spores', veinK: 0.35, shade: [0.95, 0.97, 1.08], con: 1.1, contact: 0.3 });

export const LOOKS = {
  theseus: SHIP,
  'theseus.wake': { ...SHIP, ibl: 'vault', sun: 0x90b0ff, hemiC: 0x7090c0, lightK: 0.85, sat: 0.85, weather: 'frostmotes', fog: 0x080c18 },
  'theseus.ben': { ...SHIP, ben: [AHEAD - 0.15, 0.12, 0.42, 1.0, 0.25, 0.3], neb1: [0.2, 0.08, 0.2] },
  'theseus.rorschach': { ...SHIP, ben: [AHEAD + 0.3, -0.25, 0.75, 1.0, -0.2, 0.3], neb1: [0.2, 0.08, 0.2] },
  'theseus.close': { ...SHIP, ben: [AHEAD + 0.2, -0.35, 0.95, 1.1, -0.3, 0.6], neb1: [0.2, 0.08, 0.2], sun: 0xe0c0c8 },
  'theseus.night': { ...SHIP, meter: [0.05, 0.4, 0.8, 1.4],  zen: [0.14, 0.16, 0.28], hor: [0.1, 0.12, 0.22], sun: 0x7080d0, power: 0.5, hemiC: 0x5060a0, hemi: 0.9, exp: 1.7, glowK: 0.5, vig: 0.65, sat: 0.8, fill: 0.25, rim: 0.7 },
  'theseus.alarm': { ...SHIP, meter: [0.065, 0.4, 0.8, 1.4],  ibl: 'tunnel', zen: [0.3, 0.2, 0.2], hor: [0.26, 0.16, 0.16], ground: [0.1, 0.06, 0.06], sun: 0xffa080, power: 0.8, fog: 0x140808, dens: 0.015, hemiC: 0xb09090, bounce: 0x401810, exp: 1.6, vol: 1.5, weather: 'embers', vig: 0.6, shade: [1.0, 0.95, 1.0], high: [1.1, 0.95, 0.9], age: [1, 0.5, 0, 0.5], fill: 0.32 },

  'rorschach.a': { ...GUT, vein: [1, 0.3, 0.18] },
  'rorschach.b': { ...GUT, vein: [1, 0.45, 0.15], fog: 0x0e0704 },
  'rorschach.c': { ...GUT, ibl: 'tunnel', vein: [1, 0.2, 0.25], fog: 0x0e0408, dens: 0.045, torchC: 0xe0ecff },
  'rorschach.d': { ...GUT, ibl: 'tunnel', vein: [1, 0.25, 0.12], fog: 0x120503, veinK: 0.5 },

  'space.kuiper': { ...SPACE, az: -0.7, el: 0.4, sunDisc: 0.3, sun: 0xd0dcff, power: 2.2, seed: 0.2, gain: 1.3, neb1: [0.1, 0.2, 0.5], neb2: [0.15, 0.25, 0.4] },
  'space.comet': { ...SPACE, az: 0.9, el: 0.3, sun: 0xe0e8ff, seed: 0.55, gain: 1.3, neb1: [0.1, 0.22, 0.55], neb2: [0.2, 0.3, 0.5], shadowR: 20 },
  'space.comet2': { ...SPACE, az: 0.5, el: 0.35, sun: 0xe0e8ff, seed: 0.55, gain: 1.3, neb1: [0.1, 0.22, 0.55], neb2: [0.2, 0.3, 0.5], shadowR: 80 },
  'space.ben': { ...BEN, ben: [AHEAD, -0.75, 0.95, 1.2, 0.1, 1], az: 0.8, el: 0.5, shadowR: 20, dens: 0.00025, fall: 0, fog: 0x2a0c14, fogSky: 0, fogMax: 0.6 },
  'space.mirror': { ...BEN, ben: [AHEAD + 0.25, -0.55, 0.75, 1.0, 0.2, 0.4], az: 1.0, el: 0.5 },
  'space.approach': { ...BEN, ben: [AHEAD - 0.2, -0.6, 0.8, 1.1, -0.25, 1], az: 1.2, el: 0.45, shadowR: 20, dens: 0.0003, fall: 0, fog: 0x240c1c, fogSky: 0, fogMax: 0.6 },
  'space.orbit': { ...BEN, ben: [AHEAD + 0.15, -0.42, 0.62, 1.1, 0.3, 0.5], az: 1.3, el: 0.5, shadowR: 60 },
  'space.drop': { ...BEN, ben: [AHEAD, -0.55, 0.9, 1.3, 0.15, 1], az: 1.4, el: 0.6, power: 3.2, hemi: 0.8, shadowR: 20, dens: 0.0012, fall: 0, fog: 0x3a1018, fogSky: 0, fogMax: 0.75, exp: 1.4 },
  'space.battle': { ...BEN, ben: [AHEAD - 0.2, -0.4, 0.7, 1.2, -0.2, 1], az: 1.0, el: 0.55, power: 3 },
  'space.escape': { ...BEN, ben: [AHEAD - 0.75, -0.45, 0.75, 1.2, 0.2, 1], az: -0.5, el: 0.5, sun: 0xffe0c0, sunDisc: 0.25, power: 3, gain: 1.2, neb1: [0.15, 0.18, 0.45], shadowR: 20, flare: 0.2 },
  'space.title': { ...BEN, ben: [AHEAD + 0.35, -0.38, 0.62, 1.15, 0.35, 0.6], az: 1.9, el: 0.45, shadowR: 60, vig: 0.7 },

  hull: { ...BEN, ben: [AHEAD + 0.5, -0.15, 0.7, 1.1, 0.3, 0.8], az: 2.4, el: 0.45, power: 3, shadowR: 24, hemi: 0.7, vol: 0.6, age: [0.8, 0.4, 0, 0.3], exp: 1.3 },

  yard: { sky: 'golden', az: -2.3, minEl: 0.3, gain: 1.0, sun: 0xffc890, power: 3.2, dens: 0.0008, fall: 0.02, fogSun: 0.2, fog: 0x8a8088, exp: 1.1, amb: 1.3, hemi: 0.5, con: 1.1, hemiC: 0xb0b0c8, bounce: 0x504030, fill: 0.25, rim: 0.5, sat: 1.08, rays: 0.4, flare: 0.2, glowK: 0.3, lamp: 0, glow: 0.3, shadowR: 24, age: [0.7, 0.6, 0.5, 0.2], vol: 0.4, weather: 'motes', shade: [0.95, 1.0, 1.08], high: [1.08, 1.0, 0.92] },
  street: { sky: 'night', ibl: 'city', iblK: 0.6, gain: 0.16, az: -2.0, minEl: 0.5, dens: 0.003, fall: 0.01, power: 0.8, sun: 0x8fa8ff, exp: 1.6, amb: 1.4, stars: 0.8, hemi: 1.0, hemiC: 0x6078b0, bounce: 0x201818, fill: 0.3, rim: 0.6, fogSun: 0, fog: 0x1a2034, flare: 0, rays: 0, glowK: 1.2, shadowR: 30, bloom: 0.12, shade: [0.9, 0.98, 1.15], age: [0.6, 0.6, 0, 0.2], vol: 1.0, wet: 0.35, hor: [0.12, 0.13, 0.2], zen: [0.08, 0.1, 0.18] },

  'heaven.ward': room({ meter: [0.3, 0.4, 0.8, 1.3],  ibl: 'clinic', age: [0.2, 0, 0, 0.1], vol: 0.5, zen: [0.6, 0.65, 0.72], hor: [0.48, 0.52, 0.58], ground: [0.25, 0.27, 0.3], sun: 0xe8f0ff, power: 1.0, fog: 0x8090a0, dens: 0.012, hemiC: 0xc0d0e0, bounce: 0x606870, exp: 1.05, sat: 0.85, shadowR: 12, fill: 0.18, glowK: 0.8, shade: [0.94, 1, 1.08], vig: 0.35 }),
  heaven: room({ meter: [0.6, 0.3, 0.85, 1.2],  ibl: 'studio', vol: 0, zen: [0.7, 0.66, 0.62], hor: [0.6, 0.56, 0.52], ground: [0.4, 0.38, 0.36], sun: 0xfff0e0, power: 1.0, dens: 0, hemiC: 0xf0e8e0, bounce: 0xa09890, exp: 1.0, fill: 0.2, rim: 0.4, vig: 0.3, bloom: 0.1 }),
  'heaven.abstract': room({ ibl: 'neon', vol: 0, zen: [0.3, 0.25, 0.45], hor: [0.3, 0.2, 0.4], ground: [0.1, 0.08, 0.15], sun: 0xd0c0ff, dens: 0, hemiC: 0xa090d0, exp: 1.1, vig: 0.5, bloom: 0.14 }),

  'flat.night': room({ ibl: 'home', zen: [0.2, 0.24, 0.36], hor: [0.16, 0.18, 0.26], ground: [0.07, 0.07, 0.1], sun: 0x8098e0, power: 0.7, az: -1.4, el: 0.6, hemiC: 0x7080b0, hemi: 0.9, pane: 0x203058, paneK: 1.5, exp: 1.6, vig: 0.55, fog: 0x080a12, fill: 0.28, rim: 0.5, vol: 0.8 }),
  'flat.day': room({ meter: [0.22, 0.4, 0.8, 1.3],  ibl: 'home', vol: 0.6, zen: [0.8, 0.8, 0.82], hor: [0.7, 0.66, 0.62], ground: [0.4, 0.34, 0.28], sun: 0xfff0d8, power: 1.6, az: -1.3, el: 0.7, hemiC: 0xf0e8e0, bounce: 0x908070, hemi: 1.3, pane: 0xa8c8f0, paneK: 2.0, lamp: 0.2, glowK: 0.5, exp: 1.15, fill: 0.16, lightK: 0.4, vig: 0.3 }),
  lounge: room({ ibl: 'bar', age: [0.4, 0.1, 0, 0.1], vol: 1.0, zen: [0.22, 0.14, 0.2], hor: [0.18, 0.12, 0.16], ground: [0.06, 0.04, 0.06], sun: 0xffb090, power: 0.7, fog: 0x12060c, dens: 0.02, hemiC: 0xb07090, bounce: 0x301018, exp: 1.6, shadowR: 12, fill: 0.32, rim: 0.8, bloom: 0.14, vig: 0.6, glowK: 0.8 }),
  'lounge.qubit': room({ ibl: 'neon', age: [0.4, 0.1, 0, 0.1], vol: 1.3, zen: [0.1, 0.18, 0.26], hor: [0.08, 0.14, 0.22], ground: [0.03, 0.05, 0.07], sun: 0x80c0ff, power: 0.7, fog: 0x060c14, dens: 0.02, hemiC: 0x70a0c0, bounce: 0x102030, exp: 1.6, shadowR: 12, fill: 0.32, rim: 0.8, bloom: 0.14, vig: 0.6, glowK: 0.8 }),
  studio: room({ meter: [0.22, 0.4, 0.8, 1.3],  ibl: 'studio', age: [0.25, 0, 0, 0.1], vol: 0.7, zen: [0.75, 0.7, 0.66], hor: [0.65, 0.58, 0.52], ground: [0.36, 0.3, 0.25], sun: 0xffe0c0, power: 1.5, az: -1.3, el: 0.6, hemiC: 0xf0e0d0, bounce: 0x907868, hemi: 1.2, pane: 0xffd8b0, paneK: 1.8, lamp: 0.4, glowK: 0.6, exp: 1.15, fill: 0.18, lightK: 0.6, vig: 0.35, weather: 'motes' }),
  'studio.night': room({ ibl: 'studio', age: [0.25, 0, 0, 0.1], vol: 0.8, zen: [0.24, 0.2, 0.34], hor: [0.2, 0.16, 0.26], ground: [0.08, 0.06, 0.1], sun: 0x9080e0, power: 0.7, az: -1.3, el: 0.6, hemiC: 0x9080c0, hemi: 0.9, pane: 0x282858, paneK: 1.5, exp: 1.6, vig: 0.55, fog: 0x0a0812, fill: 0.28, rim: 0.5 }),
  home: room({ meter: [0.14, 0.4, 0.8, 1.3],  sun: 0xffa060, power: 1.2, az: 0.3, el: 0.6, pane: 0xe08850, paneK: 1.6, exp: 1.4, lightK: 0.9, hemi: 1.1, vol: 0.8, sat: 0.95, vig: 0.55 }),
  cell: room({ ibl: 'vault', age: [1.1, 0.7, 0, 0.6], vol: 1.4, zen: [0.2, 0.2, 0.2], hor: [0.16, 0.16, 0.15], ground: [0.06, 0.06, 0.05], sun: 0xffe0b0, power: 0.8, el: 1.3, fog: 0x0a0a08, dens: 0.03, hemiC: 0x909088, hemi: 0.7, bounce: 0x303028, exp: 1.5, fill: 0.25, rim: 0.6, sat: 0.8, con: 1.12, vig: 0.7, weather: 'motes', shadowK: 0.8 }),
  shuttle: room({ ibl: 'hangar', age: [0.6, 0.2, 0, 0.3], vol: 0.8, zen: [0.34, 0.28, 0.26], hor: [0.28, 0.22, 0.2], ground: [0.1, 0.08, 0.08], sun: 0xffa070, power: 0.8, fog: 0x100a08, hemiC: 0xc0a090, bounce: 0x403028, exp: 1.5, fill: 0.3, rim: 0.5, vig: 0.55 }),
  tent: room({ meter: [0.12, 0.4, 0.8, 1.3],  ibl: 'tent', age: [0.3, 0, 0, 0.2], vol: 0.6, zen: [0.45, 0.38, 0.32], hor: [0.36, 0.3, 0.26], sun: 0xffc890, power: 0.8, exp: 1.4, fill: 0.25, rim: 0.4, vig: 0.55 }),
  'tent.dark': room({ meter: [0.05, 0.4, 0.8, 1.4],  ibl: 'tent', age: [0.3, 0, 0, 0.2], vol: 0.8, zen: [0.14, 0.16, 0.26], hor: [0.1, 0.12, 0.2], ground: [0.04, 0.04, 0.07], sun: 0x6080d0, power: 0.5, fog: 0x06080e, hemiC: 0x6070b0, exp: 1.7, fill: 0.25, rim: 0.6, vig: 0.7 }),
  'tent.sarasti': room({ meter: [0.05, 0.4, 0.8, 1.4],  ibl: 'vault', age: [0.5, 0.2, 0, 0.2], vol: 1.0, zen: [0.16, 0.1, 0.1], hor: [0.14, 0.08, 0.08], ground: [0.05, 0.03, 0.03], sun: 0xff9070, power: 0.8, az: -2.4, el: 0.7, fog: 0x0c0404, dens: 0.03, hemiC: 0x907070, bounce: 0x301010, exp: 1.6, fill: 0.3, rim: 0.9, vig: 0.7, con: 1.1 }),
  pens: room({ ibl: 'works', age: [0.8, 0.4, 0, 0.4], vol: 1.3, zen: [0.24, 0.2, 0.22], hor: [0.2, 0.16, 0.17], ground: [0.08, 0.06, 0.06], sun: 0xff9070, power: 0.8, fog: 0x100808, dens: 0.02, hemiC: 0xa08890, hemi: 1.1, bounce: 0x302020, exp: 1.6, shadowR: 12, fill: 0.3, rim: 0.8, bloom: 0.12, vig: 0.6 }),
  void: { sky: 'void', ibl: 'stars', iblK: 0.5, zen: [0.0, 0.0, 0.006], hor: [0.012, 0.014, 0.035], neb1: [0.05, 0.07, 0.22], neb2: [0.12, 0.04, 0.16], dens: 0, power: 0.8, sun: 0x8090ff, el: 0.8, amb: 1, hemi: 0.8, hemiC: 0x6070c0, exp: 1.3, fill: 0.4, rim: 1.0, bloom: 0.14, vig: 0.7, flare: 0, rays: 0, vol: 0 },
  'void.alien': { sky: 'void', ibl: 'stars', iblK: 0.5, zen: [0.008, 0.0, 0.002], hor: [0.04, 0.01, 0.01], neb1: [0.3, 0.06, 0.04], neb2: [0.2, 0.1, 0.03], dens: 0, power: 0.8, sun: 0xff8060, el: 0.8, amb: 1, hemi: 0.8, hemiC: 0xc07060, exp: 1.3, fill: 0.4, rim: 1.0, bloom: 0.14, vig: 0.7, flare: 0, rays: 0, vol: 0 },
  pod: { ...SHIP, ibl: 'hangar', zen: [0.26, 0.24, 0.26], hor: [0.22, 0.2, 0.22], sun: 0xffe8d0, power: 1.2, az: 0.2, el: 0.3, dens: 0, exp: 1.4, gain: 1.2, seed: 0.7, shadowR: 6, vol: 0.5 },
};
export const lookFor = (set, look) => LOOKS[`${set}.${look}`] || LOOKS[set] || SHIP;
