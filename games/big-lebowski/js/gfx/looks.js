// Lighting and grade for each time of day and mood. Los Angeles, early nineties.
// sun: [elevation deg, azimuth deg]; colours are linear multipliers.
// A scene may override any field with `opts: { look: {...}, ins: {...} }`.
// skyTint, desat: grade of the sky. smog, smogH, smogCol: the band of haze on the horizon. fogOwn: share of fogCol kept over the sky's own.
// city: glow of the city in a night sky; stars, moon: how much of them shows. shade, high: split toning of the grade.
// far, farNight: how brightly the distant scenery is lit and how far its lights have come on.
export const LOOKS = {
  day: { sky: 'sunny', sun: [46, 210], sunCol: [1.0, 0.92, 0.8], sunI: 3.7, env: 0.95, skyI: 1.05, skyTint: [1.08, 1.0, 0.94], desat: 0.12, smog: 0.55, smogH: 0.1, smogCol: [0.82, 0.8, 0.76],
    fog: 0.0024, fogH: 0.012, fogCol: [0.78, 0.76, 0.72], fogOwn: 0.7, exp: 0.95, sat: 1.06, tint: [1.04, 1.0, 0.95], con: 1.07, shade: [-0.005, 0.0, 0.012], high: [0.015, 0.005, -0.012] },
  noon: { sky: 'clear', sun: [65, 190], sunCol: [1.0, 0.96, 0.9], sunI: 3.9, env: 1.0, skyI: 1.05, desat: 0.15, smog: 0.4, smogH: 0.08, smogCol: [0.85, 0.86, 0.86],
    fog: 0.0018, fogH: 0.012, fogCol: [0.8, 0.82, 0.84], fogOwn: 0.6, exp: 0.9, sat: 1.08, tint: [1.02, 1.0, 0.97], con: 1.08 },
  haze: { sky: 'sunny', sun: [32, 230], sunCol: [1.0, 0.82, 0.6], sunI: 3.0, env: 1.0, skyI: 1.0, skyTint: [1.15, 1.0, 0.85], desat: 0.35, smog: 0.85, smogH: 0.16, smogCol: [0.72, 0.6, 0.46],
    fog: 0.0042, fogH: 0.01, fogCol: [0.68, 0.57, 0.45], fogOwn: 1, fogSun: 0.06, vol: 0.003, exp: 0.95, sat: 1.04, tint: [1.06, 1.0, 0.91], con: 1.08, shade: [0.01, 0.0, -0.005], high: [0.02, 0.008, -0.015] },
  morning: { sky: 'early', sun: [16, 110], sunCol: [1.0, 0.82, 0.64], sunI: 3.0, env: 1.0, skyI: 1.0, desat: 0.2, smog: 0.6, smogH: 0.12, smogCol: [0.8, 0.72, 0.66],
    fog: 0.0045, fogH: 0.05, fogCol: [0.72, 0.68, 0.66], fogOwn: 0.7, exp: 1.05, sat: 1.0, tint: [1.03, 1.0, 0.97], con: 1.05, shade: [0, 0.003, 0.012] },
  golden: { sky: 'amber', sun: [12, 250], sunCol: [1.0, 0.66, 0.36], sunI: 4.2, env: 0.8, skyI: 1.0, skyTint: [1.12, 1.0, 0.88], desat: 0.15, smog: 0.7, smogH: 0.12, smogCol: [0.8, 0.54, 0.32],
    fog: 0.0032, fogH: 0.012, fogCol: [0.66, 0.47, 0.33], fogOwn: 0.85, fogSun: 0.07, vol: 0.0035, exp: 1.0, sat: 1.1, tint: [1.07, 1.0, 0.9], con: 1.08, shade: [0.0, -0.004, 0.015], high: [0.025, 0.01, -0.02] },
  sunset: { sky: 'sundown', sun: [6, 270], sunCol: [1.0, 0.5, 0.22], sunI: 3.6, env: 0.7, skyI: 0.95, skyTint: [1.15, 0.95, 0.85], smog: 0.75, smogH: 0.12, smogCol: [0.9, 0.46, 0.24],
    fog: 0.004, fogH: 0.012, fogCol: [0.62, 0.38, 0.28], fogOwn: 0.85, fogSun: 0.09, vol: 0.0035, exp: 1.0, sat: 1.12, tint: [1.06, 0.99, 0.92], con: 1.1, shade: [0.005, -0.005, 0.02], high: [0.02, 0.005, -0.015] },
  overcast: { sky: 'overcast', sun: [40, 200], sunCol: [0.95, 0.95, 1.0], sunI: 1.0, env: 1.5, skyI: 1.3, fog: 0.005, fogCol: [0.52, 0.52, 0.53], exp: 1.05, sat: 0.88, tint: [1.0, 1.0, 1.0], con: 1.06 },
  coast: { sky: 'smog', sun: [24, 250], sunCol: [1.0, 0.93, 0.84], sunI: 2.3, env: 1.1, skyI: 1.15, skyTint: [0.95, 1.0, 1.08], smog: 0.5, smogH: 0.1, smogCol: [0.6, 0.63, 0.66],
    fog: 0.0032, fogH: 0.015, fogCol: [0.58, 0.61, 0.65], fogOwn: 0.8, exp: 1.0, sat: 0.95, tint: [1, 1, 1.01], con: 1.08 },
  dusk: { sky: 'dusk', sun: [8, 270], sunCol: [1.0, 0.55, 0.42], sunI: 0.8, env: 0.65, skyI: 0.6, skyTint: [1.0, 0.95, 1.05], desat: 0.25, smog: 0.7, smogH: 0.1, smogCol: [0.42, 0.24, 0.2],
    fog: 0.0045, fogH: 0.012, fogCol: [0.24, 0.17, 0.2], fogOwn: 0.8, exp: 1.5, sat: 1.02, tint: [1.03, 0.98, 1.03], con: 1.07, lamps: 1, lightK: 2.2, shade: [0, 0, 0.02], high: [0.02, 0.005, -0.01] },
  night: { sky: 'night', night: 1, sun: [38, 140], sunCol: [0.62, 0.7, 1.0], sunI: 0.4, env: 0.45, skyI: 1, skyTint: [1.0, 0.95, 1.0], city: [0.075, 0.042, 0.026], stars: 0.25, moon: 0.6,
    fog: 0.005, fogH: 0.015, fogCol: [0.05, 0.038, 0.04], exp: 1.6, sat: 1.0, tint: [1.02, 0.99, 1.02], con: 1.1, lamps: 1, fill: [0.14, 0.13, 0.17], shade: [0, 0.004, 0.014], high: [0.02, 0.008, -0.01] },
  sodium: { sky: 'night', night: 1, sun: [50, 160], sunCol: [1.0, 0.66, 0.36], sunI: 0.4, env: 0.45, skyI: 1, skyTint: [1.1, 0.9, 0.75], city: [0.13, 0.062, 0.022], stars: 0.08, moon: 0,
    fog: 0.006, fogH: 0.015, fogCol: [0.075, 0.045, 0.024], exp: 1.6, sat: 1.02, tint: [1.07, 0.99, 0.9], con: 1.1, lamps: 1, fill: [0.2, 0.14, 0.1], glow: 0.002, shade: [0.004, 0.004, 0.008], high: [0.025, 0.01, -0.02] },
  dark: { sky: 'night', night: 1, sun: [40, 140], sunCol: [0.5, 0.62, 1.0], sunI: 0.5, env: 0.5, skyI: 0.85, city: [0.012, 0.009, 0.01], stars: 0.9,
    fog: 0.009, fogCol: [0.014, 0.02, 0.034], exp: 1.75, sat: 0.8, tint: [0.92, 0.98, 1.1], con: 1.1, lamps: 1 },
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
