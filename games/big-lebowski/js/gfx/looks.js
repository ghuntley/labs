// Lighting and grade for each time of day and mood. Los Angeles, early nineties.
// sun: [elevation deg, azimuth deg]; colours are linear multipliers.
// A scene may override any field with `opts: { look: {...}, ins: {...} }`.
export const LOOKS = {
  day: { sky: 'day', sun: [48, 210], sunCol: [1.0, 0.93, 0.82], sunI: 3.6, env: 1.0, skyI: 1.1, fog: 0.0022, fogCol: [0.66, 0.7, 0.76], exp: 0.95, sat: 1.05, tint: [1.03, 1.0, 0.96], con: 1.06 },
  noon: { sky: 'clear', sun: [65, 190], sunCol: [1.0, 0.96, 0.9], sunI: 3.8, env: 1.0, skyI: 1.1, fog: 0.0018, fogCol: [0.7, 0.74, 0.8], exp: 0.9, sat: 1.08, tint: [1.02, 1.0, 0.97], con: 1.08 },
  haze: { sky: 'day', sun: [35, 230], sunCol: [1.0, 0.86, 0.68], sunI: 2.8, env: 1.1, skyI: 1.1, fog: 0.006, fogCol: [0.72, 0.64, 0.54], exp: 1.0, sat: 0.95, tint: [1.05, 1.0, 0.93], con: 1.03 },
  morning: { sky: 'dawn', sun: [16, 110], sunCol: [1.0, 0.82, 0.64], sunI: 2.8, env: 1.0, skyI: 1.0, fog: 0.005, fogH: 0.08, fogCol: [0.62, 0.6, 0.6], exp: 1.05, sat: 0.98, tint: [1.02, 1.0, 0.98], con: 1.05 },
  golden: { sky: 'golden', sun: [13, 250], sunCol: [1.0, 0.68, 0.38], sunI: 4.0, env: 0.8, skyI: 1.0, fog: 0.0035, fogCol: [0.6, 0.5, 0.42], exp: 1.05, sat: 1.1, tint: [1.06, 1.0, 0.92], con: 1.08 },
  sunset: { sky: 'sunset', sun: [7, 270], sunCol: [1.0, 0.5, 0.22], sunI: 3.6, env: 0.6, skyI: 0.8, fog: 0.004, fogCol: [0.5, 0.34, 0.28], exp: 1.0, sat: 1.12, tint: [1.06, 0.99, 0.92], con: 1.1 },
  overcast: { sky: 'overcast', sun: [40, 200], sunCol: [0.9, 0.93, 1.0], sunI: 1.0, env: 1.5, skyI: 1.3, fog: 0.005, fogCol: [0.5, 0.52, 0.55], exp: 1.05, sat: 0.85, tint: [0.99, 1.0, 1.02], con: 1.06 },
  coast: { sky: 'overcast', sun: [22, 250], sunCol: [1.0, 0.94, 0.86], sunI: 2.0, env: 1.1, skyI: 1.1, fog: 0.003, fogCol: [0.55, 0.57, 0.6], exp: 1.0, sat: 0.9, tint: [1, 1, 1.01], con: 1.08 },
  dusk: { sky: 'dusk', sun: [8, 270], sunCol: [0.95, 0.55, 0.45], sunI: 0.9, env: 0.7, skyI: 0.7, fog: 0.005, fogCol: [0.26, 0.2, 0.26], exp: 1.5, sat: 0.95, tint: [1.02, 0.98, 1.04], con: 1.06, lamps: 1 },
  night: { sky: 'night', night: 1, sun: [38, 140], sunCol: [0.6, 0.7, 1.0], sunI: 0.7, env: 0.7, skyI: 1, fog: 0.006, fogCol: [0.04, 0.035, 0.045], exp: 1.6, sat: 0.9, tint: [1.0, 0.98, 1.04], con: 1.08, lamps: 1 },
  sodium: { sky: 'night', night: 1, sun: [50, 160], sunCol: [1.0, 0.7, 0.42], sunI: 0.6, env: 0.7, skyI: 1, fog: 0.007, fogCol: [0.06, 0.04, 0.025], exp: 1.6, sat: 0.95, tint: [1.06, 0.99, 0.92], con: 1.1, lamps: 1 },
  dark: { sky: 'night', night: 1, sun: [40, 140], sunCol: [0.5, 0.62, 1.0], sunI: 0.5, env: 0.5, skyI: 0.8, fog: 0.01, fogCol: [0.014, 0.02, 0.034], exp: 1.75, sat: 0.75, tint: [0.92, 0.98, 1.1], con: 1.1, lamps: 1 },
  dream: { sky: 'dusk', sun: [20, 200], sunCol: [0.8, 0.75, 1.0], sunI: 1.4, env: 0.9, skyI: 0.9, fog: 0.012, fogCol: [0.25, 0.2, 0.4], exp: 1.3, sat: 1.2, tint: [1.02, 0.96, 1.1], con: 1.1, memory: 0.6, lamps: 1, bloom: 0.3 },
};

// Interiors reuse the outdoor look for the view and the sun through the windows.
// bake/bakeI colour the daylight channel; lamp/lampI the artificial one.
export const INSIDE = {
  day: { bake: [0.95, 0.95, 1.0], bakeI: 1.5, lampI: 0.35, pane: [1.8, 1.85, 2.0], amb: 0.22, sun: 1.4 },
  dim: { bake: [0.85, 0.85, 0.9], bakeI: 1.3, lampI: 1.0, pane: [0.9, 0.95, 1.05], amb: 0.18, sun: 0.5 },
  warm: { bake: [1.1, 0.85, 0.6], bakeI: 1.3, lampI: 0.6, pane: [2.0, 1.5, 1.0], amb: 0.2, sun: 1.4 },
  night: { bake: [0.35, 0.42, 0.7], bakeI: 0.5, lampI: 1.3, pane: [0.03, 0.035, 0.06], amb: 0.1, sun: 0 },
  candle: { bake: [0.3, 0.4, 0.7], bakeI: 0.45, lampI: 1.5, lamp: [1.0, 0.6, 0.3], pane: [0.03, 0.045, 0.09], amb: 0.07, sun: 0, exp: 1.3 },
  // windowless, artificially lit rooms
  lit: { bake: [1.0, 0.95, 0.88], bakeI: 1.2, lampI: 0.9, lamp: [1.0, 0.85, 0.68], pane: [1, 1, 1], amb: 0.2, sun: 0, lampsOn: 1 },
  fluor: { bake: [0.9, 1.0, 0.98], bakeI: 1.5, lampI: 0.8, lamp: [0.92, 1.0, 0.95], pane: [1, 1, 1], amb: 0.25, sun: 0, lampsOn: 1 },
  lounge: { bake: [0.9, 0.7, 0.75], bakeI: 0.9, lampI: 1.2, lamp: [1.0, 0.72, 0.5], pane: [0.2, 0.2, 0.3], amb: 0.15, sun: 0, lampsOn: 1, haze: 0.008, glow: 0.0012, bloom: 0.2 },
  moody: { bake: [0.6, 0.65, 0.8], bakeI: 0.6, lampI: 1.2, pane: [0.3, 0.35, 0.45], amb: 0.1, sun: 0.6, exp: 1.25, lampsOn: 1 },
  stage: { bake: [0.5, 0.5, 0.9], bakeI: 0.5, lampI: 1.4, lamp: [1.0, 0.8, 0.7], pane: [0.05, 0.05, 0.1], amb: 0.08, sun: 0, exp: 1.2, lampsOn: 1, haze: 0.01, glow: 0.002, bloom: 0.25 },
};
export function insideFor(look) {
  return { night: 'night', sodium: 'night', dark: 'candle', dusk: 'night', overcast: 'dim', coast: 'dim', sunset: 'warm', golden: 'warm', morning: 'warm', dream: 'stage' }[look] || 'day';
}
