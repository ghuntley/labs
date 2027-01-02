// Lighting and grade for every place and hour in the story.
// az is the compass bearing of the sun: -1.57 lies ahead (-z), 0 to the right (+x).
import { LOOKS as AREA } from './areas/index.js';

const IN = { env: 'hearth', age: 0.4, haze: 0.012, sky: 'grad', noSky: true, az: -0.7, el: 1.0, dens: 0.008, fall: 0, fogSun: 0, rays: 0, flare: 0, shadowR: 9, fill: 0.22, rim: 0.3, hemi: 0.9, amb: 1.3, exp: 1.3, power: 1.0, bloom: 0.09, shadowK: 0.6 };
const OUT = { air: 'clear', vol: 0.0025, age: 0.55, moss: 0.2, bounce: 0x3a4030, sky: 'day', az: -2.3, el: 0.75, dens: 0.0012, fall: 0.01, exp: 0.95, amb: 1.1, power: 3.2, shadowR: 24, fill: 0.14, rim: 0.25, lamp: 0, glowK: 0.25 };
const GREY = { air: 'grey', vol: 0.003, age: 0.6, moss: 0.2, bounce: 0x3a3a38, sky: 'overcast', az: -2.2, minEl: 0.7, dens: 0.003, fall: 0.012, power: 1.3, sun: 0xdde4ee, exp: 1.25, amb: 1.6, fogSun: 0.1, rays: 0, flare: 0, sat: 0.85, hemi: 0.5, fill: 0.2, rim: 0.3, glowK: 0.4, shadowR: 24, lamp: 0.4 };
const GOLDEN = { ...OUT, air: 'low', vol: 0.003, sky: 'golden', az: -1.9, el: 0.043, minEl: 0.22, gain: 1.1, tint: [1.2, 1.0, 0.82], sun: 0xffb070, power: 3.0, dens: 0.0016, fogSun: 0.6, exp: 1.15, amb: 1.6, hemi: 0.6, hemiC: 0xb0a8c8, fill: 0.25, rim: 0.6, sat: 1.1, rays: 0.6, glowK: 0.7, glow: 0.35, fog: 0xb88878, cloudAmb: 1.0, cloudK: 1.2, flare: 0.25, lamp: 0.6 };
const DUSK = { ...GOLDEN, air: 'dusk', sky: 'dusk', tint: [0.95, 0.9, 1.05], gain: 0.8, sun: 0xff9a70, power: 1.9, minEl: 0.25, fog: 0x5c5470, dens: 0.0024, fogSun: 0.35, exp: 1.45, amb: 1.8, hemi: 1.0, hemiC: 0x8890c8, fill: 0.3, rim: 0.7, sat: 1.0, rays: 0.3, glowK: 1.0, lamp: 1, stars: 0.5, flare: 0.1, shade: [0.92, 0.96, 1.12] };
const DAWN = { ...GOLDEN, air: 'low', sky: 'dawn', tint: [1.15, 1.0, 0.92], gain: 1.0, sun: 0xffc890, power: 2.6, fog: 0xa8a0a8, dens: 0.002, fogSun: 0.5, sat: 1.0, hemiC: 0xa8b8d8, glowK: 0.6 };
const NIGHT = { air: 'night', vol: 0.002, age: 0.5, moss: 0.1, sky: 'night', gain: 0.22, az: -2.0, minEl: 0.5, dens: 0.004, fall: 0.02, power: 1.2, sun: 0x8fa8ff, exp: 1.6, amb: 1.6, stars: 1.8, hemi: 1.0, hemiC: 0x6078b0, bounce: 0x181820, fill: 0.32, rim: 0.65, fogSun: 0.1, fog: 0x1c2840, flare: 0.1, rays: 0.2, glowK: 1.3, lamp: 1.2, shadowR: 22, bloom: 0.1, shade: [0.9, 0.98, 1.15], vig: 0.5 };
const RAIN = { ...GREY, tint: [0.62, 0.68, 0.8], gain: 0.6, sun: 0xa8b8d8, power: 1.1, fog: 0x3a4250, dens: 0.008, fall: 0.012, exp: 1.55, hemi: 0.9, hemiC: 0x8898b8, fill: 0.3, rim: 0.55, weather: 'rain', wet: 0.8, wind: 2.2, glowK: 1.2, lamp: 1, sat: 0.8, con: 1.1, vig: 0.55, storm: true };
const HAZE = { ...OUT, air: 'haze', sky: 'hazy', moss: 0, age: 0.9, tint: [1.25, 1.0, 0.7], gain: 0.95, sun: 0xffd8a0, power: 2.8, el: 0.6, fog: 0xb89a70, dens: 0.0035, fall: 0.008, fogSun: 0.4, exp: 1.05, hemi: 0.6, hemiC: 0xd8c0a0, bounce: 0x806040, weather: 'dust', sat: 0.95, fill: 0.2, rays: 0.3 };
const SPACE = { env: 'studio', envK: 0.2, envMix: 0.7, vol: 0, haze: 0.004, grime: 0, age: 0.35, rimW: 0.3, sky: 'space', az: -0.6, el: 0.35, minEl: -1, power: 3.4, sun: 0xfff4e8, dens: 0, amb: 1.6, hemi: 0.9, hemiC: 0x8090c0, bounce: 0x202838, exp: 1.25, bloom: 0.12, streak: 0.7, flare: 0.6, rays: 0.2, shadowR: 40, fill: 0.28, rim: 0.6, liveSky: true, vig: 0.55, centred: true, glowK: 1.2, neb1: [0.05, 0.08, 0.2], neb2: [0.14, 0.07, 0.1], gain: 1 };

const room = o => ({ ...IN, zen: [0.5, 0.4, 0.3], hor: [0.35, 0.27, 0.2], ground: [0.15, 0.1, 0.07], sun: 0xffc890, fog: 0x120c08, hemiC: 0xc8a080, bounce: 0x6a5040, pane: 0x203050, ...o });
const day = o => room({ env: 'home', age: 0.3, zen: [0.8, 0.8, 0.82], hor: [0.7, 0.65, 0.6], ground: [0.4, 0.33, 0.26], sun: 0xfff0d8, power: 1.6, az: -1.2, el: 0.8, hemiC: 0xf0e8e0, bounce: 0x908070, hemi: 1.3, pane: 0xa8c8f0, paneK: 2.2, lamp: 0.2, glowK: 0.6, exp: 1.15, fill: 0.16, lightK: 0.3, vig: 0.3, ...o });
const night = o => room({ env: 'dark', age: 0.3, zen: [0.2, 0.22, 0.32], hor: [0.15, 0.15, 0.22], ground: [0.07, 0.07, 0.08], sun: 0x8098e0, power: 0.8, az: -1.3, el: 0.6, hemiC: 0x7080b0, hemi: 0.9, pane: 0x283860, paneK: 1.4, exp: 1.55, vig: 0.55, fog: 0x080a12, fill: 0.3, rim: 0.5, ...o });
const deck = o => room({ env: 'station', age: 0.45, haze: 0.014, zen: [0.5, 0.56, 0.64], hor: [0.38, 0.42, 0.48], ground: [0.18, 0.2, 0.23], sun: 0xe0ecff, power: 1.1, fog: 0x10161e, dens: 0.01, hemiC: 0xb0c4dc, bounce: 0x505860, hemi: 1.1, exp: 1.2, sat: 0.95, shadowR: 12, fill: 0.22, rim: 0.45, glowK: 1, shade: [0.93, 1, 1.08], vig: 0.45, ...o });
const cellar = o => room({ env: 'cellar', age: 0.9, haze: 0.02, zen: [0.36, 0.32, 0.28], hor: [0.3, 0.26, 0.22], ground: [0.12, 0.1, 0.08], sun: 0xffc890, power: 0.9, fog: 0x120e0c, dens: 0.02, hemiC: 0xc0a890, bounce: 0x403428, hemi: 1.2, exp: 1.6, fill: 0.3, rim: 0.6, vig: 0.55, weather: 'motes', ...o });
const cabin = o => room({ env: 'clinic', envK: 0.9, age: 0.15, grime: 0, floorY: -40, vol: 0.002, volReach: 60, haze: 0.005, centred: true, rimW: 0.2, contact: 0.4, zen: [0.75, 0.8, 0.88], hor: [0.65, 0.7, 0.78], ground: [0.45, 0.5, 0.58], sun: 0xf4f8ff, az: 0.8, el: 0.9, fog: 0x8090a0, dens: 0.004, hemiC: 0xd8e4f4, bounce: 0x9098a8, hemi: 1.3, exp: 1.1, shadowR: 20, shadowK: 0.6, fill: 0.3, rim: 0.7, bloom: 0.1, glowK: 0.9, vig: 0.4, power: 2.0, ...o });
const space = o => ({ ...SPACE, ...o });
// An interior open to space.
const port = o => deck({ env: 'hangar', envK: 0.3, envMix: 0.8, vol: 0.002, noSky: false, sky: 'space', zen: undefined, hor: undefined, ground: undefined, neb1: [0.06, 0.09, 0.22], neb2: [0.16, 0.08, 0.1], gain: 1, seed: 0.4, az: -1.2, el: 0.35, power: 2.2, sun: 0xfff0e0, amb: 2.2, hemi: 1.6, exp: 1.35, dens: 0.004, fogMax: 0.12, fogSky: 30, shadowR: 14, fill: 0.32, rim: 0.7, centred: true, ...o });

const TIMES = { day: OUT, overcast: GREY, sunset: GOLDEN, dusk: DUSK, dawn: DAWN, night: NIGHT, rain: RAIN, haze: HAZE,
  winter: { ...DUSK, sky: 'dusk', fogSkyK: 0.3, tint: [0.7, 0.8, 1.1], gain: 0.7, sun: 0xa8b8ff, power: 1.5, fog: 0x4a5670, dens: 0.003, hemiC: 0x90a8e0, hemi: 1.2, weather: 'snow', sat: 0.8, moss: 0, leaf: 0x8090a0, bounce: 0x8090a8, stars: 1.2, exp: 1.3 },
  dream: { ...GREY, tint: [1.1, 0.95, 1.05], gain: 0.9, sun: 0xffe0e8, power: 1.8, fog: 0x9a90a8, dens: 0.02, fall: 0.01, exp: 1.35, hemi: 1.0, hemiC: 0xd0c0e0, weather: 'snow', wind: 2, glowK: 1.1, lamp: 1, bloom: 0.14, fill: 0.3, rim: 0.6, moss: 0, vig: 0.6, sat: 0.9 },
  chaos: { ...OUT, air: 'low', moss: 0, env: 'night', envMix: 0.3, sky: 'grad', zen: [0.05, 0.02, 0.06], hor: [0.6, 0.22, 0.12], ground: [0.15, 0.06, 0.05], neb1: [0.5, 0.2, 0.3], stars: 1.2, az: -1.8, el: 0.3, power: 2.6, sun: 0xff9060, glow: 0.5, bodies: [[-1.8, 0.3, 0.07, [1, 0.45, 0.2], 2], [-1.1, 0.45, 0.035, [0.5, 0.7, 1], 2], [-2.4, 0.18, 0.05, [1, 0.8, 0.5], 2]], fog: 0x6a3028, dens: 0.0025, fall: 0.01, exp: 1.25, amb: 1.4, hemi: 0.9, hemiC: 0xc090a0, bounce: 0x502018, fill: 0.28, rim: 0.7, weather: 'embers', glowK: 1, bloom: 0.12, flat: 0.06, fogSun: 0.3 },
  stable: { ...OUT, air: 'low', moss: 0, env: 'hall', envMix: 0.3, sky: 'grad', zen: [0.12, 0.16, 0.3], hor: [0.85, 0.6, 0.38], ground: [0.25, 0.18, 0.12], az: -2.0, el: 0.4, power: 3, sun: 0xffd0a0, glow: 0.4, bodies: [[-2.0, 0.4, 0.06, [1, 0.8, 0.55], 2]], fog: 0xa08060, dens: 0.0018, fall: 0.01, exp: 1.05, amb: 1.3, hemi: 0.8, hemiC: 0xc0b0b0, bounce: 0x604830, fill: 0.22, rim: 0.5, weather: 'dust', glowK: 0.8, flat: 0.05 },
};
const ROAD = { shadowR: 40, dens: 0.0011, vol: 0.0012, fogSky: 2500, fall: 0.006 };
const VOID = { ...SPACE, env: 'dark', envK: 0.25, neb1: [0.03, 0.06, 0.16], neb2: [0.08, 0.05, 0.14], gain: 0.8, flare: 0, rays: 0, hemi: 1.2, bloom: 0.14 };

const LOOKS = {
  'wasteland.chaos': TIMES.chaos, 'wasteland.stable': TIMES.stable, 'snowfield.dream': TIMES.dream, 'eden.winter': TIMES.winter,
  stone: { ...DUSK, air: false, az: 2.5, minEl: 0.4, power: 1.6, sun: 0xffb080, shadowR: 14, centred: true, dens: 0.003, fall: 0.01, vol: 0.002, floorY: -10, grime: 0, weather: 'motes', fog: 0x6a5a70, exp: 1.4, amb: 1.2, hemi: 0.7, vig: 0.55 },
  graveyard: { ...DUSK, az: -1.3, weather: 'fireflies', moss: 0.5, dens: 0.004, stars: 1.2 },
  'graveyard.rain': { ...RAIN, weather: 'storm', gain: 0.45, fog: 0x262c38, dens: 0.012, moss: 0.3, age: 1 },
  'graveyard.dawn': { ...DAWN, az: -0.9, moss: 0.2, age: 0.9, wet: 0.3, fogSun: 0.3, dens: 0.0015 },
  deck: { ...NIGHT, az: -1.9, dens: 0.0012, fall: 0.01, shadowR: 30, power: 1.5, hemi: 1.2, wind: 2 },
  shipyard: { ...DUSK, sky: 'evening', gain: 0.6, tint: [0.85, 0.8, 1.0], az: -2.2, shadowR: 40, age: 1, moss: 0, dens: 0.002 },
  command: deck({ env: 'studio', haze: 0.02, zen: [0.24, 0.3, 0.38], hor: [0.18, 0.22, 0.28], ground: [0.07, 0.08, 0.1], sun: 0xa0b8f0, power: 1.0, hemiC: 0x8098b8, bounce: 0x283040, exp: 1.8, amb: 1.7, fill: 0.3, rim: 0.7, vig: 0.6, bloom: 0.12, dens: 0.015, fog: 0x080c12, shadowR: 14 }),
  courtyard: { ...OUT, sky: 'fair', az: 1.2, el: 0.85, fog: 0xb0b0b0, dens: 0.003, tint: [1.05, 1.0, 0.95], sat: 0.95, age: 0.8, amb: 1.4, hemi: 0.6, exp: 1.1, fill: 0.2 },
  'courtyard.dusk': { ...DUSK, sky: 'golden', gain: 0.6, tint: [0.9, 0.8, 1.0], age: 0.8, dens: 0.004, exp: 1.7, hemi: 1.3 },
  orrery: { ...VOID, noDisc: true, neb1: [0.02, 0.08, 0.14], neb2: [0.02, 0.04, 0.1], gain: 0.7, el: 0.8 },
  flat: room({ env: 'home', pane: 0x30406a, paneK: 1.4, exp: 1.4, hemi: 1.1, fill: 0.28, rim: 0.45 }),
  basement: night({ env: 'cellar', age: 1, haze: 0.03, vol: 0.004, exp: 1.8, hemi: 1.3, fill: 0.36, rim: 0.8, weather: 'motes', vig: 0.65, dens: 0.02 }),
  'basement.den': cellar({ exp: 1.6, sun: 0xffa060 }),
  street: { ...OUT, moss: 0, az: 0.5, el: 0.8, airK: { ratio: 3 }, dens: 0.0015, shadowR: 30, amb: 1.5, hemi: 0.7, exp: 1.1, fill: 0.22 },
  bunker: cellar({ env: 'works', zen: [0.34, 0.36, 0.32], hor: [0.28, 0.3, 0.26], hemiC: 0xb0b8a8, sun: 0xffe0b0, fog: 0x0e100e, sat: 0.85 }),
  'bunker.modern': deck({ env: 'works', age: 0.6, sun: 0xfff0d8, hemiC: 0xd0c8b8, zen: [0.55, 0.52, 0.48], hor: [0.42, 0.4, 0.36], exp: 1.3 }),
  hospital: deck({ env: 'clinic', age: 0.2, haze: 0.006, zen: [0.8, 0.84, 0.86], hor: [0.7, 0.74, 0.76], ground: [0.4, 0.42, 0.44], sun: 0xf0f8ff, hemiC: 0xe0ecf0, bounce: 0x889098, hemi: 1.1, amb: 1.0, exp: 0.95, vig: 0.3, pane: 0xb0c8e0, paneK: 1.8, shadowR: 9 }),
  'hospital.sunset': room({ env: 'clinic', age: 0.2, vol: 0.006, sun: 0xffa050, power: 2.2, az: 3.0, el: 0.35, pane: 0xf09050, paneK: 2.2, exp: 1.35, hemi: 1.1, lightK: 0.5, rim: 0.7, fill: 0.26 }),
  convoy: { ...DUSK, ...ROAD, dens: 0.0016 },
  plane: night({ env: 'station', age: 0.1, grime: 0.2, sun: 0xffd8b0, power: 0.8, hemiC: 0xa0a0b8, exp: 1.6, fill: 0.34, rim: 0.6 }),
  sky: { ...NIGHT, air: false, sky: 'grad', env: 'night', envMix: 0.5, zen: [0.003, 0.006, 0.02], hor: [0.04, 0.06, 0.12], ground: [0.04, 0.06, 0.12], neb1: [0.08, 0.12, 0.25], az: -1.5, el: 0.28, glow: 0.15, dens: 0.0003, fall: 0.002, fogY: -200, fogSky: 3000, fog: 0x2c3c60, cloudK: 2.5, cloudAmb: 9, power: 2.2, exp: 2.0, bodies: [[-1.5, 0.28, 0.045, 0xe8ecff, 0]], stars: 2.4, vol: 0, flare: 0 },
  'snowfield.night': { ...NIGHT, weather: 'snow', dens: 0.008, power: 1.3, exp: 1.5 },
  snowroad: { ...GREY, ...ROAD, dens: 0.0016, weather: 'snow', power: 1.8, exp: 1.15, sat: 0.9, moss: 0, leaf: 0xa0b0b0 },
  plaza: { ...NIGHT, dens: 0.0025, shadowR: 30, power: 1.4, hemi: 1.2, moss: 0, glowK: 0.7 },
  'plaza.day': { ...OUT, moss: 0, az: 1.2, el: 0.7, shadowR: 30, amb: 1.4, hemi: 0.6, exp: 1.05 },
  hall: room({ env: 'hall', age: 0.2, haze: 0.012, vol: 0.003, volReach: 50, zen: [0.6, 0.52, 0.4], hor: [0.45, 0.38, 0.3], ground: [0.18, 0.15, 0.12], sun: 0xffe0b0, power: 1.6, el: 1.1, hemiC: 0xd8c8b0, hemi: 1.3, exp: 1.3, shadowR: 24, fill: 0.3, rim: 0.6, dens: 0.006, fog: 0x1a1610 }),
  'hall.future': deck({ env: 'hall', age: 0.1, vol: 0.003, volReach: 50, power: 1.6, el: 1.1, shadowR: 24, exp: 1.35, hemi: 1.4, fill: 0.3, rim: 0.7, dens: 0.006 }),
  office: day({ env: 'gallery', lightK: 0.6, lamp: 0.5, exp: 1.0, amb: 1.0 }),
  lab: deck({ env: 'clinic', age: 0.25, haze: 0.01, zen: [0.6, 0.66, 0.72], hor: [0.5, 0.55, 0.6], ground: [0.25, 0.27, 0.3], hemi: 1.3, exp: 1.2 }),
  bamboo: { ...NIGHT, sky: 'grad', env: 'night', envMix: 0.5, zen: [0.01, 0.02, 0.05], hor: [0.06, 0.1, 0.16], ground: [0.02, 0.03, 0.03], neb1: [0.1, 0.15, 0.3], az: -1.57, el: 0.75, bodies: [[-1.57, 0.75, 0.06, 0xe8f0ff, 0]], stars: 2, dens: 0.016, vol: 0.008, volReach: 50, power: 2.0, weather: 'fireflies', moss: 0.5, fog: 0x14202c, hemi: 1.3, exp: 1.8, leaf: 0x90c0a0 },
  orbit: space({ seed: 0.1, az: 0.6 }),
  desert: { ...DAWN, moss: 0, az: -1.57, bounce: 0x806040, dens: 0.0012, weather: 'dust' },
  'desert.dusk': { ...DUSK, moss: 0, az: -1.57, dens: 0.0012, stars: 1.5 },
  'desert.night': { ...NIGHT, moss: 0, dens: 0.002, bloom: 0.14, shadowR: 30, glowK: 2.2, exp: 1.4 },
  eden: { ...OUT, az: -2.1, el: 0.6, dens: 0.0007, sat: 1.12, weather: 'motes' },
  'eden.sunset': { ...GOLDEN, sky: 'evening', az: -2.5, dens: 0.0007, fogSun: 0.4 },
  villa: day({ env: 'hearth', lightK: 0.6, lamp: 0.6, shadowR: 12, exp: 1.2 }),
  'villa.rain': room({ env: 'hearth', storm: true, zen: [0.36, 0.3, 0.28], hor: [0.28, 0.23, 0.2], sun: 0xffc090, power: 0.9, pane: 0x405070, paneK: 1.5, exp: 1.5, hemi: 1.2, fill: 0.3, rim: 0.55, shadowR: 12, vig: 0.5 }),
  lake: { ...OUT, sky: 'clear', ...ROAD, az: 0.6, el: 0.6, dens: 0.0006, sat: 1.12, hemi: 0.5 },
  forestroad: { ...OUT, ...ROAD, az: -2.2, el: 0.5, sun: 0xffe0b8, dens: 0.0022, fall: 0.012, fog: 0x98a4b4, fogSun: 0.5, vol: 0.004, amb: 1.6, exp: 1.15, hemi: 0.8, hemiC: 0xc0c8e0, moss: 0.5 },
  snowline: { ...GOLDEN, sky: 'evening', az: -0.5, dens: 0.0004, moss: 0, fogY: -100, weather: 'snow', wind: 1.5, fogSun: 0.3, exp: 1.0 },
  gallery: room({ env: 'gallery', age: 0.25, haze: 0.015, vol: 0.003, zen: [0.4, 0.33, 0.28], hor: [0.3, 0.25, 0.2], sun: 0xffd0a0, power: 1.0, el: 1.1, hemi: 1.1, exp: 1.5, shadowR: 18, fill: 0.3, rim: 0.6, vig: 0.55, dens: 0.012 }),
  launch: { ...NIGHT, az: 0.8, flare: 0, dens: 0.0006, fall: 0.004, shadowR: 60, moss: 0, fogSky: 2500, vol: 0.0005, haze: 0.0005 },
  'launch.overcast': { ...GREY, dens: 0.002, moss: 0, shadowR: 30 },
  stars: space({ seed: 0.55, gain: 0.9, neb1: [0.04, 0.07, 0.2], neb2: [0.1, 0.05, 0.12], flare: 0, rays: 0, az: 1.4, el: 1.1, noDisc: true, streak: 0.4 }),
  study: day({ env: 'hearth', sun: 0xffd8a8, vol: 0.005, weather: 'motes', lightK: 0.6, lamp: 0.6, exp: 1.05, amb: 1.0, pane: 0xd8c0a0 }),
  ascent: { ...OUT, sky: 'clear', dens: 0.0003, fall: 0.002, fogY: -300, fogSky: 3000, shadowR: 40, az: -0.8, el: 0.5, centred: true, vol: 0 },
  'ascent.orbit': space({ seed: 0.2, az: -0.8, el: 0.4 }),
  deep: space({ seed: 0.8, gain: 1.0, az: 0.4, el: 0.5, hemi: 1.3 }),
  'deep.insight': { ...VOID, noDisc: true, gain: 1.1, neb1: [0.04, 0.14, 0.3], neb2: [0.1, 0.2, 0.35], seed: 0.3, weather: 'bubbles', dens: 0.004, fog: 0x02060c, fall: 0, fogSun: 0, fogMax: 0.6, vig: 0.8, shade: [0.85, 1, 1.2] },
  sun: space({ az: -1.57, el: 0.1, power: 4, sun: 0xffd8a0, flare: 0.2, rays: 0.3, bloom: 0.14, gain: 0.6, noDisc: true }),
  elevator: { ...OUT, sky: 'clear', dens: 0.0003, fall: 0.002, fogY: -300, fogSky: 3000, shadowR: 30, centred: true, vol: 0 },
  'elevator.orbit': space({ seed: 0.25, az: -0.5 }),
  fusion: { ...OUT, sky: 'fair', weather: 'petals', sat: 1.1, dens: 0.001, az: 1.0, el: 0.7, amb: 1.4, hemi: 0.6, exp: 1.1 },
  station: space({ seed: 0.35, az: -1.0, el: 0.02, minEl: 0.1, shadowR: 60 }),
  mind: { ...VOID, sky: 'void', env: 'neon', envK: 0.2, zen: [0.005, 0.008, 0.02], hor: [0.02, 0.03, 0.06], neb1: [0.1, 0.15, 0.3], neb2: [0.2, 0.15, 0.3], weather: 'gossamer', bloom: 0.16, power: 1 },
  balcony: { ...NIGHT, dens: 0.0015, moss: 0, power: 1.5, hemi: 1.3 },
  mercury: space({ sky: 'space', az: -1.4, el: 0.08, minEl: 0.12, power: 3, sun: 0xfff0d8, centred: false, shadowR: 60, gain: 0.5, hemi: 0.7, exp: 1.3, bodies: [[-1.4, 0.1, 0.09, [1, 0.85, 0.6], 2]], grime: 0.3, noDisc: true }),
  ward: cabin({ env: 'clinic', power: 1.3, exp: 0.8, amb: 1.0, hemi: 1.0, grime: 0.2, floorY: 0, centred: false, shadowR: 12, vol: 0.002, pane: 0xa8d0f0, paneK: 2, dens: 0.004, fog: 0x606870, fogMax: 0.3 }),
  'ward.home': cabin({ env: 'home', power: 1.3, exp: 1.05, grime: 0.2, floorY: 0, centred: false, shadowR: 12, sun: 0xffe0c0, hemiC: 0xe0d0c0, zen: [0.7, 0.62, 0.55], hor: [0.6, 0.52, 0.45], pane: 0xa8c0e0, paneK: 1.8, fog: 0x504840, fogMax: 0.3 }),
  city: { ...OUT, dens: 0.0008, fall: 0.003, fogSky: 2500, glowK: 0.8, sat: 1.15, shadowR: 36, az: 1.3, el: 0.9, moss: 0, vol: 0.001, volReach: 80, amb: 1.4, hemi: 0.6, exp: 1.1 },
  'city.chaos': { ...GREY, air: 'dusk', sky: 'grad', env: 'works', envMix: 0.4, zen: [0.35, 0.3, 0.3], hor: [0.6, 0.4, 0.3], ground: [0.2, 0.15, 0.12], sun: 0xffb080, fog: 0x6a5048, dens: 0.006, fall: 0.004, el: 1.0, power: 1.6, weather: 'embers', glowK: 1.1, sat: 0.8, moss: 0, age: 1, exp: 1.15, shadowR: 30, hemi: 0.9, con: 1.12 },
  fleetcmd: port({ sun: 0xffc890, power: 2.4, az: -1.3, el: 0.3, hemiC: 0xd0b8a0, age: 0.15 }),
  jupiter: space({ seed: 0.45, az: 1.3, el: 0.6, flare: 0.3, hemiC: 0xc0a890, bounce: 0x604030, hemi: 1.1, shadowR: 80, neb1: [0.08, 0.07, 0.14], neb2: [0.16, 0.1, 0.06] }),
  sphere: cabin({ power: 1.4, exp: 0.85, amb: 1.0, hemi: 0.9, con: 1.1, vig: 0.45 }),
  'sphere.stars': port({ centred: true, grime: 0, floorY: -40, gain: 1.4, seed: 0.7, shadowR: 16, dens: 0, age: 0.1 }),
  'sphere.dim': cabin({ env: 'dark', zen: [0.2, 0.22, 0.3], hor: [0.16, 0.17, 0.24], ground: [0.08, 0.08, 0.12], sun: 0x90a0d0, power: 1.0, hemiC: 0x7080a8, bounce: 0x303848, fog: 0x0a0c14, dens: 0.01, exp: 2.0, fill: 0.5, rim: 1.2, vig: 0.6, lightK: 1.2, sat: 0.8 }),
  'sphere.assembly': cabin({ shadowR: 30, dens: 0.004, fog: 0x405068, power: 1.4, zen: [0.5, 0.56, 0.68], hor: [0.42, 0.48, 0.6], ground: [0.25, 0.3, 0.4], exp: 0.8, amb: 0.9, hemi: 0.9 }),
  desertroad: { ...HAZE, ...ROAD, dens: 0.0022 },
  'desertroad.sunset': { ...GOLDEN, sky: 'evening', ...ROAD, moss: 0, az: -1.7, weather: 'dust', age: 0.9 },
  village: { ...HAZE, dens: 0.003 },
  'village.night': { ...NIGHT, moss: 0, age: 0.9, dens: 0.002, power: 1.0, exp: 1.4, gain: 0.15, vol: 0.0008, haze: 0.001 },
  'village.overcast': { ...GREY, moss: 0, age: 0.9, weather: 'ash' },
  'village.rain': { ...RAIN, moss: 0, age: 0.9 },
  neptune: space({ seed: 0.65, az: 0.3, el: 0.25, hemiC: 0x7090e0, bounce: 0x203060, neb1: [0.04, 0.1, 0.3], neb2: [0.05, 0.15, 0.25], dens: 0.0004, fog: 0x0a1428, fall: 0, fogSun: 0.1, fogMax: 0.5 }),
  fleet: space({ seed: 0.9, az: 0.5, el: 0.45, shadowR: 80, hemi: 1.1, power: 3.6, exp: 1.3, neb1: [0.05, 0.08, 0.2], neb2: [0.16, 0.06, 0.08] }),
  'fleet.battle': space({ seed: 0.9, az: 0.4, el: 0.5, shadowR: 80, hemi: 1.3, hemiC: 0xc09080, bounce: 0x602818, power: 3.4, exp: 1.3, sun: 0xffe0c8, neb1: [0.2, 0.06, 0.04], neb2: [0.1, 0.06, 0.14], gain: 1.2, dens: 0.00025, fog: 0x1a0a06, fall: 0, fogSun: 0.05, fogMax: 0.45, fogStart: 200, haze: 0.002, bloom: 0.13 }),
  mantis: deck({ env: 'works', age: 0.8, centred: true, grime: 0, floorY: -10, zen: [0.4, 0.42, 0.46], hor: [0.3, 0.31, 0.34], ground: [0.15, 0.15, 0.16], power: 1.6, exp: 1.4, fill: 0.34, rim: 0.8, envK: 1.4, haze: 0.015 }),
  forest: { ...NIGHT, sky: 'grad', env: 'night', envMix: 0.5, zen: [0.002, 0.003, 0.01], hor: [0.02, 0.03, 0.06], ground: [0.01, 0.01, 0.02], neb1: [0.1, 0.12, 0.25], stars: 3.5, glow: 0, flare: 0, rays: 0, vol: 0.001, az: -1.2, el: 0.6, dens: 0.004, fog: 0x0a0e18, power: 0.9, hemi: 1.1, amb: 1.4, exp: 1.9, fill: 0.45, rim: 0.9, vig: 0.7 },
  'forest.hunt': { ...NIGHT, sky: 'grad', env: 'night', envMix: 0.5, zen: [0.005, 0.01, 0.025], hor: [0.04, 0.07, 0.12], ground: [0.01, 0.02, 0.03], neb1: [0.1, 0.15, 0.3], stars: 3, glow: 0.1, flare: 0, az: -1.8, el: 0.55, dens: 0.018, fall: 0.03, vol: 0.008, volReach: 60, fog: 0x101a2c, power: 2.0, hemi: 1.3, exp: 1.9, fill: 0.4, rim: 1.0, vig: 0.65, moss: 0.4, shadowR: 30, leaf: 0x7088a0 },
  meadow: { ...GOLDEN, az: -2.9, dens: 0.0006, weather: 'motes', sat: 1.12, fogSun: 0.3, vol: 0.0012 },
  'meadow.dusk': { ...DUSK, az: -2.6, dens: 0.001, weather: 'fireflies', stars: 1.5 },
  title: space({ seed: 0.45, az: 0.5, el: 0.35, shadowR: 80, hemi: 1.4, hemiC: 0xb0a8b0, bounce: 0x504030, envK: 0.4, power: 4, exp: 1.4, glowK: 1.8, flare: 0.4 }),
};

export const PRESETS = { IN, OUT, GREY, GOLDEN, DUSK, DAWN, NIGHT, RAIN, HAZE, SPACE, ROAD, VOID, TIMES, room, day, night, deck, cellar, cabin, space, port };
const made = new Map();
export function lookFor(set, look = '') {
  const key = `${set}.${look}`, own = LOOKS[key] ? key : LOOKS[set] ? set : null, base = own ? LOOKS[own] : TIMES[look] || OUT;
  // an area may adjust a look, or give one of its own to a set and hour
  const id = AREA[key] ? key : own || set, over = AREA[id];
  if (!over) return base;
  if (!made.has(id)) made.set(id, { ...base, ...(typeof over === 'function' ? over({ ...base }, PRESETS) : over) });
  return made.get(id);
}
