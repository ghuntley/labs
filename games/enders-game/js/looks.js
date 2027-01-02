// Lighting and grade for every place in the book.
const IN = { env: 'hearth', age: 0.4, haze: 0.012, sky: 'grad', noSky: true, az: -0.7, el: 1.0, dens: 0.008, fall: 0, fogSun: 0, rays: 0, flare: 0, shadowR: 9, fill: 0.22, rim: 0.3, hemi: 0.9, amb: 1.3, exp: 1.3, power: 1.0, bloom: 0.09, shadowK: 0.6 };
const OUT = { vol: 0.0025, age: 0.55, moss: 0.25, bounce: 0x3a4030, sky: 'day', az: -2.3, dens: 0.0012, fall: 0.01, exp: 0.95, amb: 1.1, power: 3.2, shadowR: 22, fill: 0.14, rim: 0.25, lamp: 0, glowK: 0.25 };
const GREY = { vol: 0.003, age: 0.6, moss: 0.2, bounce: 0x3a3a38, sky: 'overcast', az: -2.2, minEl: 0.7, dens: 0.003, fall: 0.012, power: 1.3, sun: 0xdde4ee, exp: 1.2, amb: 1.6, fogSun: 0.1, rays: 0, flare: 0, sat: 0.85, hemi: 0.4, fill: 0.18, glowK: 0.3, shadowR: 24 };
const SPACE = { env: 'studio', envK: 0.16, envMix: 0.7, vol: 0, haze: 0.006, grime: 0, rimW: 0.3, sky: 'space', az: -0.6, el: 0.3, power: 3, sun: 0xfff4e8, dens: 0, amb: 1.5, hemi: 0.4, hemiC: 0x8090c0, exp: 1.15, bloom: 0.12, streak: 0.8, flare: 0.7, rays: 0.2, shadowR: 30, fill: 0.25, rim: 0.5, liveSky: true, vig: 0.6 };
const GOLDEN = { ...OUT, vol: 0.003, sky: 'golden', az: -1.9, minEl: 0.22, gain: 1.2, tint: [1.08, 1.0, 0.95], sun: 0xffb070, power: 3.0, dens: 0.0016, fogSun: 0.6, exp: 1.15, amb: 1.6, hemi: 0.6, hemiC: 0xb0a8c8, fill: 0.25, rim: 0.6, sat: 1.12, rays: 0.6, glowK: 0.7, glow: 0.35, fog: 0xb88878, cloudAmb: 1.0, cloudK: 1.2, flare: 0.25, lamp: 0.6 };

const room = o => ({ ...IN, zen: [0.5, 0.4, 0.3], hor: [0.35, 0.27, 0.2], ground: [0.15, 0.1, 0.07], sun: 0xffc890, fog: 0x120c08, hemiC: 0xc8a080, bounce: 0x6a5040, pane: 0x203050, ...o });
const day = o => room({ env: 'home', age: 0.3, zen: [0.8, 0.8, 0.82], hor: [0.7, 0.65, 0.6], ground: [0.4, 0.33, 0.26], sun: 0xfff0d8, power: 1.6, az: -1.2, el: 0.8, hemiC: 0xf0e8e0, bounce: 0x908070, hemi: 1.3, pane: 0xa8c8f0, paneK: 2.2, lamp: 0.2, glowK: 0.6, exp: 1.15, fill: 0.16, lightK: 0.3, vig: 0.3, ...o });
const night = o => room({ env: 'dark', age: 0.3, zen: [0.2, 0.22, 0.32], hor: [0.15, 0.15, 0.22], ground: [0.07, 0.07, 0.08], sun: 0x8098e0, power: 0.8, az: -1.3, el: 0.6, hemiC: 0x7080b0, hemi: 0.9, pane: 0x283860, paneK: 1.4, exp: 1.55, vig: 0.55, fog: 0x080a12, fill: 0.3, rim: 0.5, ...o });
// Cool, even light aboard ships and stations.
const deck = o => room({ env: 'station', age: 0.45, haze: 0.014, zen: [0.5, 0.56, 0.64], hor: [0.38, 0.42, 0.48], ground: [0.18, 0.2, 0.23], sun: 0xe0ecff, power: 1.1, fog: 0x10161e, dens: 0.01, hemiC: 0xb0c4dc, bounce: 0x505860, hemi: 1.1, exp: 1.2, sat: 0.95, shadowR: 12, fill: 0.22, rim: 0.45, glowK: 1, shade: [0.93, 1, 1.08], vig: 0.45, ...o });
const hive = o => room({ env: 'cave', age: 0.8, haze: 0.02, zen: [0.36, 0.3, 0.24], hor: [0.3, 0.24, 0.18], ground: [0.12, 0.09, 0.07], sun: 0xffc890, power: 0.9, fog: 0x140e0a, dens: 0.025, hemiC: 0xc0a080, bounce: 0x403024, hemi: 1.1, exp: 1.5, fill: 0.3, rim: 0.6, vig: 0.55, weather: 'motes', ...o });
const battle = o => room({ env: 'hangar', envK: 1.3, envSat: 0.3, age: 0.4, grime: 0, floorY: -20, vol: 0.0035, volReach: 60, haze: 0.006, centred: true, rimW: 0.2, contact: 0.4, zen: [0.5, 0.54, 0.6], hor: [0.38, 0.41, 0.46], ground: [0.24, 0.26, 0.3], sun: 0xfff4e8, az: 0.8, el: 0.9, fog: 0x10161e, dens: 0.005, hemiC: 0xc0c8d8, bounce: 0x707880, hemi: 1.0, exp: 1.2, shadowR: 30, shadowK: 0.7, con: 1.1, fill: 0.35, rim: 0.8, bloom: 0.1, glowK: 0.8, shade: [0.96, 1, 1.05], vig: 0.4, power: 2.4, ...o });
const sim = o => ({ ...SPACE, centred: true, haze: 0.004, dens: 0.0006, fog: 0x060a14, fall: 0, fogSun: 0, fogMax: 0.5, fogStart: 80, neb1: [0.08, 0.14, 0.4], neb2: [0.25, 0.1, 0.3], gain: 0.8, seed: 0.3, az: 0.9, el: 0.9, power: 3.2, hemi: 1.6, hemiC: 0x8098d0, bounce: 0x202838, bloom: 0.14, streak: 0.5, flare: 0, rays: 0, shadowR: 60, vig: 0.55, glowK: 1.3, ...o });
const FAIRY = { ...OUT, az: -2.0, el: 0.5, tint: [1.0, 1.02, 1.05], sun: 0xffe2b0, power: 3.4, dens: 0.0012, sat: 1.25, high: [1.06, 1.01, 0.94], bodies: [[-1.2, 0.42, 0.09, 0xf0e8e0, 0], [-2.3, 0.6, 0.04, 0xd0d8f0, 0]], weather: 'petals', rays: 0.7, glowK: 0.6 };
const CAVERN = { env: 'cave', envMix: 0.4, vol: 0.001, moss: 0.3, sky: 'grad', zen: [0.03, 0.04, 0.14], hor: [0.36, 0.32, 0.5], ground: [0.1, 0.1, 0.16], neb1: [0.3, 0.3, 0.7], stars: 1.5, az: -1.9, el: 0.45, power: 2.6, sun: 0xffd8b0, fog: 0x5a5880, dens: 0.0004, fall: 0.004, fogSky: 3000, fogSun: 0.25, exp: 1.15, amb: 1.3, hemi: 0.7, con: 1.1, hemiC: 0xa0a8e0, bounce: 0x403848, fill: 0.25, rim: 0.6, sat: 1.15, rays: 0.4, flare: 0.2, shadowR: 30, glowK: 0.8, bloom: 0.1, cloudK: 0.9, cloudAmb: 1.1, disc: 1 };
const COLONY = { ...OUT, az: -2.1, el: 0.45, tint: [0.98, 1.04, 1.02], sun: 0xfff0d0, power: 3.2, dens: 0.0014, sat: 1.08, bodies: [[-1.1, 0.35, 0.12, 0xd8e0f0, 0], [-2.0, 0.55, 0.035, 0xf0d8c0, 0]], leaf: 0xd8f0e0, glowK: 0.5, rays: 0.6 };

export const LOOKS = {
  briefing: deck({ env: 'studio', haze: 0.02, zen: [0.22, 0.28, 0.38], hor: [0.16, 0.2, 0.28], ground: [0.06, 0.07, 0.1], sun: 0x90b0ff, power: 0.9, hemiC: 0x7890b8, bounce: 0x202838, exp: 1.5, fill: 0.3, rim: 0.8, vig: 0.65, bloom: 0.13, dens: 0.02, fog: 0x060a12 }),
  clinic: deck({ env: 'clinic', age: 0.15, haze: 0.006, zen: [0.8, 0.84, 0.86], hor: [0.7, 0.74, 0.76], ground: [0.4, 0.42, 0.44], sun: 0xf0f8ff, hemiC: 0xe0ecf0, bounce: 0x889098, hemi: 1.4, exp: 1.1, vig: 0.3, pane: 0xb0c8e0, paneK: 1.8 }),
  classroom: day({ env: 'clinic', envK: 0.9, sun: 0xf0f0e8, power: 1.4, hemiC: 0xd8e0e0, hemi: 1.5, pane: 0xb0c0d0, paneK: 1.8, lamp: 0.6, exp: 1.2, sat: 0.95, shadowR: 12, lightK: 0.7 }),
  schoolhall: day({ env: 'station', age: 0.5, sun: 0xf0f0e8, power: 1.2, hemiC: 0xd8e0e0, hemi: 1.4, lamp: 0.6, exp: 1.2, sat: 0.9, shadowR: 12, lightK: 0.8, vig: 0.45 }),
  home: day({}),
  parlor: day({ sun: 0xffe8c8 }),
  bedroom: day({ sun: 0xffe0b8, pane: 0xd8c0a8 }),
  'bedroom.night': night({}),
  study: day({}),
  'study.night': night({ sun: 0x90a8ff, rim: 0.7 }),

  shuttle: deck({ exp: 1.5, hemi: 1.5, fill: 0.3 }),
  dock: deck({ env: 'hangar', envK: 0.3, envMix: 0.8, vol: 0.003, noSky: false, sky: 'space', zen: undefined, hor: undefined, ground: undefined, neb1: [0.08, 0.12, 0.35], neb2: [0.2, 0.1, 0.25], gain: 0.9, seed: 0.6, az: -1.2, el: 0.35, power: 2.2, sun: 0xfff0e0, amb: 2.2, hemi: 1.6, exp: 1.35, dens: 0.004, fogMax: 0.12, fogSky: 30, shadowR: 14, fill: 0.3, rim: 0.7, stars: 1 }),
  tug: deck({ env: 'hangar', envK: 0.3, envMix: 0.8, age: 0.7, vol: 0.003, noSky: false, sky: 'space', zen: undefined, hor: undefined, ground: undefined, neb1: [0.1, 0.14, 0.4], neb2: [0.3, 0.14, 0.2], gain: 1.1, seed: 0.2, az: -1.8, el: 0.3, power: 2.0, sun: 0xffe8d0, amb: 2.2, hemi: 1.6, exp: 1.4, dens: 0.004, fogMax: 0.12, fogSky: 30, fill: 0.32, rim: 0.7 }),
  barracks: deck({}),
  army: deck({ sun: 0xfff0e0, hemiC: 0xc0c8d0 }),
  'army.sal': deck({ sun: 0xfff0e0, hemiC: 0xb0d0b8 }),
  'army.rat': deck({ age: 0.9, sun: 0xffe0c0, hemiC: 0xc8b8a0, exp: 1.25 }),
  'army.phoenix': deck({ sun: 0xffe0c8, hemiC: 0xd0b8b0 }),
  'army.dragon': deck({ sun: 0xfff0e0 }),
  mess: deck({ sun: 0xfff4e8, hemi: 1.3, shadowR: 14 }),
  'mess.cmd': deck({ sun: 0xffe0c0, hemiC: 0xc8b8a8, zen: [0.45, 0.4, 0.38], exp: 1.3 }),
  gameroom: deck({ env: 'neon', envSat: 0.9, haze: 0.012, zen: [0.2, 0.18, 0.36], hor: [0.16, 0.14, 0.3], ground: [0.06, 0.05, 0.1], sun: 0xa090ff, power: 0.8, hemiC: 0x8070c0, bounce: 0x302040, exp: 1.5, fill: 0.32, rim: 0.9, bloom: 0.15, glowK: 1.3, sat: 1.15, vig: 0.55, fog: 0x0a0816 }),
  corridor: deck({ dens: 0.018, fog: 0x1a2230 }),
  office: deck({ sun: 0xffe8d0, hemiC: 0xc0b8b0, zen: [0.45, 0.42, 0.4], exp: 1.3 }),
  cabin: deck({}),
  'cabin.night': deck({ zen: [0.16, 0.2, 0.3], hor: [0.12, 0.14, 0.22], ground: [0.05, 0.05, 0.08], sun: 0x8098e0, power: 0.7, hemiC: 0x7088b8, bounce: 0x202838, exp: 1.6, fill: 0.34, rim: 0.8, vig: 0.6 }),
  gym: deck({ env: 'hangar', age: 0.6, sun: 0xfff0e0, shadowR: 14, exp: 1.25, sat: 0.9 }),

  battle: battle({ envK: 0.8, vol: 0.0025, zen: [0.34, 0.4, 0.5], hor: [0.26, 0.3, 0.38], ground: [0.14, 0.16, 0.2], sun: 0xffe8d0, power: 2.6, hemiC: 0x90a8d0, bounce: 0x404858, hemi: 0.8, fog: 0x0a1018, dens: 0.008, exp: 1.3, con: 1.14, shadowK: 0.85, fill: 0.4, rim: 1.0, glowK: 1.1, bloom: 0.12, vig: 0.5, shade: [0.92, 0.99, 1.1] }),
  'battle.dim': battle({ vol: 0.004, haze: 0.008, zen: [0.26, 0.24, 0.34], hor: [0.24, 0.2, 0.28], ground: [0.12, 0.1, 0.14], sun: 0xffc8a8, power: 1.6, hemiC: 0x9890c0, bounce: 0x403848, fog: 0x0c0a12, dens: 0.008, exp: 1.6, fill: 0.45, rim: 1.0, glowK: 1.0, bloom: 0.12, lightK: 0.8 }),
  'battle.bright': battle({ env: 'clinic', vol: 0.002, zen: [0.8, 0.84, 0.9], hor: [0.7, 0.74, 0.8], ground: [0.5, 0.54, 0.6], sun: 0xffffff, power: 2.4, hemiC: 0xe0e8f0, bounce: 0xa0a8b0, hemi: 1.5, fog: 0x8090a0, dens: 0.004, exp: 1.15, glowK: 0.8, lightK: 1.4 }),

  sim: sim({}),
  'sim.arcade': sim({ neb1: [0.4, 0.08, 0.5], neb2: [0.05, 0.3, 0.5], gain: 0.9, seed: 0.45, env: 'neon', envK: 0.2, envSat: 0.9, sat: 1.2, bloom: 0.16 }),
  'sim.archive': sim({ flat: 0.12, neb1: [0.3, 0.2, 0.1], neb2: [0.1, 0.2, 0.25], sat: 0.55, con: 1.12, seed: 0.7, vig: 0.7, gainC: [1.05, 1.0, 0.9] }),
  'sim.final': sim({ neb1: [0.1, 0.3, 0.2], neb2: [0.35, 0.12, 0.1], gain: 1.0, seed: 0.85, sun: 0xffe0c0 }),

  eros: hive({ exp: 1.8, hemi: 1.5, amb: 1.6, dens: 0.018 }),
  cell: hive({ dens: 0.015, sun: 0xffe0c0, hemiC: 0xb8aca0, zen: [0.34, 0.31, 0.28], hor: [0.28, 0.25, 0.22], sat: 0.92, exp: 1.4 }),
  'cell.dark': hive({ zen: [0.2, 0.08, 0.07], hor: [0.16, 0.06, 0.05], sun: 0xff6040, power: 0.8, hemiC: 0xc06050, bounce: 0x301010, exp: 1.7, fill: 0.4, fog: 0x100404, lightK: 0.7 }),
  simroom: hive({ zen: [0.2, 0.24, 0.32], hor: [0.16, 0.18, 0.24], ground: [0.06, 0.06, 0.08], sun: 0xa0b8ff, hemiC: 0x8898c0, bounce: 0x302820, fog: 0x080a10, dens: 0.015, shadowR: 14, bloom: 0.13, weather: null }),

  fairy: FAIRY,
  'fairy.dusk': { ...GOLDEN, vol: 0.003, moss: 0.5, fogSun: 0.3, rays: 0.3, tint: [1.0, 0.9, 1.1], fog: 0x7a6480, dens: 0.0025, sat: 1.05, weather: 'fireflies', glowK: 1.0, bodies: [[-1.2, 0.4, 0.12, 0xf0d0e0, 0]] },
  'fairy.real': { ...COLONY, vol: 0.0025, fogSun: 0.25, rays: 0.35, con: 1.08, moss: 0.7, age: 0.9, dens: 0.0018, weather: 'motes', amb: 1.3, exp: 1.0, hemi: 0.7, hemiC: 0xc0c8e0, fill: 0.22 },
  giant: { ...FAIRY, az: 1.0, el: 0.6, weather: 'motes', shadowR: 30, dens: 0.0015, fog: 0x9098b0, sat: 1.05, vol: 0.002, fill: 0.25, floorY: -8 },
  'giant.fallen': { ...GOLDEN, az: 0.6, floorY: -8, weather: 'fireflies', bodies: FAIRY.bodies, shadowR: 30, glowK: 1 },
  ledge: CAVERN,
  tower: room({ env: 'hearth', age: 0.8, haze: 0.02, zen: [0.4, 0.32, 0.28], hor: [0.32, 0.25, 0.2], sun: 0xffc090, power: 0.9, hemiC: 0xc0a898, pane: 0x8090c0, paneK: 1.4, exp: 1.5, weather: 'motes', vig: 0.5, fill: 0.28, rim: 0.5 }),
  'tower.dark': night({ env: 'cellar', age: 0.9, sun: 0x7080d0, exp: 1.6, vig: 0.7, sat: 0.8, lightK: 0.6 }),
  'tower.real': room({ env: 'cellar', age: 1, moss: 0.35, zen: [0.4, 0.4, 0.42], hor: [0.32, 0.3, 0.3], sun: 0xfff0d8, power: 1.2, hemiC: 0xc8c0b8, pane: 0xc0d0e8, paneK: 1.8, exp: 1.4, weather: 'motes', sat: 0.85, fill: 0.28, rim: 0.5 }),

  woods: { ...OUT, vol: 0.006, moss: 0.6, az: -2.4, el: 0.42, sun: 0xffd8a8, power: 3.2, dens: 0.005, fall: 0.03, fog: 0x8a90a0, fogSun: 0.6, rays: 0.6, amb: 1.8, exp: 1.3, hemi: 1.0, hemiC: 0xc0c8e0, bounce: 0x504030, fill: 0.25, weather: 'motes', shadowR: 24 },
  field: { ...GREY, dens: 0.0012, vol: 0.0015, exp: 1.35, power: 1.8, sat: 1.0 },
  lake: { ...OUT, az: -2.2, el: 0.6, dens: 0.001 },
  'lake.raft': { ...OUT, az: -2.2, el: 0.6, dens: 0.001 },
  'lake.dusk': { ...GOLDEN, az: -1.7 },
  'lake.calm': { ...GOLDEN, az: -1.3, sat: 1.0, dens: 0.002 },
  colony: { ...COLONY, fogSun: 0.25, rays: 0.35, dens: 0.001, vol: 0.0015, con: 1.08 },
  'colony.dusk': { ...GOLDEN, bodies: COLONY.bodies, weather: 'fireflies', glowK: 1.1 },
  flight: { ...COLONY, vol: 0.0008, volReach: 120, dens: 0.0003, fall: 0.004, fogSky: 3000, fogSun: 0.2, rays: 0.3, shadowR: 30, az: -1.2, el: 0.5, flare: 0.3, exp: 0.9, con: 1.1 },
  title: { ...SPACE, neb1: [0.1, 0.16, 0.5], neb2: [0.45, 0.18, 0.2], gain: 1.1, seed: 0.6, az: 1.0, el: 0.55, shadowR: 50, hemi: 1.6, hemiC: 0xa0b0e0, bounce: 0x304060, envK: 0.5, power: 4, exp: 1.4, glowK: 2, flare: 0.3 },
};
export const lookFor = (set, look) => LOOKS[`${set}.${look}`] || LOOKS[set] || OUT;
