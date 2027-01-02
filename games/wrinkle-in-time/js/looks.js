// Lighting and grade for every place in the book.
const IN = { sky: 'grad', noSky: true, az: -0.7, el: 1.0, dens: 0.008, fall: 0, fogSun: 0, rays: 0, flare: 0, shadowR: 9, fill: 0.22, rim: 0.3, hemi: 0.9, amb: 1.3, exp: 1.3, power: 1.0, bloom: 0.09, shadowK: 0.6 };
const OUT = { sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.95, amb: 1.1, power: 3.2, shadowR: 22, fill: 0.14, rim: 0.25, lamp: 0, glowK: 0.25 };
const NIGHT = { sky: 'night', gain: 0.22, az: -2.0, minEl: 0.5, dens: 0.006, fall: 0.02, power: 1.0, sun: 0x8fa8ff, exp: 1.6, amb: 1.6, stars: 1.6, hemi: 0.9, hemiC: 0x6078b0, bounce: 0x101018, fill: 0.3, rim: 0.6, fogSun: 0.1, fog: 0x1c2840, flare: 0.1, rays: 0.2, glowK: 1.3, shadowR: 20, bloom: 0.1, shade: [0.9, 0.98, 1.15] };
const GREY = { sky: 'overcast', az: -2.2, minEl: 0.7, dens: 0.003, fall: 0.012, power: 1.3, sun: 0xdde4ee, exp: 1.2, amb: 1.6, fogSun: 0.1, rays: 0, flare: 0, sat: 0.75, hemi: 0.4, fill: 0.18, glowK: 0.3, shadowR: 24 };
const SPACE = { sky: 'space', az: -0.6, el: 0.3, power: 3, sun: 0xfff4e8, dens: 0, amb: 1.5, hemi: 0.4, hemiC: 0x8090c0, exp: 1.15, bloom: 0.12, streak: 0.8, flare: 0.7, rays: 0.2, shadowR: 30, fill: 0.25, rim: 0.5, liveSky: true, vig: 0.6 };
const URIEL = { ...OUT, az: -2.0, el: 0.5, tint: [1.0, 1.02, 1.05], sun: 0xffe2b0, power: 3.4, dens: 0.0009, sat: 1.18, high: [1.06, 1.01, 0.94], bodies: [[-1.2, 0.42, 0.09, 0xf0e8e0, 0], [-2.3, 0.6, 0.04, 0xd0d8f0, 0]], weather: 'petals', rays: 0.7, glowK: 0.5 };

const room = o => ({ ...IN, zen: [0.5, 0.4, 0.3], hor: [0.35, 0.27, 0.2], ground: [0.15, 0.1, 0.07], sun: 0xffc890, fog: 0x120c08, hemiC: 0xc8a080, bounce: 0x6a5040, pane: 0x203050, ...o });

export const LOOKS = {
  'attic.storm': room({ zen: [0.22, 0.24, 0.34], hor: [0.16, 0.16, 0.22], ground: [0.08, 0.07, 0.07], sun: 0x8098e0, power: 0.8, az: -1.3, el: 0.6, hemiC: 0x7080b0, hemi: 0.8, pane: 0x30406a, paneK: 1.4, exp: 1.5, storm: true, vig: 0.55, fog: 0x080a12 }),
  'home.night': room({ pane: 0x283860, paneK: 1.3, storm: true, power: 0.8, exp: 1.35 }),
  'home.day': room({ zen: [0.8, 0.8, 0.82], hor: [0.7, 0.65, 0.6], ground: [0.4, 0.33, 0.26], sun: 0xfff0d8, power: 1.6, az: -1.2, el: 0.8, hemiC: 0xf0e8e0, bounce: 0x908070, hemi: 1.3, pane: 0xa8c8f0, paneK: 2.2, lamp: 0.1, glowK: 0.2, exp: 1.15, fill: 0.16, lightK: 0.25, vig: 0.3 }),
  'home.dusk': room({ sun: 0xffa060, power: 1.2, az: -1.2, el: 0.6, pane: 0xe08850, paneK: 1.6, exp: 1.35, lightK: 0.9, hemi: 1.1 }),
  school: room({ zen: [0.8, 0.82, 0.82], hor: [0.7, 0.7, 0.66], ground: [0.4, 0.38, 0.34], sun: 0xf0f0e8, power: 1.4, hemiC: 0xd8e0e0, bounce: 0x888070, hemi: 1.5, pane: 0xb0c0d0, paneK: 1.8, lamp: 0.6, glowK: 0.6, exp: 1.2, sat: 0.9, shadowR: 12, lightK: 0.8, vig: 0.3 }),
  woods: { ...OUT, az: -2.4, el: 0.42, sun: 0xffd8a8, power: 3.2, dens: 0.006, fall: 0.03, fog: 0x8a90a0, fogSun: 0.9, rays: 0.8, amb: 1.8, exp: 1.3, hemi: 1.0, hemiC: 0xc0c8e0, bounce: 0x504030, fill: 0.25, weather: 'motes', shadowR: 24 },
  haunt: room({ zen: [0.34, 0.3, 0.28], hor: [0.28, 0.22, 0.18], sun: 0xffc090, power: 0.8, hemiC: 0xb0a090, pane: 0x80907a, paneK: 1.0, exp: 1.5, sat: 0.9, weather: 'motes', vig: 0.5 }),
  'yard.night': { ...NIGHT, az: -1.9, weather: 'fireflies', dens: 0.008, power: 1.4, hemi: 1.3, glowK: 0.9 },
  void: { sky: 'void', zen: [0.0, 0.0, 0.004], hor: [0.01, 0.01, 0.03], neb1: [0.05, 0.06, 0.2], neb2: [0.1, 0.03, 0.15], dens: 0, power: 0.6, sun: 0x8090ff, el: 0.8, amb: 1, hemi: 0.8, hemiC: 0x6070c0, exp: 1.3, fill: 0.4, rim: 1.0, bloom: 0.14, weather: 'gossamer', vig: 0.7, flare: 0, rays: 0 },
  'uriel.day': URIEL,
  'uriel.night': { ...NIGHT, sky: 'grad', zen: [0.01, 0.02, 0.07], hor: [0.08, 0.12, 0.26], ground: [0.02, 0.03, 0.05], neb1: [0.3, 0.2, 0.5], stars: 2.2, el: 0.6, az: -2, bodies: [[-1.3, 0.4, 0.12, 0xe0e8ff, 0], [-2.1, 0.55, 0.05, 0xffd0c0, 0]], dens: 0.0015, fog: 0x1a2648, power: 1.3, weather: 'fireflies', glowK: 1.2, hemi: 1.1 },
  flight: { ...URIEL, dens: 0.00045, fall: 0.004, fogSky: 3000, shadowR: 30, weather: null, az: -2.2, el: 0.4, flare: 0.6 },
  'summit.dusk': { ...OUT, sky: 'golden', az: 1.25, minEl: 0.22, gain: 1.25, tint: [1.08, 1.0, 0.95], sun: 0xffb070, power: 3.0, dens: 0.0008, fogY: -60, fall: 0.01, fogSun: 0.6, exp: 1.15, amb: 1.6, hemi: 0.6, hemiC: 0xb0a8c8, fill: 0.25, rim: 0.6, sat: 1.2, bodies: [[2.2, 0.3, 0.15, 0xfff4e8, 0]], rays: 0.6, glowK: 0.6, glow: 0.35, fog: 0xb88878, cloudAmb: 1.0, cloudK: 1.2, flare: 0.25 },
  'summit.night': { ...NIGHT, sky: 'grad', zen: [0.005, 0.008, 0.03], hor: [0.06, 0.07, 0.16], ground: [0.03, 0.03, 0.07], neb1: [0.25, 0.25, 0.6], stars: 3, el: 0.5, az: 1.3, dark: 1, darkAt: [-1.57, 0.22], liveSky: true, dens: 0.001, fog: 0x141a34, fogY: -60, power: 1.1, vig: 0.6, cloudK: 0.3, cloudAmb: 2.2 },
  flat: { sky: 'grad', zen: [0.9, 0.5, 0.2], hor: [1.2, 0.9, 0.5], ground: [0.3, 0.2, 0.3], power: 2, el: 0.8, dens: 0, exp: 0.9, sat: 1.5, con: 1.2, hemi: 1, fill: 0.4, flare: 0, rays: 0, flat: 1 },
  cave: { sky: 'grad', zen: [0.32, 0.33, 0.38], hor: [0.42, 0.42, 0.46], ground: [0.2, 0.2, 0.22], fog: 0x8a8c98, dens: 0.032, fall: 0.02, fogSun: 0, power: 0.9, sun: 0xc8c8e0, el: 1.1, az: 1.2, exp: 1.2, amb: 1, hemi: 0.6, hemiC: 0xa0a0b0, fill: 0.25, rim: 0.4, rays: 0, flare: 0, sat: 0.9, shadowR: 16, bloom: 0.1, glowK: 1 },
  'cosmos.galaxy': { ...SPACE, neb1: [0.2, 0.3, 0.9], neb2: [0.8, 0.3, 0.5], gain: 1.8, seed: 0.3 },
  'cosmos.song': { ...SPACE, neb1: [0.9, 0.5, 0.25], neb2: [0.3, 0.6, 0.8], gain: 2.0, seed: 0.15, bloom: 0.16 },
  'cosmos.earth': { ...SPACE, neb1: [0.1, 0.15, 0.5], neb2: [0.4, 0.15, 0.3], gain: 1.2, seed: 0.6, az: 0.4, el: 0.25, planet: 'earth' },
  'cosmos.dark': { ...SPACE, neb1: [0.2, 0.25, 0.8], neb2: [0.7, 0.3, 0.5], gain: 1.8, seed: 0.8, dark: 1, darkAt: [-1.57, 0.05] },
  'cosmos.clear': { ...SPACE, neb1: [0.25, 0.35, 1.0], neb2: [0.9, 0.5, 0.4], gain: 2.2, seed: 0.8, dark: 1, darkAt: [-1.57, 0.05], burst: 0.75 },
  camazotz: { ...GREY, dens: 0.0022, sat: 0.62, con: 1.1, shade: [0.95, 1.0, 1.05], high: [1, 1, 1], leaf: 0xc8c8c0, wind: 0.2, glowK: 0.6 },
  'camazotz.dome': { ...GREY, tint: [0.8, 0.7, 1.1], gain: 0.7, sun: 0xb0a0ff, power: 1.6, fog: 0x40385a, dens: 0.006, sat: 0.8, exp: 1.7, glowK: 1.3, hemi: 1.2, hemiC: 0x8070c0, fill: 0.25, rim: 0.5, bloom: 0.12 },
  'camazotz.night': { ...NIGHT, gain: 0.12, stars: 0.3, dens: 0.008, sat: 0.6, glowK: 1.2, fog: 0x141a26, power: 0.9 },
  central: room({ zen: [0.26, 0.34, 0.32], hor: [0.2, 0.26, 0.25], ground: [0.08, 0.1, 0.1], sun: 0xb0d0c8, power: 0.9, fog: 0x0c1614, dens: 0.012, hemiC: 0x90b0a8, hemi: 1.3, bounce: 0x283030, exp: 1.6, shadowR: 16, sat: 0.95, fill: 0.28, rim: 0.5, bloom: 0.12, vig: 0.55 }),
  corridor: room({ zen: [0.6, 0.65, 0.7], hor: [0.45, 0.5, 0.55], ground: [0.25, 0.27, 0.3], sun: 0xe8f0ff, power: 1.0, fog: 0x8090a0, dens: 0.012, hemiC: 0xc0d0e0, bounce: 0x606870, exp: 1.0, sat: 0.85, shadowR: 12, fill: 0.18, glowK: 0.8, shade: [0.94, 1, 1.08] }),
  dome: room({ zen: [0.16, 0.08, 0.2], hor: [0.14, 0.06, 0.12], ground: [0.05, 0.02, 0.04], sun: 0xc080ff, power: 0.9, fog: 0x12060f, dens: 0.02, hemiC: 0x9060b0, bounce: 0x301018, exp: 1.6, shadowR: 18, fill: 0.3, rim: 0.7, bloom: 0.14, vig: 0.6, weather: 'embers' }),
  ixchel: { ...GREY, tint: [1.05, 0.98, 0.92], sun: 0xfff0e0, dens: 0.007, fall: 0.03, sat: 0.85, power: 1.1, fog: 0x8a8888, weather: 'ash', hemi: 0.6, fill: 0.22, exp: 1.25 },
  'den.night': room({ zen: [0.2, 0.14, 0.1], hor: [0.18, 0.12, 0.08], ground: [0.08, 0.05, 0.03], sun: 0xffa868, power: 0.6, fog: 0x100a06, dens: 0.03, exp: 1.5, hemiC: 0xb08060, fill: 0.3, rim: 0.6, weather: 'motes', vig: 0.6 }),
  'den.day': room({ zen: [0.45, 0.4, 0.36], hor: [0.35, 0.3, 0.26], ground: [0.15, 0.12, 0.1], sun: 0xffe0c0, power: 1.1, fog: 0x2a2420, dens: 0.02, exp: 1.3, hemiC: 0xc8b8a8, fill: 0.25, rim: 0.5, weather: 'motes', sat: 0.85 }),
  council: { sky: 'grad', zen: [0.5, 0.5, 0.52], hor: [0.7, 0.66, 0.62], ground: [0.2, 0.18, 0.16], az: -2.2, el: 0.6, power: 2.4, sun: 0xffe8d0, fog: 0x8a847e, dens: 0.012, fall: 0.02, fogSun: 0.4, exp: 1.1, amb: 0.9, hemi: 0.6, hemiC: 0xc0b8b0, fill: 0.22, rim: 0.5, sat: 0.85, rays: 0.6, flare: 0, shadowR: 24, weather: 'motes', bloom: 0.1 },
  vision: room({ exp: 1.3, vig: 0.8 }),
};
export const lookFor = (set, look) => LOOKS[`${set}.${look}`] || LOOKS[set] || OUT;
