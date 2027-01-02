// Lighting and grade for each time of day and mood.
// sun: [elevation deg, azimuth deg]; colours are linear multipliers.
export const LOOKS = {
  winter: { sky: 'clear', sun: [16, 200], sunCol: [1.0, 0.86, 0.7], sunI: 3.2, env: 0.9, skyI: 1.0, fog: 0.0025, fogCol: [0.62, 0.7, 0.82], exp: 1.0, sat: 0.9, tint: [0.97, 1.0, 1.05], con: 1.06, frost: 0.22 },
  day: { sky: 'day', sun: [42, 210], sunCol: [1.0, 0.95, 0.88], sunI: 3.4, env: 1.0, skyI: 1.1, fog: 0.0025, fogCol: [0.6, 0.68, 0.8], exp: 0.95, sat: 1.0, tint: [1, 1, 1], con: 1.05 },
  summer: { sky: 'day', sun: [50, 230], sunCol: [1.0, 0.93, 0.8], sunI: 3.6, env: 1.0, skyI: 1.1, fog: 0.002, fogCol: [0.68, 0.74, 0.82], exp: 0.95, sat: 1.12, tint: [1.04, 1.0, 0.94], con: 1.06, memory: 0.2 },
  overcast: { sky: 'overcast', sun: [40, 200], sunCol: [0.85, 0.9, 1.0], sunI: 0.9, env: 1.5, skyI: 1.3, fog: 0.005, fogCol: [0.45, 0.48, 0.52], exp: 1.05, sat: 0.85, tint: [0.98, 1.0, 1.03], con: 1.08 },
  rain: { sky: 'overcast', sun: [40, 200], sunCol: [0.8, 0.86, 1.0], sunI: 0.5, env: 1.2, skyI: 1.0, fog: 0.011, fogCol: [0.4, 0.43, 0.48], exp: 1.2, sat: 0.72, tint: [0.96, 1.0, 1.05], con: 1.08, wet: 1, rain: 1 },
  coast: { sky: 'overcast', sun: [18, 160], sunCol: [1.0, 0.92, 0.82], sunI: 1.8, env: 1.1, skyI: 1.1, fog: 0.0028, fogCol: [0.5, 0.52, 0.55], exp: 1.0, sat: 0.8, tint: [0.98, 1.0, 1.02], con: 1.1 },
  mist: { sky: 'mist', sun: [14, 110], sunCol: [1.0, 0.9, 0.78], sunI: 2.2, env: 1.2, skyI: 1.2, fog: 0.02, fogH: 0.12, fogCol: [0.62, 0.62, 0.62], exp: 1.1, sat: 0.85, tint: [1, 1, 1], con: 1.02 },
  golden: { sky: 'golden', sun: [13, 250], sunCol: [1.0, 0.68, 0.38], sunI: 4.0, env: 0.8, skyI: 1.0, fog: 0.0035, fogCol: [0.55, 0.5, 0.46], exp: 1.05, sat: 1.08, tint: [1.05, 1.0, 0.93], con: 1.08 },
  autumn: { sky: 'clear', sun: [28, 220], sunCol: [1.0, 0.85, 0.65], sunI: 3.6, env: 0.9, skyI: 1.0, fog: 0.0025, fogCol: [0.6, 0.66, 0.74], exp: 1.0, sat: 1.08, tint: [1.03, 1.0, 0.96], con: 1.06 },
  sunset: { sky: 'sunset', sun: [7, 270], sunCol: [1.0, 0.5, 0.22], sunI: 3.6, env: 0.6, skyI: 0.8, fog: 0.004, fogCol: [0.5, 0.34, 0.28], exp: 1.0, sat: 1.1, tint: [1.06, 0.99, 0.92], con: 1.1, memory: 0.25 },
  dawn: { sky: 'dawn', sun: [8, 100], sunCol: [1.0, 0.7, 0.5], sunI: 2.4, env: 0.9, skyI: 1.0, fog: 0.009, fogH: 0.1, fogCol: [0.55, 0.5, 0.5], exp: 1.15, sat: 0.9, tint: [1, 1, 1.02], con: 1.05 },
  dusk: { sky: 'dusk', sun: [10, 270], sunCol: [0.9, 0.55, 0.5], sunI: 0.8, env: 0.6, skyI: 0.6, fog: 0.006, fogCol: [0.22, 0.2, 0.28], exp: 1.5, sat: 0.85, tint: [0.98, 0.98, 1.06], con: 1.06, lamps: 1 },
  night: { sky: 'night', night: 1, sun: [38, 140], sunCol: [0.55, 0.68, 1.0], sunI: 0.7, env: 0.6, skyI: 1, fog: 0.006, fogCol: [0.02, 0.028, 0.045], exp: 1.6, sat: 0.75, tint: [0.92, 0.98, 1.1], con: 1.08, lamps: 1 },
  dark: { sky: 'night', night: 1, sun: [40, 140], sunCol: [0.5, 0.62, 1.0], sunI: 0.5, env: 0.5, skyI: 0.8, fog: 0.01, fogCol: [0.014, 0.02, 0.034], exp: 1.75, sat: 0.7, tint: [0.92, 0.98, 1.1], con: 1.1, lamps: 1 },
  floodlit: { sky: 'night', night: 1, sun: [62, 150], sunCol: [1.0, 0.92, 0.8], sunI: 2.2, env: 0.8, skyI: 1, fog: 0.008, fogCol: [0.05, 0.045, 0.04], exp: 1.3, sat: 1.05, tint: [1.04, 1.0, 0.95], con: 1.1, lamps: 1 },
  dream: { sky: 'dusk', sun: [20, 200], sunCol: [0.7, 0.8, 1.0], sunI: 1.2, env: 0.8, skyI: 0.8, fog: 0.03, fogCol: [0.3, 0.32, 0.4], exp: 1.2, sat: 0.4, tint: [0.95, 1, 1.1], con: 1.15, memory: 1 },
};

// Interiors reuse the outdoor look for the view and the sun through the windows.
export const INSIDE = {
  day: { bake: [0.85, 0.92, 1.05], bakeI: 1.5, lampI: 0.35, pane: [1.6, 1.8, 2.1], amb: 0.22, sun: 1.4 },
  dim: { bake: [0.75, 0.82, 0.95], bakeI: 1.3, lampI: 1.0, pane: [0.8, 0.9, 1.05], amb: 0.18, sun: 0.5 },
  night: { bake: [0.3, 0.4, 0.7], bakeI: 0.5, lampI: 1.3, pane: [0.02, 0.03, 0.06], amb: 0.1, sun: 0 },
  candle: { bake: [0.3, 0.4, 0.7], bakeI: 0.45, lampI: 1.5, pane: [0.03, 0.045, 0.09], amb: 0.07, sun: 0, exp: 1.3 },
  vigil: { bake: [0.3, 0.4, 0.7], bakeI: 0.12, lampI: 0.6, pane: [0.005, 0.007, 0.014], amb: 0.04, sun: 0, exp: 1.15 },
  squalid: { bake: [0.9, 0.85, 0.7], bakeI: 1.1, lampI: 0.9, lamp: [1.0, 0.6, 0.35], pane: [1.1, 1.1, 1.0], amb: 0.16, sun: 0.7 },
  pub: { bake: [0.8, 0.7, 0.6], bakeI: 0.7, lampI: 1.4, lamp: [1.0, 0.62, 0.32], pane: [0.5, 0.5, 0.55], amb: 0.14, sun: 0.3, exp: 1.25 },
  club: { bake: [0.4, 0.3, 0.9], bakeI: 0.6, lampI: 1.3, lamp: [1.0, 0.2, 0.45], pane: [0.02, 0.02, 0.05], amb: 0.1, sun: 0, exp: 1.4 },
  neon: { bake: [0.2, 0.5, 1.0], bakeI: 0.7, lampI: 1.3, lamp: [0.7, 0.3, 1.0], pane: [0.02, 0.03, 0.06], amb: 0.1, sun: 0, exp: 1.4 },
  clinical: { bake: [0.85, 1.0, 1.0], bakeI: 1.3, lampI: 1.2, lamp: [0.85, 1.0, 0.95], pane: [1.5, 1.7, 1.8], amb: 0.25, sun: 0.6 },
  fever: { bake: [0.6, 0.9, 0.7], bakeI: 0.9, lampI: 1.2, lamp: [1.0, 0.4, 0.25], pane: [0.6, 0.9, 0.8], amb: 0.12, sun: 0.5, exp: 1.2 },
  warm: { bake: [1.1, 0.85, 0.6], bakeI: 1.3, lampI: 0.6, pane: [2.0, 1.5, 1.0], amb: 0.2, sun: 1.4 },
};
export function insideFor(look) {
  return { night: 'night', dark: 'candle', dusk: 'night', rain: 'dim', overcast: 'dim', coast: 'dim', sunset: 'warm', golden: 'warm', dawn: 'warm', dream: 'candle' }[look] || 'day';
}
