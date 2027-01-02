// Lighting and grade for every place in the book. Interiors and space are lit by photographed probes (`env`).
const IN = { sky: 'grad', noSky: true, env: 'home', az: -0.7, el: 1.0, dens: 0.008, fall: 0, fogSun: 0, rays: 0, flare: 0, shadowR: 9, fill: 0.22, rim: 0.3, hemi: 0.7, amb: 1.1, exp: 1.25, power: 1.0, bloom: 0.08, shadowK: 0.6 };
const OUT = { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.95, amb: 1.1, power: 3.2, shadowR: 22, fill: 0.14, rim: 0.25, lamp: 0, glowK: 0.3, bounce: 0x5a6a40 };
const NIGHT = { sky: 'night', gain: 0.22, az: -2.0, minEl: 0.5, dens: 0.005, fall: 0.02, power: 1.1, sun: 0x8fa8ff, exp: 1.6, amb: 1.6, stars: 1.8, hemi: 0.9, hemiC: 0x6078b0, bounce: 0x181820, fill: 0.3, rim: 0.6, fogSun: 0.1, fog: 0x1c2840, flare: 0.1, rays: 0.2, glowK: 1.3, shadowR: 20, bloom: 0.1, shade: [0.9, 0.98, 1.15] };
const GREY = { sky: 'overcast', az: -2.2, minEl: 0.7, dens: 0.003, fall: 0.012, power: 1.4, sun: 0xdde4ee, exp: 1.25, amb: 1.6, fogSun: 0.1, rays: 0, flare: 0, sat: 0.9, hemi: 0.4, fill: 0.18, rim: 0.25, glowK: 0.4, shadowR: 24, bounce: 0x4a5040 };
const SPACE = { sky: 'space', env: 'space', az: -0.6, el: 0.3, power: 3, sun: 0xfff4e8, dens: 0, amb: 1.5, hemi: 0.4, hemiC: 0x8090c0, exp: 1.15, bloom: 0.1, streak: 0.6, flare: 0.6, rays: 0.2, shadowR: 30, fill: 0.25, rim: 0.5, vig: 0.5, bounce: 0x303848, age: 0.6 };
const GRAD = { sky: 'grad', env: 'space', envK: 0.35, az: -2.2, el: 0.5, power: 2.6, dens: 0.002, fall: 0.01, exp: 1.1, amb: 1.1, hemi: 0.5, fill: 0.2, rim: 0.4, shadowR: 26, glow: 0.4, disc: 20 };

const room = o => ({ ...IN, zen: [0.5, 0.4, 0.3], hor: [0.35, 0.27, 0.2], ground: [0.15, 0.1, 0.07], sun: 0xffc890, fog: 0x120c08, hemiC: 0xc8a080, bounce: 0x6a5040, pane: 0x203050, ...o });
const day = o => room({ zen: [0.8, 0.8, 0.82], hor: [0.7, 0.65, 0.6], ground: [0.4, 0.33, 0.26], sun: 0xfff0d8, power: 1.6, az: -1.2, el: 0.8, hemiC: 0xf0e8e0, bounce: 0x908070, hemi: 1.0, pane: 0xa8c8f0, paneK: 2.2, lamp: 0.3, glowK: 0.5, exp: 0.95, amb: 0.9, fill: 0.16, lightK: 0.4, vig: 0.3, fog: 0x403830, ...o });
const vogon = o => room({ env: 'works', zen: [0.24, 0.27, 0.18], hor: [0.18, 0.2, 0.13], ground: [0.08, 0.08, 0.05], sun: 0xc8d890, power: 0.9, fog: 0x12150c, dens: 0.03, hemiC: 0x98a878, bounce: 0x3a3828, hemi: 1.0, exp: 1.6, fill: 0.3, rim: 0.6, sat: 0.9, vig: 0.55, age: 1.5, vol: 0.8, weather: 'motes', shadowR: 12, ...o });
// The Heart of Gold: white, gleaming, with the sky outside its windows.
const ship = o => ({ ...SPACE, noSky: false, env: 'clean', envK: 0.5, envTint: 0.6, tint: [1, 0.95, 0.9], az: -1.3, el: 0.7, power: 1.3, sun: 0xfff0e0, amb: 1.2, hemi: 1.1, hemiC: 0xf0ece8, bounce: 0x807870, exp: 1.1, fill: 0.2, rim: 0.35, shadowR: 12, shadowK: 0.6, flare: 0.2, rays: 0, streak: 0.2, vig: 0.35, age: 0.35, vol: 0.6, contact: 0.5, glowK: 0.9, bloom: 0.08, neb1: [0.2, 0.25, 0.7], neb2: [0.6, 0.25, 0.5], gain: 1.6, seed: 0.4, ...o });
const cabin = o => room({ env: 'clean', envTint: 0.5, zen: [0.6, 0.6, 0.62], hor: [0.5, 0.48, 0.46], ground: [0.3, 0.28, 0.26], sun: 0xfff0e0, power: 1.2, fog: 0x303038, dens: 0.006, hemiC: 0xe8e8f0, bounce: 0x807870, hemi: 0.7, amb: 0.8, exp: 0.8, fill: 0.18, rim: 0.3, vig: 0.3, age: 0.35, shadowR: 12, glowK: 0.9, ...o });
const magra = o => room({ env: 'hall', zen: [0.36, 0.36, 0.42], hor: [0.3, 0.28, 0.3], ground: [0.14, 0.12, 0.12], sun: 0xffe0c0, power: 1.1, fog: 0x14141c, dens: 0.012, hemiC: 0xb8b8d0, bounce: 0x504848, hemi: 0.8, amb: 0.9, exp: 1.1, fill: 0.24, rim: 0.45, shadowR: 14, vol: 1.2, ...o });
const MAGRA = { ...GRAD, zen: [0.16, 0.17, 0.2], hor: [0.5, 0.46, 0.44], ground: [0.2, 0.19, 0.18], fog: 0x8a8480, dens: 0.004, fall: 0.015, sun: 0xffe8d8, power: 2.4, az: -2.0, el: 0.55, shadowK: 0.8, sat: 0.8, hemiC: 0xb0b0b8, bounce: 0x504c48, bodies: [[-2.0, 0.55, 0.03, 0xffe0c0, 2], [-1.85, 0.5, 0.022, 0xffc8a0, 2]], disc: 0, weather: 'dust', age: 1.2, rays: 0.4, flare: 0.3 };
const deep = o => room({ env: 'old', zen: [0.3, 0.24, 0.2], hor: [0.26, 0.2, 0.15], ground: [0.1, 0.08, 0.06], sun: 0xffd8a0, power: 1.1, fog: 0x140e08, dens: 0.014, hemiC: 0xc0a080, bounce: 0x5a4030, hemi: 0.8, amb: 0.9, exp: 1.2, fill: 0.26, rim: 0.5, shadowR: 16, vol: 1.5, weather: 'motes', ...o });

export const LOOKS = {
  'cosmos.earth': { ...SPACE, neb1: [0.15, 0.2, 0.6], neb2: [0.5, 0.2, 0.4], gain: 1.4, seed: 0.6, az: -0.5, el: 0.25 },
  'cosmos.title': { ...SPACE, neb1: [0.12, 0.3, 0.6], neb2: [0.5, 0.2, 0.6], gain: 1.6, seed: 0.55, az: 2.2, el: 0.5, shadowR: 8, fill: 0.35, rim: 0.8, hemi: 0.8, flare: 0 },
  'cosmos.guide': { ...SPACE, neb1: [0.1, 0.5, 0.4], neb2: [0.3, 0.2, 0.8], gain: 1.8, seed: 0.2, az: 1.0, el: 0.5, flare: 0 },
  'cosmos.fleet': { ...SPACE, neb1: [0.1, 0.15, 0.4], neb2: [0.3, 0.15, 0.2], gain: 1.0, seed: 0.7, az: 0.3, el: 0.5, shadowR: 120 },
  'cosmos.hyper': { ...SPACE, neb1: [0.6, 0.2, 0.9], neb2: [0.1, 0.7, 0.8], gain: 2.2, seed: 0.1, bloom: 0.12, flare: 0, rays: 0, sat: 1.2, liveSky: false },
  'cosmos.legend': { ...SPACE, neb1: [0.9, 0.5, 0.25], neb2: [0.5, 0.25, 0.8], gain: 2.0, seed: 0.15, az: 0.6, el: 0.35 },
  'cosmos.raid': { ...SPACE, neb1: [0.1, 0.5, 0.5], neb2: [0.8, 0.3, 0.6], gain: 1.8, seed: 0.45, az: 1.0, el: 0.5, shadowR: 20, hemi: 0.8 },
  'cosmos.war': { ...SPACE, neb1: [0.8, 0.15, 0.3], neb2: [0.2, 0.3, 0.9], gain: 1.8, seed: 0.85, az: 1.0, el: 0.5, shadowR: 40, hemi: 0.8 },
  cafe: day({ env: 'warm', envTint: 0.5, az: 1.6 }),
  home: day({ env: 'home', sun: 0xffe8c8, pane: 0xb0c4d8, sat: 0.95 }),
  garden: { ...GREY, tint: [1.02, 1.0, 0.98], sun: 0xfff0e0, power: 1.8, sat: 1.0, dens: 0.0025, wet: 0.15 },
  'garden.noon': { ...OUT, az: -0.9, el: 0.75, power: 3.0, dens: 0.0015, sat: 1.08 },
  'garden.doom': { ...GREY, az: 1.2, tint: [0.75, 0.72, 0.7], gain: 0.7, sun: 0xe8d0a0, power: 1.8, fog: 0x5a5650, dens: 0.004, fogSky: 400, exp: 1.5, hemi: 0.9, hemiC: 0xa09890, fill: 0.28, rim: 0.5, weather: 'rain', wet: 0.7, wind: 2.5, glowK: 1.2, sat: 0.85, con: 1.12, vig: 0.55 },
  pub: room({ env: 'warm', envTint: 0.6, pane: 0x90a8c0, paneK: 1.6, exp: 1.2, vol: 1.1, age: 1.2 }),
  sea: { ...OUT, az: -2.4, el: 0.6, sun: 0xfff0d0, power: 3.6, dens: 0.0005, fall: 0.004, fogSky: 3000, sat: 1.25, bodies: [[-1.2, 0.35, 0.12, 0xffb080, 1]], shadowR: 16, glowK: 0.8, flare: 0.5, bounce: 0x40a0b0 },
  island: { ...OUT, az: -0.8, el: 0.7, sun: 0xfff0d8, power: 3.4, dens: 0.0007, sat: 1.2, bodies: [[-2.2, 0.4, 0.12, 0xffb080, 1]], shadowR: 30, glowK: 0.8, bounce: 0xa09070, age: 0.4 },
  vogon: vogon(),
  'vogon.poetry': vogon({ sun: 0xd0e080, zen: [0.22, 0.26, 0.14], fog: 0x10140a, dens: 0.04 }),
  hold: vogon({ sun: 0xe0c890, hemiC: 0xa8a080, dens: 0.025, shadowR: 8 }),
  vcorr: vogon({ dens: 0.035 }),
  airlock: vogon({ zen: [0.4, 0.28, 0.25], hor: [0.32, 0.22, 0.2], hemi: 1.4, power: 1.2, sun: 0xffb0a0, fog: 0x140a08, hemiC: 0xb09088, shadowR: 6, dens: 0.02 }),
  void: { ...SPACE, neb1: [0.12, 0.16, 0.5], neb2: [0.4, 0.15, 0.4], gain: 1.3, seed: 0.5, az: 0.6, el: 0.4, fill: 0.35, rim: 0.9, hemi: 0.7, shadowR: 8 },
  southend: { ...OUT, tint: [1.15, 0.85, 1.2], az: -2.0, el: 0.6, sun: 0xffd0f0, fog: 0xc8a0d0, dens: 0.002, sat: 1.35, bodies: [[-1.9, 0.4, 0.16, 0x80ffc0, 1], [-1.1, 0.55, 0.06, 0xffc040, 0]], weather: 'petals', glowK: 0.8, odd: 0.12 },
  cubicle: cabin({ zen: [0.8, 0.45, 0.6], hor: [0.7, 0.4, 0.55], ground: [0.4, 0.2, 0.3], sun: 0xffd0e8, hemiC: 0xffc0e0, bounce: 0xa06080, fog: 0x402030, shadowR: 6, odd: 0.1 }),
  lab: cabin({ env: 'hangar', zen: [0.6, 0.62, 0.68], hor: [0.5, 0.5, 0.55], sun: 0xf0f0ff, age: 0.6, pane: 0x8090c0, paneK: 1.5, exp: 0.8 }),
  bridge: ship(),
  'bridge.night': ship({ dark: 1, darkAt: [-1.57, 0.12], neb1: [0.3, 0.1, 0.3], neb2: [0.5, 0.1, 0.2], gain: 1.2, power: 0.6, sun: 0xa0b0ff, amb: 0.6, hemi: 0.6, hemiC: 0x8090c0, bounce: 0x303040, exp: 1.4, fill: 0.28, rim: 0.6, glowK: 1.2, vol: 1.2, lightK: 0.7, vig: 0.5 }),
  'bridge.dawn': ship({ neb1: [0.6, 0.25, 0.1], neb2: [0.3, 0.1, 0.2], gain: 1.3, az: -1.5, el: 0.35, sun: 0xffb070, power: 2.4, hemiC: 0xffd0b0, bounce: 0x806050, rim: 0.6, flare: 0.5, rays: 0.5, streak: 0.6, high: [1.08, 1, 0.92] }),
  'bridge.alarm': ship({ neb1: [0.6, 0.2, 0.1], neb2: [0.3, 0.1, 0.1], az: -1.5, el: 0.4, sun: 0xff8060, power: 1.4, tint: [1, 0.6, 0.5], hemiC: 0xff9080, bounce: 0x603030, exp: 1.2, rim: 0.6, alarm: true, vig: 0.55 }),
  bay: cabin({ env: 'hangar', shadowR: 14 }),
  cabins: cabin({ zen: [0.22, 0.22, 0.32], hor: [0.18, 0.17, 0.24], ground: [0.08, 0.07, 0.1], sun: 0x90a0ff, power: 0.6, fog: 0x0a0a14, hemiC: 0x8088c0, bounce: 0x302838, amb: 0.9, hemi: 0.8, exp: 1.1, fill: 0.3, rim: 0.6, glowK: 1.1, vol: 1.4, vig: 0.5 }),
  'cabins.calm': cabin({ zen: [0.5, 0.42, 0.4], hor: [0.42, 0.34, 0.3], sun: 0xffd8b0, hemiC: 0xf0d8c8, exp: 1.0 }),
  orbit: { ...GRAD, zen: [0.01, 0.01, 0.03], hor: [0.36, 0.2, 0.16], ground: [0.2, 0.15, 0.13], stars: 1.5, neb1: [0.2, 0.1, 0.2], fog: 0x6a4a44, dens: 0.00025, fall: 0.003, fogSky: 2500, az: -1.2, el: 0.3, sun: 0xffc090, power: 3.2, bodies: [[-1.2, 0.3, 0.04, 0xffd0a0, 2], [-1.05, 0.26, 0.03, 0xffb080, 2]], disc: 0, shadowR: 40, glowK: 1.2, streak: 0.5, flare: 0.5, hemiC: 0xa0a0c0, bounce: 0x604840 },
  conservatory: ship({ az: -1.0, el: 0.8, power: 2.4, shadowR: 16, shadowK: 0.9, bounce: 0x608060, sat: 1.15, neb1: [0.2, 0.4, 0.8], neb2: [0.7, 0.3, 0.6] }),
  'conservatory.landed': { ...MAGRA, env: 'clean', envK: 0.5, weather: null, dens: 0.002, shadowR: 16, sat: 1.0, age: 0.5 },
  fall: { ...GRAD, zen: [0.08, 0.14, 0.35], hor: [0.75, 0.6, 0.6], ground: [0.4, 0.35, 0.35], fog: 0xa898a8, dens: 0.0003, fall: 0.002, fogY: -900, fogSky: 2500, az: -0.8, el: 0.6, sun: 0xffe0c8, power: 3.2, bodies: [[-0.8, 0.6, 0.035, 0xffe0c0, 2], [-0.65, 0.55, 0.025, 0xffc8a0, 2]], disc: 0, shadowR: 30, cloudAmb: 0.9, hemiC: 0xa0b0e0, fill: 0.15, rim: 0.3, bounce: 0x806868, sat: 1.1 },
  crater: MAGRA,
  'crater.dusk': { ...MAGRA, zen: [0.08, 0.07, 0.16], hor: [0.8, 0.36, 0.2], ground: [0.15, 0.1, 0.1], fog: 0x9a5a48, az: -1.57, el: 0.16, minEl: 0.22, sun: 0xff9050, power: 2.6, bodies: [[-1.64, 0.17, 0.05, 0xffa060, 2], [-1.48, 0.21, 0.035, 0xffc080, 2]], glow: 0.8, fogSun: 0.8, sat: 1.05, exp: 1.25, hemi: 0.8, hemiC: 0x9080b0, fill: 0.28, rim: 0.7, rays: 0.7 },
  'crater.night': { ...NIGHT, sky: 'grad', env: 'space', envK: 0.3, zen: [0.005, 0.008, 0.025], hor: [0.05, 0.06, 0.12], ground: [0.02, 0.02, 0.03], neb1: [0.25, 0.25, 0.6], stars: 3, el: 0.6, az: -2.2, dens: 0.006, fog: 0x141a30, power: 1.2, hemi: 1.1, age: 1.2, vol: 1.5, glow: 0 },
  'crater.dawn': { ...MAGRA, zen: [0.14, 0.16, 0.2], hor: [0.45, 0.45, 0.48], fog: 0x7a7c84, dens: 0.008, az: -0.5, el: 0.2, minEl: 0.5, shadowK: 0.7, sun: 0xd8d8e8, power: 1.4, bodies: [[-0.5, 0.2, 0.03, 0xd0d0e0, 2], [-0.38, 0.17, 0.02, 0xc0c0d0, 2]], sat: 0.6, exp: 1.3, hemi: 0.8 },
  tunnels: room({ env: 'old', zen: [0.2, 0.22, 0.26], hor: [0.16, 0.17, 0.2], ground: [0.07, 0.07, 0.08], sun: 0xa8c0e0, power: 0.8, fog: 0x0c0e14, dens: 0.03, hemiC: 0x8898b8, bounce: 0x303038, hemi: 1.0, exp: 1.6, fill: 0.3, rim: 0.6, shadowR: 12, age: 1.5, vol: 1.8, weather: 'motes', vig: 0.55 }),
  ocean: { ...OUT, az: -2.2, el: 0.55, power: 3.4, dens: 0.0006, fall: 0.004, fogSky: 3000, sat: 1.15, shadowR: 14, glowK: 0.6, bounce: 0x3080a0 },
  tunnel: cabin({ env: 'hangar', zen: [0.3, 0.35, 0.45], hor: [0.25, 0.3, 0.4], ground: [0.15, 0.17, 0.22], sun: 0xc0d8ff, power: 1.5, fog: 0x101828, dens: 0.0025, hemiC: 0xa0b8e0, bounce: 0x404860, exp: 0.95, hemi: 0.7, shadowR: 16, glowK: 1.0, bloom: 0.08, streak: 0.5, age: 0.6, contact: 0 }),
  'tunnel.escape': cabin({ env: 'hangar', zen: [0.4, 0.3, 0.25], hor: [0.32, 0.24, 0.2], ground: [0.18, 0.13, 0.1], sun: 0xffc890, power: 1.5, fog: 0x20140c, dens: 0.002, hemiC: 0xe0b090, bounce: 0x604030, exp: 1.05, hemi: 1.0, shadowR: 16, glowK: 1.3, bloom: 0.1, streak: 0.5, age: 1, contact: 0 }),
  factory: { ...SPACE, neb1: [0.5, 0.35, 0.2], neb2: [0.2, 0.3, 0.6], gain: 1.6, seed: 0.35, az: 1.1, el: 0.6, sun: 0xffe8c8, fog: 0x1a1620, dens: 0.00025, fall: 0, fogSun: 0, fogSky: 1500, shadowR: 20, envK: 0.2, hemi: 1.0, hemiC: 0xc0c8e8, fill: 0.4, rim: 0.8 },
  pitch: { ...OUT, az: -2.0, el: 0.7, tint: [1.05, 0.95, 1.1], sat: 1.2, bodies: [[-1.6, 0.45, 0.14, 0xc0a0ff, 1]], dens: 0.001 },
  office: deep({ vol: 1.0 }),
  'office.old': deep({ vol: 1.0, zen: [0.34, 0.26, 0.16], sun: 0xffc880, age: 1.5, sat: 1.05, high: [1.08, 1, 0.9] }),
  study: room({ env: 'old', zen: [0.4, 0.34, 0.3], hor: [0.32, 0.27, 0.24], sun: 0xffd0a0, exp: 1.2, vol: 1.1, weather: 'motes', age: 1.1 }),
  square: { ...OUT, sky: 'golden', az: -1.0, minEl: 0.35, gain: 1.2, sun: 0xffc890, power: 3.2, dens: 0.0008, fall: 0.006, fog: 0xc8a088, fogSun: 0.6, exp: 1.1, amb: 1.5, hemi: 0.6, hemiC: 0xb0b0d0, sat: 1.2, shadowR: 60, bounce: 0x907050, glowK: 0.8 },
  'catalogue.gold': { ...GRAD, env: 'clean', envK: 0.6, zen: [0.25, 0.15, 0.3], hor: [1.0, 0.65, 0.35], ground: [0.5, 0.35, 0.15], fog: 0xd8a060, dens: 0.002, az: -2.0, el: 0.4, sun: 0xffe0a0, power: 3.0, amb: 1.1, sat: 1.2, bodies: [[-1.2, 0.4, 0.15, 0xffe0a0, 1]], bounce: 0xc09040, bounceK: 0.6, weather: 'motes', age: 0.2, exp: 0.9 },
  'catalogue.meadow': { ...OUT, az: -2.0, el: 0.6, sat: 1.15, weather: 'petals' },
  'catalogue.gloom': { ...GRAD, zen: [0.03, 0.03, 0.07], hor: [0.26, 0.2, 0.34], ground: [0.08, 0.08, 0.1], fog: 0x3a3050, dens: 0.012, stars: 1.5, neb1: [0.3, 0.2, 0.5], az: -2.4, el: 0.4, sun: 0xa0a8ff, power: 1.8, disc: 0, exp: 1.6, hemi: 1.3, hemiC: 0x8080c0, fill: 0.3, rim: 0.8, bodies: [[-1.3, 0.35, 0.1, 0x8090ff, 3]], weather: 'ash', glowK: 1.2 },
  waiting: magra({ zen: [0.55, 0.5, 0.5], hor: [0.45, 0.4, 0.4], ground: [0.22, 0.18, 0.18], exp: 1.0, age: 0.4 }),
  banquet: magra({ zen: [0.5, 0.42, 0.4], hor: [0.42, 0.35, 0.32], ground: [0.2, 0.16, 0.14], sun: 0xffd8b0, exp: 1.05, age: 0.5, hemiC: 0xe0c8c0 }),
  'banquet.after': magra({ zen: [0.45, 0.32, 0.32], hor: [0.38, 0.27, 0.27], sun: 0xffc0a0, exp: 1.15, shadowR: 4, hemiC: 0xe0b8b0 }),
  compbay: magra({ env: 'hangar', zen: [0.25, 0.3, 0.38], hor: [0.2, 0.24, 0.3], ground: [0.08, 0.09, 0.12], sun: 0xa8c8ff, fog: 0x0c1018, dens: 0.014, hemiC: 0x90a8d0, bounce: 0x303848, exp: 1.4, hemi: 1.1, fill: 0.28, rim: 0.6, shadowR: 16, age: 1 }),
  'compbay.after': magra({ env: 'works', zen: [0.4, 0.35, 0.32], hor: [0.32, 0.28, 0.25], sun: 0xffb080, fog: 0x1a1410, dens: 0.018, hemiC: 0xc0b0a8, hemi: 1.2, exp: 1.6, fill: 0.28, rim: 0.6, shadowR: 16, age: 1.5, weather: 'embers', vol: 1.6 }),
};
export const lookFor = (set, look) => LOOKS[`${set}.${look}`] || LOOKS[set] || OUT;
