// Light, air and grade for each kind of place.
const DAY = { sky: 'day', az: -2.3, el: 0.8, power: 3.4, sun: 0xfff0d8, amb: 0.9, exp: 0.95, dens: 0.0012, fall: 0.01, fogStart: 25, hemi: 0.3, fill: 0.14, rim: 0.3, shadowR: 22, vol: 0.0015, volFar: 60, volFall: 0.06, glowK: 0.6, lamp: 0.3, lightK: 0.4, moss: 0.3, grime: 0.5, sat: 1.15, con: 1.1 };
const JUNGLE = { ...DAY, env: 'jungle', envK: 1.0, az: -2.0, el: 0.95, power: 3.6, sun: 0xffe8c0, amb: 1.1, exp: 1.1, dens: 0.006, fall: 0.03, fogStart: 18, fog: 0x5e7460, fogSun: 0.4, hemi: 0.6, hemiC: 0xb0c8b8, bounce: 0x3a4020, fill: 0.2, rim: 0.4,
  vol: 0.006, canopy: 1, volFall: 0.08, weather: 'motes', moss: 0.7, grime: 0.7, sat: 1.05, shade: [0.92, 1.02, 1.04] };
const IN = { sky: 'grad', noSky: true, env: 'tomb', az: -2.3, el: 1.05, zen: [0.3, 0.27, 0.24], hor: [0.25, 0.21, 0.18], ground: [0.1, 0.08, 0.06], sun: 0xffd0a0, power: 1.1, shadowK: 0.75, amb: 1.0, hemi: 0.8, hemiC: 0xb0a090, bounce: 0x40342a,
  exp: 1.45, fog: 0x0c0a08, dens: 0.018, fall: 0, fogStart: 12, fogSun: 0, fill: 0.3, rim: 0.55, shadowR: 20, vol: 0.006, volFar: 45, volFall: 0.1, haze: 0.8, bloom: 0.09, vig: 0.55, moss: 0.15, grime: 0.8, weather: 'dust', wind: 0.3, lightK: 1 };
const room = o => ({ ...IN, ...o });

export const ENVS = {
  city: { ...DAY, az: -2.4, el: 0.7, sat: 1.15, high: [1.05, 1.01, 0.95], moss: 0.1 },
  bay: { ...DAY, az: 2.3, el: 0.6, exp: 1.0, moss: 0, shadowR: 26, rim: 0.5, fill: 0.2, wind: 1.5 },
  aerie: { ...DAY, sky: 'golden', az: 2.5, minEl: 0.4, gain: 1.2, sun: 0xffc088, power: 3.2, amb: 1.3, exp: 1.1, dens: 0.0016, fall: 0.008, fogY: -80, fog: 0xc8a088, fogSun: 0.5, hemi: 0.6, hemiC: 0xb8b0c8, fill: 0.25, rim: 0.6, vol: 0.003, lightK: 0.7, lamp: 0.8, sat: 1.12, moss: 0.3, wind: 1.6, shadowR: 26 },
  mote: { ...DAY, sky: 'overcast', az: 2.2, minEl: 0.7, power: 2.0, sun: 0xf0e8d8, amb: 1.4, exp: 1.25, dens: 0.0022, fall: 0.012, fogY: -70, fog: 0x6e7a70, fogSun: 0.3, hemi: 0.6, fill: 0.25, rim: 0.5, vol: 0.003, lightK: 1, glowK: 1, moss: 0.35, grime: 0.7, sat: 1.0, weather: 'motes', shadowR: 24 },
  cove: { ...DAY, sky: 'overcast', az: -1.75, minEl: 0.45, power: 1.6, sun: 0xc8d8e8, amb: 1.2, exp: 1.5, dens: 0.008, fall: 0.02, fog: 0x4a5a60, fogSun: 0.4, hemi: 0.7, hemiC: 0x8098a8, bounce: 0x302820, fill: 0.28, rim: 0.5, vol: 0.006, haze: 1, lightK: 1.3, lamp: 1.2, glowK: 1, moss: 0.12, grime: 0.8, wet: 0.25, sat: 1.0, vig: 0.5, wind: 0.6 },
  beach: { ...DAY, az: -1.9, el: 0.6, exp: 1.0 },
  golden: { ...DAY, sky: 'golden', az: -2.3, minEl: 0.35, gain: 1.2, sun: 0xffb878, power: 3.2, amb: 1.2, exp: 1.1, dens: 0.002, fog: 0xc09878, fogSun: 0.5, hemi: 0.6, hemiC: 0xb8b0c8, fill: 0.22, rim: 0.6, vol: 0.004, lightK: 0.7, lamp: 0.8, sat: 1.15 },
  dusk: { ...DAY, sky: 'golden', az: -0.9, minEl: 0.4, gain: 0.8, tint: [1.0, 0.92, 0.95], sun: 0xffc098, power: 2.4, amb: 1.3, exp: 1.25, dens: 0.004, fog: 0x7a6060, hemi: 0.7, hemiC: 0x9088a8, fill: 0.24, rim: 0.6, vol: 0.004, lightK: 1, lamp: 1, glowK: 1 },
  grey: { ...DAY, sky: 'overcast', minEl: 0.8, power: 1.5, sun: 0xdde4ee, amb: 1.4, exp: 1.2, dens: 0.006, fogSun: 0.1, hemi: 0.5, fill: 0.2, sat: 0.9, vol: 0.002, wet: 0.4, weather: 'rain', lightK: 0.8, moss: 0.5 },
  storm: { ...DAY, sky: 'overcast', gain: 0.6, minEl: 0.8, power: 1.2, sun: 0xb0c0e0, amb: 1.5, exp: 1.4, dens: 0.012, fog: 0x4a5460, fogSun: 0.1, hemi: 0.6, fill: 0.25, sat: 0.8, vol: 0.002, wet: 1, storm: true, weather: 'storm', wind: 2.5, lightK: 1, moss: 0.5 },
  frost: { ...DAY, sky: 'overcast', minEl: 0.7, power: 1.8, sun: 0xd0e0ff, amb: 1.7, exp: 1.3, dens: 0.006, fog: 0xa8b8c8, weather: 'snow', shade: [0.9, 1, 1.12], moss: 0 },
  jungle: JUNGLE,
  title: { ...DAY, sky: 'golden', az: -2.6, minEl: 0.45, gain: 1.2, sun: 0xffc890, power: 3.4, amb: 1.3, exp: 1.25, dens: 0.004, fall: 0.03, fog: 0xa89078, fogSun: 0.5, hemi: 0.7, hemiC: 0xc0b8c8, fill: 0.35, rim: 0.7, vol: 0.005, canopy: 0.5, weather: 'motes', moss: 0.6, sat: 1.1 },
  ruins: { ...JUNGLE, env: undefined, amb: 1.0, exp: 1.0, dens: 0.004, fog: 0x7a8a80, canopy: 0.7, vol: 0.005 },
  omu: { ...JUNGLE, env: undefined, az: -2.5, el: 0.55, sun: 0xffd0a0, amb: 1.1, exp: 1.1, dens: 0.003, fog: 0x8a8478, canopy: 0.4, vol: 0.004, lightK: 0.9, glowK: 0.9, weather: 'embers' },
  garden: { ...JUNGLE, env: undefined, amb: 1.1, sun: 0xffe0c0, fog: 0x988890, dens: 0.004, weather: 'petals', canopy: 0.6, sat: 1.18 },
  mist: { ...JUNGLE, moss: 0.25, sky: 'overcast', power: 1.8, sun: 0xe0e8e0, amb: 1.4, exp: 1.2, dens: 0.014, fall: 0.05, fog: 0x7a8880, fogSun: 0.3, canopy: 0.7, vol: 0.006, sat: 0.9, lightK: 1, glowK: 1 },
  swamp: { ...JUNGLE, sky: 'overcast', power: 1.9, sun: 0xe8e8c8, amb: 1.4, exp: 1.25, dens: 0.012, fall: 0.06, fog: 0x5e6a54, canopy: 0.8, weather: 'fireflies', sat: 0.95 },
  gloom: { ...JUNGLE, sky: 'overcast', gain: 0.6, power: 1.3, sun: 0xa8b8c8, amb: 1.6, exp: 1.6, dens: 0.012, fog: 0x3a4448, fogSun: 0.1, hemiC: 0x8090a0, sat: 0.75, weather: 'ash', glowK: 1.2, lightK: 1, leaf: 0x90a090, vig: 0.6 },
  blight: { ...DAY, sky: 'overcast', gain: 0.7, tint: [0.85, 0.9, 1.1], power: 1.5, sun: 0xb0b8e0, amb: 1.7, exp: 1.5, dens: 0.014, fog: 0x4a5060, fogSun: 0.1, sat: 0.7, weather: 'ash', moss: 0, glowK: 1, vig: 0.6, fill: 0.25 },
  volcanic: { ...DAY, sky: 'golden', gain: 0.7, tint: [1.2, 0.7, 0.55], az: -2, minEl: 0.5, sun: 0xff9060, power: 2.4, amb: 1.3, exp: 1.3, dens: 0.006, fog: 0x5a3a30, hemi: 0.9, hemiC: 0xa08080, bounce: 0x803010, bounceAdd: [0.08, 0.02, 0], weather: 'ash', moss: 0, fill: 0.28, rim: 0.6, lightK: 1, vol: 0.005 },
  under: { sky: 'grad', env: 'jungle', envTint: 0x60d0e8, envK: 0.8, envMix: 0.4, zen: [0.2, 0.6, 0.7], hor: [0.05, 0.25, 0.32], ground: [0.03, 0.1, 0.12], az: -2, el: 1.2, sun: 0xa0f0ff, power: 2.2, amb: 1.4, hemi: 0.8, exp: 1.3, fog: 0x1a6070, dens: 0.03, fall: 0, fogSky: 200, fogMax: 1, weather: 'bubbles', vol: 0.01, canopy: 0.8, fill: 0.25, rim: 0.5, shadowR: 22, wind: 0.6 },
  night: { sky: 'night', gain: 0.2, az: -2.0, minEl: 0.6, dens: 0.012, fall: 0.03, power: 0.9, sun: 0x8fa8ff, exp: 1.6, amb: 1.5, stars: 1.6, hemi: 0.8, hemiC: 0x6078b0, bounce: 0x101018, fill: 0.3, rim: 0.6, fogSun: 0.1, fog: 0x141c2c, glowK: 1.2, shadowR: 16, bloom: 0.1, shade: [0.9, 0.98, 1.15], weather: 'fireflies', vol: 0.004, haze: 0.8, lightK: 1 },
  flight: { ...DAY, sky: 'golden', az: -1.9, minEl: 0.3, gain: 1.2, sun: 0xffc088, power: 3.2, amb: 1.5, exp: 1.2, dens: 0.0012, fall: 0.006, fogY: -60, fog: 0xc0a088, fogSun: 0.7, shadowR: 40, vol: 0, rim: 0.6, fill: 0.25, sat: 1.15 },

  study: room({ env: 'hall', sun: 0xffc890, power: 0.9, hemiC: 0xc8a080, shadowR: 9, dens: 0.005, weather: 'motes', moss: 0, grime: 0.3, vol: 0.005, exp: 1.5 }),
  tomb: room({ moss: 0.5, hemiC: 0xa0a890, sun: 0xd8d0b0 }),
  tomb2: room({ env: 'hall', sun: 0xffc080, hemiC: 0xc0a080 }),
  tomb3: room({ sun: 0xd0c0ff, hemiC: 0xa8a0c0, zen: [0.26, 0.23, 0.32], hor: [0.22, 0.19, 0.26], fog: 0x0c0814, envTint: 0xd8c8ff, moss: 0.25, mossC: 0x4a3a5a, exp: 1.6, weather: 'gossamer' }),
  tomb4: room({ env: 'cave', sun: 0xffb090, hemiC: 0xa08880, fog: 0x100806, exp: 1.55 }),
  fane: room({ sun: 0xc8e0c8, hemiC: 0xa0b0a0, zen: [0.22, 0.27, 0.23], hor: [0.18, 0.21, 0.18], fog: 0x06100a, envTint: 0xc8e8d0, moss: 0.25, exp: 1.6 }),
  forge: room({ env: 'fire', sun: 0xffa060, hemiC: 0xc09070, fog: 0x140a04, weather: 'embers', bounceAdd: [0.1, 0.03, 0.005], moss: 0 }),
  lair: room({ env: 'fire', sun: 0xffb070, power: 1.3, hemiC: 0xc09878, fog: 0x120804, dens: 0.014, weather: 'embers', bounceAdd: [0.08, 0.025, 0.005], exp: 1.6 }),
  gears: room({ env: 'cave', sun: 0xd8d8e8, power: 1.4, hemiC: 0xa0a4b8, zen: [0.24, 0.25, 0.3], hor: [0.2, 0.2, 0.24], fog: 0x080c14, dens: 0.014, envTint: 0xd0d8f0, exp: 1.6, shadowR: 24 }),
  cradle: room({ sun: 0xc0e0c8, hemiC: 0x98b0a0, zen: [0.2, 0.26, 0.22], hor: [0.16, 0.2, 0.17], fog: 0x06100a, envTint: 0xc0e8cc, exp: 1.6, moss: 0.1, weather: 'gossamer' }),
  nursery: room({ env: 'fire', sun: 0xffb090, power: 1.5, hemiC: 0xb09090, fog: 0x2a0c04, dens: 0.01, fogStart: 20, weather: 'embers', bounceAdd: [0.14, 0.04, 0.01], exp: 1.5, shadowR: 24, moss: 0 }),
};
ENVS.ashbay = { ...ENVS.beach, sky: 'golden', az: 2.2, minEl: 0.5, gain: 1.1, sun: 0xffd0a0, power: 3, amb: 1.3, exp: 1.1, dens: 0.0015, fog: 0xb09888, weather: 'ash', hemi: 0.5, fill: 0.2, rim: 0.5 };
ENVS.wastes = { ...ENVS.blight, az: 2.4, minEl: 0.6, dens: 0.006, fogStart: 25, power: 2.4, sat: 0.85 };
