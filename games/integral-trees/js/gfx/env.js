// Light and weather for each kind of sky.
import { RING } from '../../core/places.js';

const base = { mode: 'sky', dir: [0.55, 0.45, 0.7], sun: 0xfff0dc, power: 3.2, deep: 0x2c5c9c, haze: 0xa9c3d8, lit: 0xfff6ea, dark: 0x6a7a94, algae: 0x6f9c78, cover: 0.5, gain: 1.15,
  gold: [-0.8, -0.35, 0.25, 0.22], dens: 0.00045, exp: 1, amb: 1.0, clouds: 1, far: 1, motes: 0xfff0d0 };

export const ENVS = {
  day: { ...base },
  dry: { ...base, dir: [-0.3, 0.6, 0.75], sun: 0xffe2b8, deep: 0x2f5a94, haze: 0xa8b4bc, lit: 0xfff0d8, dark: 0x7a7a84, algae: 0x9a9060, cover: 0.42, gold: [0.85, 0.3, 0.45, 0.24], dens: 0.0004, wind: 2.5, motes: 0xe0c8a0 },
  dawn: { ...base, dir: [0.7, 0.15, 0.7], sun: 0xffd8b0, power: 3, deep: 0x3a5a9a, haze: 0xd8c0c0, lit: 0xffe0c8, dark: 0x70708e, cover: 0.52, seed: 0.4 },
  gold: { ...base, dir: [-0.5, 0.3, 0.8], sun: 0xffc890, power: 3.4, deep: 0x4a5a80, haze: 0xc8a890, lit: 0xffd8a8, dark: 0x7a6070, algae: 0xa08a50, cover: 0.5, gold: [0.9, -0.2, 0.2, 0.35], seed: 0.7 },
  dusk: { ...base, dir: [-0.7, -0.2, 0.65], sun: 0xff9a60, power: 2.6, deep: 0x1c2a58, haze: 0xb07a78, lit: 0xffa878, dark: 0x3a3450, algae: 0x5a5a60, cover: 0.5, gain: 1.1, stars: 0.5, ghost: 0.7, exp: 1.25, amb: 1.5, dens: 0.0005 },
  night: { ...base, dir: [0.3, -0.8, 0.5], sun: 0x8aa8ff, power: 1.3, deep: 0x060c1e, haze: 0x1e2c48, lit: 0x4a5c80, dark: 0x10182a, algae: 0x1a3030, cover: 0.45, gain: 1.6, stars: 1.2, ghost: 0.9, exp: 1.6, amb: 2.2, dens: 0.0007, motes: 0x80c0ff, fill: 0.3 },
  ember: { ...base, dir: [0.4, 0.5, 0.75], sun: 0xffc8a0, power: 2.8, deep: 0x4a5068, haze: 0xb8a090, lit: 0xe8c8b0, dark: 0x6a5a58, algae: 0x6a5048, cover: 0.5, dens: 0.0006, motes: 0xff9040 },
  storm: { ...base, dir: [0.2, 0.8, 0.5], sun: 0xa8b8d0, power: 1.6, deep: 0x303a48, haze: 0x5c6878, lit: 0x8a96a8, dark: 0x2c3440, algae: 0x40484e, cover: 0.8, dens: 0.003, exp: 1.4, amb: 1.8, clouds: 3, far: 0, gold: null, wind: 3, motes: 0xa0b0c8, fill: 0.3, vol: 0.002 },
  reentry: { ...base, dir: [0.6, 0.6, 0.5], vol: 0.002, sun: 0xffe0c0, deep: 0x1a3a78, haze: 0x90b0d8, cover: 0.4, dens: 0.00035, clouds: 1.2, wind: 3 },
  orbit: { ...base, mode: 'out', dir: [0.8, 0.5, 0.3], sun: 0xfff4e8, power: 3.5, ring: RING, dens: 0, clouds: 0, far: 0, amb: 1.5, haze: 0x303848, deep: 0x101420, exp: 1.2, motes: 0 },
  memory: { ...base, mode: 'out', dir: [-0.7, 0.6, 0.4], sun: 0xffe8c8, power: 3.5, ring: RING, dens: 0, clouds: 0, far: 0, amb: 1.5, haze: 0x303848, deep: 0x101420, exp: 1.2, motes: 0 },
  space: { ...base, mode: 'out', dir: [0.6, 0.5, -0.6], sun: 0xfff4e8, power: 3, ring: { at: [0, -0.12, -1], dist: 2.4, tilt: 0.5, gold: [0.6, -0.1, -1] }, dens: 0, clouds: 0, far: 0, amb: 1.2, hdriGain: 0.5, haze: 0x404858, deep: 0x202838, exp: 1.2, motes: 0, fill: 0.3, hemi: 0.8 },
  burn: { ...base, dir: [0, 0.3, -1], sun: 0xc0d8ff, power: 3, deep: 0x3050a0, haze: 0xc0d0ff, cover: 0.7, clouds: 0, far: 0, dens: 0, hemi: 0.6, amb: 0.7, hdriGain: 0.6, motes: 0, fill: 0.3 },
  hollow: { ...base, mode: 'in', dir: [0.3, 0.9, 0.3], sun: 0xffe8c8, power: 1.6, deep: 0x1a1810, haze: 0x5a5040, dens: 0.012, clouds: 0, far: 0, amb: 1.6, exp: 1.4, hemi: 1.1, fill: 0.35, motes: 0xffd890, shadow: 0, bounce: 0xc0a070, shafts: 0xffd8a0 },
  jungleIn: { ...base, mode: 'in', dir: [0.3, 0.9, 0.3], sun: 0xfff0d0, power: 1.8, deep: 0x10160f, haze: 0x4a5a44, dens: 0.014, clouds: 0, far: 0, amb: 1.8, exp: 1.5, hemi: 1.2, fill: 0.35, motes: 0xd0f0a0, shadow: 0, sat: 0.95, shafts: 0xe8f0b0 },
  londonIn: { ...base, mode: 'in', dir: [0.2, 0.9, 0.4], sun: 0xe8ecff, power: 1.7, deep: 0x121618, haze: 0x505c58, dens: 0.012, clouds: 0, far: 0, amb: 1.8, exp: 1.5, hemi: 1.2, fill: 0.35, motes: 0xd0e8ff, shadow: 0, sat: 0.95, shafts: 0xd8e8ff },
  nightIn: { ...base, mode: 'in', dir: [0.2, 0.9, 0.4], sun: 0x90a0d0, power: 1.3, deep: 0x10141f, haze: 0x2a3048, dens: 0.016, clouds: 0, far: 0, amb: 1.8, hdri: 'night', hdriGain: 0.6, exp: 2.1, hemi: 2.6, fill: 0.6, motes: 0xffb070, shadow: 0, lamp: 0xffa050 },
};
ENVS.vista = { ...ENVS.gold, sun: 0xffc088, power: 4.2, deep: 0x1f4486, haze: 0xc4b4ac, lit: 0xffe0c0, dark: 0x5c6488, cover: 0.5, dens: 0.0002, hdri: 'gold', clouds: 0.5, far: 0, vol: 0, amb: 1.1, seed: 0.5, shadowR: 600, motes: 0 };
ENVS.cabin = { ...ENVS.day, clouds: 0, far: 0, motes: 0, hemi: 0.7, amb: 0.9, hdriGain: 0.8, fill: 0.3, vol: 0 };
