// Lighting and grade for each time of day and mood: saturated, hard and a little grimy, like pushed 35 mm stock.
// sun: [elevation deg, azimuth deg]; colours are linear multipliers.
// Stock, shared by looks and interiors: shade and high tint shadows and highlights, vib lifts muted colour,
// toe crushes the blacks, halo reddens the glow round lights, crisp sharpens broad detail, vig darkens corners, grain, bloom, grime.
// rim and rim2 edge figures from either side; key lifts faces toward the lens.
export const STOCK = { shade: [0.95, 1.0, 1.06], high: [1.03, 1.0, 0.97], vib: 0.15, toe: 0.012, halo: 0.05, fringe: 0, crisp: 0.15, vig: 0.8, grain: 0.022, grime: 0.3 };

export const LOOKS = {
  winter: { sky: 'clear', sun: [16, 200], sunCol: [1.0, 0.86, 0.7], sunI: 3.2, env: 0.9, skyI: 1.0, fog: 0.0025, fogCol: [0.62, 0.7, 0.82], exp: 1.0, sat: 0.95, tint: [0.97, 1.0, 1.05], con: 1.1, frost: 0.22 },
  day: { sky: 'day', sun: [42, 210], sunCol: [1.0, 0.95, 0.86], sunI: 3.6, env: 0.8, skyI: 1.1, fog: 0.0025, fogCol: [0.6, 0.68, 0.8], exp: 0.98, sat: 1.08, tint: [1.01, 1, 0.98], con: 1.12, shade: [0.9, 0.99, 1.1], high: [1.04, 1.0, 0.95], vib: 0.3, crisp: 0.3 },
  summer: { sky: 'day', sun: [50, 230], sunCol: [1.0, 0.92, 0.78], sunI: 3.7, env: 0.95, skyI: 1.1, fog: 0.0018, fogCol: [0.68, 0.74, 0.82], exp: 0.97, sat: 1.15, tint: [1.04, 1.0, 0.94], con: 1.1, memory: 0.12, high: [1.08, 1.0, 0.9], halo: 0.08, crisp: 0.25 },
  // Edinburgh grey: a cool, heavy sky with the colour of shopfronts and coats pushed through it
  overcast: { sky: 'overcast', skyTint: [0.95, 0.99, 1.05], sun: [40, 200], sunCol: [0.92, 0.95, 1.0], sunI: 1.5, env: 1.15, skyI: 1.05, fog: 0.003, fogCol: [0.44, 0.48, 0.54], exp: 1.08, sat: 0.95, tint: [0.99, 1.0, 1.02], con: 1.14, shade: [0.92, 1.0, 1.08], high: [1.02, 1.0, 0.99], vib: 0.3, toe: 0.02, grime: 0.4, crisp: 0.3 },
  rain: { sky: 'overcast', skyTint: [0.9, 0.97, 1.08], sun: [40, 200], sunCol: [0.8, 0.88, 1.0], sunI: 0.6, env: 1.2, skyI: 1.0, fog: 0.01, fogCol: [0.4, 0.43, 0.48], exp: 1.2, sat: 0.88, tint: [0.96, 1.0, 1.05], con: 1.14, wet: 1, rain: 1, shade: [0.86, 1.0, 1.12], high: [1.0, 1.0, 1.0], vib: 0.3, grime: 0.4 },
  coast: { sky: 'overcast', sun: [18, 160], sunCol: [1.0, 0.92, 0.82], sunI: 1.8, env: 1.1, skyI: 1.1, fog: 0.0028, fogCol: [0.5, 0.52, 0.55], exp: 1.0, sat: 0.9, tint: [0.98, 1.0, 1.02], con: 1.12 },
  mist: { sky: 'mist', sun: [14, 110], sunCol: [1.0, 0.9, 0.78], sunI: 2.2, env: 1.2, skyI: 1.2, fog: 0.02, fogH: 0.12, fogCol: [0.62, 0.62, 0.62], exp: 1.1, sat: 0.92, tint: [1, 1, 1], con: 1.06, toe: 0, crisp: 0 },
  golden: { sky: 'golden', sun: [13, 250], sunCol: [1.0, 0.66, 0.36], sunI: 4.0, env: 0.8, skyI: 1.0, fog: 0.0035, fogCol: [0.55, 0.5, 0.46], exp: 1.05, sat: 1.12, tint: [1.05, 1.0, 0.93], con: 1.12, shade: [0.92, 0.96, 1.12], high: [1.08, 1.0, 0.9], halo: 0.1, crisp: 0.25 },
  autumn: { sky: 'clear', sun: [28, 220], sunCol: [1.0, 0.85, 0.65], sunI: 3.6, env: 0.9, skyI: 1.0, fog: 0.0025, fogCol: [0.6, 0.66, 0.74], exp: 1.0, sat: 1.1, tint: [1.03, 1.0, 0.96], con: 1.1 },
  sunset: { sky: 'sunset', sun: [7, 270], sunCol: [1.0, 0.5, 0.22], sunI: 3.6, env: 0.6, skyI: 0.8, fog: 0.004, fogCol: [0.5, 0.34, 0.28], exp: 1.0, sat: 1.12, tint: [1.06, 0.99, 0.92], con: 1.12, memory: 0.2, shade: [0.95, 0.92, 1.15], halo: 0.1 },
  dawn: { sky: 'dawn', sun: [8, 100], sunCol: [1.0, 0.7, 0.5], sunI: 2.6, env: 0.9, skyI: 1.0, fog: 0.008, fogH: 0.1, fogCol: [0.55, 0.5, 0.5], exp: 1.15, sat: 1.02, tint: [1, 1, 1.02], con: 1.1, shade: [0.88, 0.97, 1.15], high: [1.1, 1.0, 0.9], halo: 0.08 },
  dusk: { sky: 'dusk', sun: [10, 270], sunCol: [0.95, 0.55, 0.5], sunI: 0.9, env: 0.6, skyI: 0.6, fog: 0.006, fogCol: [0.22, 0.2, 0.28], exp: 1.5, sat: 0.98, tint: [0.98, 0.98, 1.06], con: 1.12, lamps: 1, shade: [0.88, 0.95, 1.18], high: [1.1, 0.98, 0.9], halo: 0.1 },
  // city night: sodium in the lights, teal in the dark, an orange glow low in the sky
  night: { sky: 'night', night: 1, sun: [38, 140], sunCol: [0.55, 0.7, 1.0], sunI: 0.7, env: 0.6, skyI: 1, fog: 0.006, fogCol: [0.026, 0.028, 0.04], exp: 1.6, sat: 0.85, tint: [0.95, 0.99, 1.06], con: 1.14, lamps: 1, glow: 1, shade: [0.86, 1.0, 1.14], high: [1.08, 0.99, 0.9], vib: 0.3, halo: 0.12, rim: [0.05, 0.08, 0.14], rim2: [0.12, 0.06, 0.02] },
  dark: { sky: 'night', night: 1, sun: [40, 140], sunCol: [0.5, 0.62, 1.0], sunI: 0.5, env: 0.5, skyI: 0.8, fog: 0.01, fogCol: [0.014, 0.02, 0.034], exp: 1.75, sat: 0.8, tint: [0.92, 0.98, 1.1], con: 1.12, lamps: 1, glow: 0.4 },
  // under the floodlights: hard white light on the pitch, the town beyond falling away to black
  floodlit: { sky: 'night', night: 1, sun: [55, 150], sunCol: [0.92, 0.97, 1.0], sunI: 1.6, env: 0.5, skyI: 0.8, fog: 0.008, fogCol: [0.012, 0.016, 0.02], exp: 1.25, sat: 1.1, tint: [0.98, 1.01, 1.02], con: 1.14, lamps: 1, glow: 0.6,
    flood: 1, shade: [0.88, 1.0, 1.12], high: [1.02, 1.0, 0.98], vib: 0.2, toe: 0.02, halo: 0.06, bloom: 0.2, grime: 0.2, rim: [0.3, 0.34, 0.4], rim2: [0.25, 0.28, 0.34], fill: [0.05, 0.055, 0.06] },
  dream: { sky: 'dusk', sun: [20, 200], sunCol: [0.7, 0.8, 1.0], sunI: 1.2, env: 0.8, skyI: 0.8, fog: 0.03, fogCol: [0.3, 0.32, 0.4], exp: 1.2, sat: 0.4, tint: [0.95, 1, 1.1], con: 1.15, memory: 1, crisp: 0 },
  // far below the surface. `sea` is the height of the surface.
  underwater: { sky: 'night', night: 1, sun: [75, 30], sunCol: [0.4, 0.8, 1.0], sunI: 2.2, env: 1.0, skyI: 1, fog: 0.03, fogH: 0.0001, fogCol: [0.01, 0.16, 0.27], exp: 1.25, sat: 1.1, tint: [0.85, 1.0, 1.1], con: 1.1, lamps: 1, sea: 30,
    shade: [0.9, 1.02, 1.08], high: [1.0, 1.02, 1.0], toe: 0.01, grime: 0, crisp: 0, rim: [0.1, 0.3, 0.4], fill: [0.05, 0.14, 0.2] },
};

// Interiors reuse the outdoor look for the view and the sun through the windows.
// Their own sat, con and tint multiply those of the look. shape deepens dim corners; air thickens the haze in the room.
export const INSIDE = {
  day: { bake: [0.85, 0.92, 1.05], bakeI: 1.5, lampI: 0.35, pane: [1.6, 1.8, 2.1], amb: 0.22, sun: 1.4, shape: 0.25, grime: 0.15, key: 0.15 },
  dim: { bake: [0.75, 0.82, 0.95], bakeI: 1.3, lampI: 1.0, pane: [0.8, 0.9, 1.05], amb: 0.18, sun: 0.5, shape: 0.35, grime: 0.3, key: 0.2, rim: [0.05, 0.06, 0.08] },
  night: { bake: [0.3, 0.42, 0.72], bakeI: 0.5, lampI: 1.3, pane: [0.02, 0.03, 0.06], amb: 0.1, sun: 0, shape: 0.4, grime: 0.3, key: 0.2, con: 1.04, sat: 0.95, rim: [0.04, 0.07, 0.13], rim2: [0.1, 0.05, 0.02] },
  candle: { bake: [0.3, 0.4, 0.7], bakeI: 0.45, lampI: 1.5, pane: [0.03, 0.045, 0.09], amb: 0.07, sun: 0, exp: 1.3, shape: 0.4 },
  vigil: { bake: [0.3, 0.4, 0.7], bakeI: 0.12, lampI: 0.6, pane: [0.005, 0.007, 0.014], amb: 0.04, sun: 0, exp: 1.15 },
  // a squat: sickly daylight through dirty glass, bare bulbs, deep corners and dust in the air
  squalid: { bake: [0.86, 0.88, 0.74], bakeI: 1.1, lampI: 1.0, lamp: [1.0, 0.6, 0.34], pane: [1.15, 1.15, 1.0], amb: 0.14, sun: 0.75, exp: 1.16,
    shape: 0.6, grime: 0.8, air: 1.2, con: 1.1, sat: 1.0, shade: [0.9, 1.0, 1.1], high: [1.04, 1.0, 0.96], toe: 0.02, vig: 1.0, grain: 0.028, key: 0.3, rim: [0.08, 0.1, 0.09], rim2: [0.14, 0.07, 0.03] },
  // a boozer: amber pools under the lamps, smoke hanging, mahogany shadows
  pub: { bake: [0.74, 0.76, 0.74], bakeI: 0.7, lampI: 1.45, lamp: [1.0, 0.7, 0.42], pane: [0.5, 0.52, 0.58], amb: 0.13, sun: 0.3, exp: 1.28,
    shape: 0.5, grime: 0.6, air: 1.4, con: 1.06, sat: 1.0, shade: [0.95, 0.97, 1.08], high: [1.05, 1.0, 0.94], vig: 0.95, halo: 0.08, bloom: 0.16, key: 0.25, rim: [0.14, 0.08, 0.03], rim2: [0.05, 0.07, 0.1] },
  // a nightclub: coloured lamps on the move through thick haze
  club: { bake: [0.4, 0.3, 0.9], bakeI: 0.6, lampI: 1.3, lamp: [1.0, 0.2, 0.45], pane: [0.02, 0.02, 0.05], amb: 0.1, sun: 0, exp: 1.4,
    show: 1, shape: 0.4, grime: 0.3, air: 2.2, con: 1.08, sat: 1.15, vib: 0.3, shade: [0.92, 0.94, 1.15], high: [1.03, 0.99, 1.0], toe: 0.02, halo: 0.08, bloom: 0.2, vig: 0.95, key: 0.25, rim: [0.3, 0.08, 0.25], rim2: [0.06, 0.2, 0.4] },
  // strip-lit tubes: cold cyan against hot magenta
  neon: { bake: [0.25, 0.6, 1.0], bakeI: 1.1, lampI: 1.4, lamp: [1.0, 0.25, 0.8], pane: [0.02, 0.03, 0.06], amb: 0.1, sun: 0, exp: 1.4,
    show: 0.8, neon: 1, shape: 0.5, grime: 0.4, air: 2.2, con: 1.08, sat: 1.2, vib: 0.3, shade: [0.8, 1.02, 1.2], high: [1.1, 0.95, 1.05], toe: 0.02, bloom: 0.24, key: 0.3, rim: [0.05, 0.35, 0.5], rim2: [0.45, 0.06, 0.3] },
  // institutions: flat fluorescent light with a green cast
  clinical: { bake: [0.84, 1.0, 1.0], bakeI: 1.3, lampI: 1.2, lamp: [0.84, 1.0, 0.95], pane: [1.5, 1.7, 1.8], amb: 0.25, sun: 0.6,
    shape: 0.2, grime: 0.1, air: 0.6, con: 1.03, sat: 0.95, shade: [0.88, 1.04, 1.04], high: [0.98, 1.02, 1.0], halo: 0.02, vig: 0.8, key: 0.1, rim: [0.05, 0.08, 0.08] },
  // cold turkey: bruised teal daylight, feverish lamps, light that will not keep still
  fever: { bake: [0.55, 0.92, 0.85], bakeI: 0.9, lampI: 1.2, lamp: [1.0, 0.42, 0.25], pane: [0.6, 0.95, 0.9], amb: 0.11, sun: 0.5, exp: 1.2,
    uneasy: 1, shape: 0.6, grime: 0.6, air: 1.3, con: 1.1, sat: 1.05, shade: [0.84, 1.02, 1.18], high: [1.0, 0.99, 1.04], toe: 0.025, vig: 1.1, grain: 0.03, fringe: 0.002, key: 0.3, rim: [0.06, 0.2, 0.22], rim2: [0.22, 0.07, 0.03] },
  warm: { bake: [1.05, 0.9, 0.74], bakeI: 1.3, lampI: 0.6, pane: [2.0, 1.5, 1.0], amb: 0.2, sun: 1.4, shape: 0.25, grime: 0.15, high: [1.05, 1.0, 0.95], halo: 0.08, key: 0.15, rim: [0.1, 0.07, 0.04] },
};
export function insideFor(look) {
  return { night: 'night', dark: 'candle', dusk: 'night', rain: 'dim', overcast: 'dim', coast: 'dim', sunset: 'warm', golden: 'warm', dawn: 'warm', dream: 'candle' }[look] || 'day';
}

// The stock for a look, or for an interior under it.
// Indoors the stock is the room's own, save for what a scene asks of the look outright (`asked`).
export function stockFor(L, I, asked = {}) {
  const pick = k => I ? I[k] ?? asked?.[k] ?? STOCK[k] : L[k] ?? STOCK[k];
  const s = {}; for (const k in STOCK) s[k] = pick(k);
  if (I && I.crisp === undefined && asked?.crisp === undefined) s.crisp = 0.1;
  s.sat = L.sat * (I?.sat ?? 1); s.con = L.con * (I?.con ?? 1);
  if (asked?.sat < 0.9) s.vib *= Math.max(0, (asked.sat - 0.6) / 0.3); // a scene meant to be drab stays drab
  s.tint = I?.tint ? L.tint.map((c, i) => c * I.tint[i]) : L.tint;
  return s;
}

// The level each kind of place is metered toward, as mean log2 luminance before tone mapping.
const AIM = { day: -3.6, dim: -4.2, night: -4.6, candle: -4.7, vigil: -5.4, squalid: -4.6, pub: -4.5, club: -4.6, neon: -4.5, clinical: -3.5, fever: -4.3, warm: -3.8 };
for (const k in AIM) INSIDE[k].aim = AIM[k];
const AIM_OUT = { overcast: -3.3, rain: -3.6, dusk: -4.0, dawn: -3.4, sunset: -3.4, golden: -3.2, floodlit: -4.6, mist: -2.9, summer: -3.1 };
for (const k in AIM_OUT) LOOKS[k].aim = AIM_OUT[k];
