// Lighting presets, one per LIGHTING id. Pure data.
// Colours are sRGB. Sky, fog and cloud colours are what should appear on screen.
//   sun      { dir | az, el, color, intensity, shadow, soft, size, glow, disc }  dir points toward the light; az, el in degrees
//   sky      { top, mid, horizon, glow, glowSize, ground, stars, moon, moonSize, moonDir, clouds, cloudColor, cloudShade, cloudScale, cirrus, gain }
//   ambient  { color, intensity, ground, hdriMix }   mean light from all around
//   fog      { color, density, falloff, height, max, start, sun }
//   bounce, rim, fill  { color, intensity }
//   grade    { exposure, saturation, contrast, vignette, bloom, threshold, warmth, shade, high, lift, grain, adapt }
//   shape    share of the ambient light handed to the key, for crisper modelling. lampReach scales how far lamps carry.
//   vol      volumetric sunlight. haze: glow around lamps. dapple: leaf shadows. gaps: openings in canopy shadows. wet, snow, wind, lightning, pulse, cycle, tv

const OUT = {
  interior: false, hdri: 'meadow',
  sun: { az: 35, el: 48, color: '#fff0dc', intensity: 3.2, shadow: 1, soft: 1.6, size: 1.6, glow: 0.5, disc: 1 },
  sky: { top: '#2f6fb8', mid: '#6aa6d6', horizon: '#c4dbe6', glow: '#fff4e4', glowSize: 1, ground: '#5a5a40', stars: 0, moon: 0, moonSize: 5, clouds: 0.4, cloudColor: '#fffaf2', cloudShade: '#8498b8', cloudScale: 1, cirrus: 0.12, gain: 1 },
  ambient: { color: '#b8cce8', intensity: 0.55, ground: '#7a6a48', hdriMix: 0.5 },
  fog: { density: 0.0022, falloff: 0.012, height: 0, max: 0.92, start: 8, sun: 0.5 },
  bounce: { intensity: 0.22 }, rim: { color: '#fff0d8', intensity: 0.35 }, fill: { color: '#fff4e8', intensity: 0.16 },
  grade: { exposure: 1, bloom: 0.06, threshold: 1.3, vignette: 0.28, grain: 0.012, warmth: 0, adapt: 0.6 },
  vol: 0.5, rays: 0.4, haze: 0.4, dapple: 0, wet: 0, snow: 0, wind: 1, lightning: 0, pulse: 0, cycle: 0, tv: 0, glow: 1, lamps: 0.5, lampReach: 1, shape: 0.3, contact: 1, gi: 0.6,
};
const IN = {
  ...OUT, interior: true, hdri: 'room', outside: 'day',
  sun: { az: 50, el: 42, color: '#ffd8a8', intensity: 1.8, shadow: 0.8, soft: 2.4, size: 1.6, glow: 0.5, disc: 1 },
  ambient: { color: '#c0b0a0', intensity: 0.32, ground: '#6a5040', hdriMix: 0.85 },
  fog: { color: '#3a2c20', density: 0.006, falloff: 0.02, height: 0, max: 0.6, start: 6, sun: 0.2 },
  bounce: { intensity: 0.25 }, rim: { color: '#ffc890', intensity: 0.5 }, fill: { color: '#ffe8d0', intensity: 0.26 },
  grade: { exposure: 1, bloom: 0.08, threshold: 1.1, vignette: 0.38, grain: 0.016, warmth: 0, adapt: 0.7 },
  vol: 0.6, rays: 0, haze: 0.8, wind: 0.15, lamps: 1, lampReach: 0.8, shape: 0.25, gi: 0.7,
};
const NIGHT = {
  hdri: 'night',
  sun: { az: 200, el: 32, color: '#80a8ff', intensity: 1.1, shadow: 0.9, soft: 2.2, glow: 0.6 },
  sky: { top: '#0a1430', mid: '#162a4c', horizon: '#2a4466', glow: '#6a90c0', stars: 1, moon: 1, moonSize: 4, clouds: 0.3, cloudColor: '#5a7498', cloudShade: '#14203a', ground: '#141820', cirrus: 0.1 },
  ambient: { color: '#4a74c8', intensity: 0.3, ground: '#303c48' },
  fog: { color: '#22364e', density: 0.004, falloff: 0.02, start: 6, sun: 0.4 },
  bounce: { intensity: 0.15 }, rim: { color: '#90b8ff', intensity: 0.8 }, fill: { color: '#b8ccff', intensity: 0.26 },
  grade: { bloom: 0.1, threshold: 0.9, vignette: 0.4, grain: 0.02 },
  vol: 0.5, rays: 0.15, haze: 1.2, glow: 1.3, lamps: 1.1, lampReach: 0.85, shape: 0.25,
};

const merge = (a, b) => {
  const o = { ...a };
  for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? { ...a[k], ...b[k] } : b[k];
  return o;
};
const out = o => merge(OUT, o), inn = o => merge(IN, o), night = o => merge(merge(OUT, NIGHT), o);

export const PRESETS = {
  neutral: out({ hdri: 'studio', shape: 0, sun: { az: 40, el: 50, color: '#ffffff', intensity: 2.6 },
    sky: { top: '#7c8a9c', mid: '#a4aeb8', horizon: '#c8ccd0', clouds: 0, cirrus: 0, ground: '#707070', glow: '#ffffff' },
    ambient: { color: '#d0d4d8', intensity: 0.6, ground: '#808080' }, fog: { density: 0.001 }, rim: { intensity: 0.2 },
    grade: { saturation: 1, contrast: 1, vignette: 0.15, grain: 0, adapt: 0, bloom: 0.04 }, vol: 0, rays: 0, lamps: 1 }),

  storybook: inn({ hdri: 'studio', sun: { az: 30, el: 55, color: '#ffe2b0', intensity: 2.6, shadow: 0.6, soft: 3 },
    ambient: { color: '#e0c098', intensity: 0.7, ground: '#8a6040' }, fog: { color: '#4a3420', density: 0.004 },
    grade: { vignette: 0.45, bloom: 0.05, grain: 0.02 }, vol: 0.2, shape: 0.1, rim: { intensity: 0.3 } }),

  day: out({ sun: { az: 35, el: 50, color: '#fff0d6', intensity: 3.8 },
    sky: { top: '#2a70b8', mid: '#5c9ed4', horizon: '#bcd8e4', clouds: 0.45 }, ambient: { color: '#b0c8e8', intensity: 0.42, ground: '#6a7048' },
    fog: { color: '#a8c4d4', density: 0.0018 } }),

  morning: out({ sun: { az: 80, el: 30, color: '#ffe4c0', intensity: 3.0, glow: 0.7 },
    sky: { top: '#4478b8', mid: '#88b0d4', horizon: '#dcdcd4', glow: '#ffe4c0', clouds: 0.3, cloudColor: '#fff4e4', cloudShade: '#90a0bc' },
    ambient: { color: '#b4c8e4', intensity: 0.6 }, fog: { color: '#b8c4cc', density: 0.003, falloff: 0.05, sun: 0.7, start: 8 },
    vol: 0.9, rays: 0.5, rim: { color: '#ffdcb0', intensity: 0.5 } }),

  golden: out({ hdri: 'golden', sun: { az: 110, el: 24, color: '#ffc488', intensity: 3.6, glow: 0.7, size: 2.2 },
    sky: { top: '#3a66b8', mid: '#7498d0', horizon: '#dcc8b4', glow: '#ffcc98', glowSize: 1.1, clouds: 0.3, cloudColor: '#ffd4a4', cloudShade: '#807c94', cirrus: 0.08 },
    ambient: { color: '#a4b4d8', intensity: 0.55, ground: '#8a6848' }, fog: { color: '#a8aab4', density: 0.0015, falloff: 0.02, sun: 0.8 },
    bounce: { color: '#e0a870', intensity: 0.2 }, rim: { color: '#ffb870', intensity: 0.7 }, vol: 0.5, rays: 0.4, grade: { bloom: 0.07 }, lamps: 0.8, shape: 0.4 }),

  sunset: out({ hdri: 'golden', sun: { az: 160, el: 9, color: '#ffb060', intensity: 3.0, glow: 1.0, size: 5, disc: 0.8 },
    sky: { top: '#8a6448', mid: '#e09a30', horizon: '#f8c050', glow: '#ffe080', glowSize: 1.5, clouds: 0.25, cloudColor: '#ffc060', cloudShade: '#9a5a30', cirrus: 0.2, ground: '#6a3a20' },
    ambient: { color: '#c8a898', intensity: 0.5, ground: '#8a5028', hdriMix: 0.3 }, fog: { color: '#d8a060', density: 0.0025, falloff: 0.02, sun: 1.2 },
    rim: { color: '#ffb050', intensity: 1 }, fill: { color: '#ffd0a8', intensity: 0.24 }, vol: 1, rays: 0.7, grade: { bloom: 0.1 }, lamps: 1, shape: 0.2 }),

  dusk: out({ hdri: 'dusk', sun: { az: 200, el: 10, color: '#ffa878', intensity: 1.5, glow: 0.8, size: 2.5, disc: 0.4, shadow: 0.8 },
    sky: { top: '#2a2c48', mid: '#5a5468', horizon: '#c08a68', glow: '#e8a070', glowSize: 1.4, clouds: 0.5, cloudColor: '#a08078', cloudShade: '#3a3648', stars: 0.3, cirrus: 0.15, ground: '#2a2028' },
    ambient: { color: '#8890b8', intensity: 0.45, ground: '#7a5040' }, fog: { color: '#6a6474', density: 0.0025, falloff: 0.015, sun: 0.7 },
    rim: { color: '#ffa870', intensity: 0.8 }, fill: { color: '#ffd8b8', intensity: 0.3 }, vol: 0.5, rays: 0.3, haze: 1, glow: 1.2, lamps: 1.1, lampReach: 0.85, shape: 0.2, grade: { bloom: 0.09, vignette: 0.38, target: 72 } }),

  night: night({}),

  moonlit: night({ sun: { az: 190, el: 22, color: '#a0c0ff', intensity: 1.8, glow: 1 },
    sky: { top: '#101e44', mid: '#223a6c', horizon: '#44608c', moonSize: 9, clouds: 0.25, cloudColor: '#8098c0', cloudShade: '#1c2c50', stars: 0.8 },
    ambient: { color: '#5880d8', intensity: 0.36 }, fog: { color: '#344a6e', density: 0.005, falloff: 0.04, sun: 0.8 },
    rim: { color: '#a8c8ff', intensity: 1.1 }, vol: 1, rays: 0.4 }),

  overcast: out({ hdri: 'overcast', sun: { az: 60, el: 55, color: '#c8c8e8', intensity: 1.0, shadow: 0.55, soft: 4, disc: 0, glow: 0.15 },
    sky: { top: '#4a4c68', mid: '#5e6080', horizon: '#8084a0', glow: '#a0a0c0', clouds: 0.85, cloudColor: '#9a9cbc', cloudShade: '#44465e', cirrus: 0 },
    ambient: { color: '#a0a4c8', intensity: 0.8, ground: '#5a5860' }, fog: { color: '#70748e', density: 0.005, falloff: 0.015, sun: 0.1 },
    rim: { color: '#b0b8e8', intensity: 0.5 }, vol: 0, rays: 0, wind: 1.4, lamps: 1, shape: 0 }),

  storm: night({ hdri: 'overcast', sun: { az: 60, el: 50, color: '#90b8d0', intensity: 0.9, shadow: 0.6, soft: 3.5, disc: 0, glow: 0.1 },
    sky: { top: '#1a2630', mid: '#2a3a48', horizon: '#44586a', glow: '#7088a0', stars: 0, moon: 0, clouds: 0.95, cloudColor: '#5a6e80', cloudShade: '#18222c', cloudScale: 0.8 },
    ambient: { color: '#7090a8', intensity: 0.45, ground: '#303c40' }, fog: { color: '#34465a', density: 0.012, falloff: 0.02, start: 3, sun: 0 },
    rim: { color: '#90c0e0', intensity: 0.8 }, wet: 1, wind: 3, lightning: 1, vol: 0, rays: 0, shape: 0 }),

  rain: out({ hdri: 'overcast', sun: { az: 60, el: 50, color: '#b0c8d8', intensity: 0.9, shadow: 0.5, soft: 4, disc: 0, glow: 0.1 },
    sky: { top: '#3e4c58', mid: '#56666f', horizon: '#78888f', glow: '#a0b0b8', clouds: 0.95, cloudColor: '#84949c', cloudShade: '#3a4650', cirrus: 0 },
    ambient: { color: '#90a8b8', intensity: 0.7, ground: '#485048' }, fog: { color: '#6a7a84', density: 0.012, falloff: 0.02, start: 3, sun: 0 },
    rim: { color: '#a8c8e0', intensity: 0.6 }, wet: 1, wind: 1.6, vol: 0, rays: 0, haze: 1, lamps: 1, shape: 0, grade: { target: 62 } }),

  snow: out({ hdri: 'snow', sun: { az: 60, el: 40, color: '#d8e0ff', intensity: 1.4, shadow: 0.6, soft: 3.5, disc: 0, glow: 0.3 },
    sky: { top: '#7c88a8', mid: '#98a4c0', horizon: '#b8c2d8', glow: '#e0e8ff', clouds: 0.8, cloudColor: '#c0c8e0', cloudShade: '#7884a4', ground: '#a0a8c0', cirrus: 0 },
    ambient: { color: '#b0c0e8', intensity: 0.8, ground: '#a0a8c0' }, fog: { color: '#a8b4cc', density: 0.014, falloff: 0.01, start: 4, sun: 0.2 },
    bounce: { color: '#c0d0ff', intensity: 0.4 }, rim: { color: '#c8d8ff', intensity: 0.5 }, snow: 0.8, wind: 2.2, vol: 0.2, rays: 0, lamps: 0.8, shape: 0.1 }),

  desert: out({ hdri: 'desert', sun: { az: 40, el: 62, color: '#fff0c8', intensity: 3.8, soft: 1.2 },
    sky: { top: '#3a78c0', mid: '#80b0d8', horizon: '#e8dcc0', glow: '#fff0c0', clouds: 0.1, ground: '#a08050' },
    ambient: { color: '#c0c8d8', intensity: 0.6, ground: '#b08a58' }, fog: { color: '#e0d0b0', density: 0.0018, sun: 0.6 },
    bounce: { color: '#ffc888', intensity: 0.4 }, rim: { color: '#ffe0a0', intensity: 0.5 }, wind: 1.2 }),

  beach: out({ hdri: 'beach', sun: { az: 40, el: 52, color: '#fff4e0', intensity: 3.6 },
    sky: { top: '#1060b0', mid: '#2c90d0', horizon: '#90d8e8', clouds: 0.35, cloudShade: '#90b0d0', ground: '#a09070' },
    ambient: { color: '#a8d0f0', intensity: 0.65, ground: '#b09870' }, fog: { color: '#a0d0e0', density: 0.0012 },
    bounce: { color: '#ffe0b0', intensity: 0.35 }, wind: 1.3 }),

  swamp: out({ hdri: 'woods', sun: { az: -50, el: 28, color: '#ffd0a0', intensity: 3.6, glow: 0.8 },
    sky: { top: '#5a7890', mid: '#a0a898', horizon: '#d8bc90', glow: '#ffb868', clouds: 0.3, cloudColor: '#ffdcb0', cloudShade: '#8a8070', ground: '#3a3020' },
    ambient: { color: '#a4aca4', intensity: 0.42, ground: '#5e4a30', hdriMix: 0.7 }, fog: { color: '#7e7a60', density: 0.006, falloff: 0.06, start: 8, sun: 1 },
    bounce: { color: '#b89060', intensity: 0.25 }, rim: { color: '#ffb868', intensity: 0.8 }, fill: { color: '#ffe0c0', intensity: 0.24 },
    vol: 1.5, rays: 0.7, dapple: 0.5, wind: 0.6, lamps: 0.8, shape: 0.15 }),

  forest: out({ hdri: 'forest', sun: { az: -40, el: 42, color: '#ffe8b8', intensity: 3.4 },
    sky: { top: '#4a80b0', mid: '#88b0c0', horizon: '#c8d0b0', ground: '#30381c' },
    ambient: { color: '#a8b8a8', intensity: 0.42, ground: '#5a5028', hdriMix: 0.8 }, fog: { color: '#6e7a64', density: 0.007, falloff: 0.04, start: 8, sun: 1 },
    bounce: { color: '#a8a070', intensity: 0.25 }, rim: { color: '#ffd890', intensity: 0.7 }, fill: { color: '#fff0d0', intensity: 0.24 },
    vol: 1.5, rays: 0.7, dapple: 0.6, wind: 0.7, lamps: 0.8, shape: 0.15 }),

  forest_dark: out({ hdri: 'woods', sun: { az: -40, el: 45, color: '#c8d0b0', intensity: 1.3, shadow: 0.9 },
    sky: { top: '#3a4a50', mid: '#5a6a68', horizon: '#7a8478', clouds: 0.7, cloudColor: '#8a9488', cloudShade: '#404a48', ground: '#1c2014' },
    ambient: { color: '#88987a', intensity: 0.4, ground: '#3a3a24', hdriMix: 0.8 }, fog: { color: '#46523f', density: 0.018, falloff: 0.08, start: 5, sun: 0.6 }, grade: { vignette: 0.42, target: 58 },
    rim: { color: '#c0d8b0', intensity: 0.8 }, fill: { color: '#e0e8d0', intensity: 0.3 }, shape: 0.1, vol: 1.6, rays: 0.3, dapple: 0.7, wind: 0.5, lamps: 1.1, haze: 1 }),

  lava: night({ hdri: 'dusk', sun: { az: 200, el: 35, color: '#9090d0', intensity: 1.0, glow: 0.2 },
    sky: { top: '#2a2438', mid: '#4a3448', horizon: '#a04a38', glow: '#ff6030', stars: 0, moon: 0, clouds: 0.8, cloudColor: '#8a5060', cloudShade: '#2a2030', ground: '#ff5018' },
    ambient: { color: '#a07090', intensity: 0.35, ground: '#ff5a20', hdriMix: 0.4 }, fog: { color: '#6a3438', density: 0.008, falloff: 0.03, start: 5, sun: 0.2 },
    bounce: { color: '#ff5a20', intensity: 1.1 }, rim: { color: '#ff8040', intensity: 1.1 }, fill: { color: '#ffb090', intensity: 0.26 },
    shape: 0, vol: 0.3, rays: 0, wind: 1.5, grade: { bloom: 0.1 }, gi: 1 }),

  keep: inn({ hdri: 'hall', outside: 'overcast', sun: { az: 40, el: 40, color: '#c8dcf0', intensity: 2.0 },
    ambient: { color: '#90a8c0', intensity: 0.5, ground: '#505860' }, fog: { color: '#5a6c80', density: 0.012 },
    rim: { color: '#b0d0ff', intensity: 0.6 }, fill: { color: '#e0ecff', intensity: 0.24 }, vol: 1.4 }),

  city: out({ hdri: 'city', sun: { az: 45, el: 38, color: '#ffe0b8', intensity: 3.4, glow: 0.6 },
    sky: { top: '#3c6cc0', mid: '#7ca4d8', horizon: '#d8d4cc', glow: '#ffe0b8', clouds: 0.32, cloudColor: '#fff0e0', cloudShade: '#8c94b4', ground: '#7a6a58' },
    ambient: { color: '#b0c4e8', intensity: 0.6, ground: '#a08060', hdriMix: 0.6 }, fog: { color: '#b4c0cc', density: 0.0013, sun: 0.7 },
    bounce: { color: '#ffc890', intensity: 0.22 }, rim: { color: '#ffd8a8', intensity: 0.5 }, vol: 0.4, wind: 0.7, shape: 0.4 }),

  city_night: night({ hdri: 'city_night', ambient: { color: '#5878c0', intensity: 0.32, ground: '#5a4a40', hdriMix: 0.6 },
    sky: { horizon: '#34445e', stars: 0.6 }, bounce: { color: '#ff9a50', intensity: 0.18 }, fill: { color: '#d8d0d8', intensity: 0.28 }, lamps: 1.1, wind: 0.6 }),

  cottage: inn({ hdri: 'cottage', outside: 'swamp', sun: { az: -40, el: 35, color: '#ffd8b0', intensity: 2.6 },
    ambient: { color: '#b4aca8', intensity: 0.36, ground: '#604a38' }, fog: { color: '#40342a', density: 0.008 },
    rim: { color: '#ffb060', intensity: 0.7 }, vol: 1.6 }),

  palace: inn({ hdri: 'palace', outside: 'city', sun: { az: 60, el: 35, color: '#ffe8cc', intensity: 2.6 },
    ambient: { color: '#c4c8d4', intensity: 0.55, ground: '#887868' }, fog: { color: '#807a74', density: 0.004 },
    rim: { color: '#ffe0b8', intensity: 0.45 }, fill: { intensity: 0.2 }, vol: 1, lamps: 0.7, shape: 0.35, grade: { vignette: 0.3 } }),

  palace_night: inn({ hdri: 'ballroom', outside: 'night', sun: { az: 50, el: 50, color: '#ffb878', intensity: 1.9 },
    ambient: { color: '#c0a090', intensity: 0.3, ground: '#6a3c28' }, fog: { color: '#3a2010', density: 0.008 },
    rim: { color: '#ffa050', intensity: 0.9 }, fill: { color: '#ffc898', intensity: 0.3 }, vol: 0.5, glow: 1.2, lamps: 1.2, grade: { bloom: 0.1 } }),

  bedroom_night: inn({ hdri: 'room', outside: 'moonlit', sun: { az: 180, el: 30, color: '#90c8d0', intensity: 1.8 },
    ambient: { color: '#60908f', intensity: 0.32, ground: '#304040' }, fog: { color: '#1e3438', density: 0.01 },
    rim: { color: '#90d8e0', intensity: 1 }, fill: { color: '#b0d8d8', intensity: 0.26 }, vol: 1.4, glow: 1.2, lamps: 0.7, shape: 0.35 }),

  tavern: inn({ hdri: 'tavern', outside: 'night', sun: { az: 30, el: 55, color: '#ffb078', intensity: 1.7 },
    ambient: { color: '#98949c', intensity: 0.26, ground: '#4a3428' }, fog: { color: '#24160e', density: 0.01 },
    rim: { color: '#ff9048', intensity: 1 }, fill: { color: '#ffc898', intensity: 0.32 }, vol: 0.4, haze: 1, lamps: 1.1, lampReach: 0.7, shape: 0.35, glow: 1.2, grade: { bloom: 0.1, vignette: 0.45, contrast: 1.25 } }),

  factory: inn({ hdri: 'factory', outside: 'day', sun: { az: 30, el: 60, color: '#ffe0b0', intensity: 2.2 },
    ambient: { color: '#b0a898', intensity: 0.45, ground: '#6a5840' }, fog: { color: '#4a4030', density: 0.01 },
    rim: { color: '#ffd090', intensity: 0.7 }, vol: 1.4, glow: 1.2 }),

  alarm: inn({ hdri: 'factory', outside: 'day', sun: { az: 30, el: 60, color: '#ff7050', intensity: 2.0 },
    ambient: { color: '#d06858', intensity: 0.32, ground: '#601810' }, fog: { color: '#4a140c', density: 0.012 },
    rim: { color: '#ff6040', intensity: 1.2 }, fill: { color: '#ffb0a0', intensity: 0.32 }, pulse: 1, vol: 0.8, glow: 1.3, grade: { bloom: 0.1, vignette: 0.45 } }),

  magic: inn({ hdri: 'magic', outside: 'night', sun: { az: 40, el: 50, color: '#ffa8e0', intensity: 2.0 },
    ambient: { color: '#b080d0', intensity: 0.5, ground: '#704080' }, fog: { color: '#5a3068', density: 0.012 },
    rim: { color: '#ff90e0', intensity: 1.2 }, fill: { color: '#ffd8f0', intensity: 0.28 }, bounce: { color: '#c070ff', intensity: 0.4 },
    vol: 1, haze: 1.5, glow: 1.3, grade: { bloom: 0.12, threshold: 0.9 } }),

  dungeon: inn({ hdri: 'cellar', outside: 'night', sun: { az: 30, el: 60, color: '#98b8c8', intensity: 1.6 },
    ambient: { color: '#6a8890', intensity: 0.32, ground: '#303838' }, fog: { color: '#1c2a2c', density: 0.018 },
    rim: { color: '#90c0d0', intensity: 1 }, fill: { color: '#c0d0d8', intensity: 0.32 }, vol: 1.6, wet: 0.35, lamps: 1.2, grade: { vignette: 0.45 } }),

  barn: inn({ hdri: 'barn', outside: 'morning', sun: { az: 60, el: 32, color: '#ffd090', intensity: 3.0, shadow: 0.8 },
    ambient: { color: '#b8a898', intensity: 0.36, ground: '#806038' }, fog: { color: '#6a5034', density: 0.014 },
    rim: { color: '#ffc880', intensity: 0.9 }, vol: 2.2 }),

  forge: inn({ hdri: 'forge', outside: 'dusk', sun: { az: 40, el: 40, color: '#ffc090', intensity: 2.2 },
    ambient: { color: '#a89088', intensity: 0.4, ground: '#804020' }, fog: { color: '#3a2a24', density: 0.014 },
    bounce: { color: '#ff7030', intensity: 0.6 }, rim: { color: '#ff9040', intensity: 1 }, vol: 1.2, haze: 1.5, lamps: 1.3, glow: 1.2 }),

  ball: night({ hdri: 'ballroom', sun: { az: 30, el: 45, color: '#ffc088', intensity: 1.9, glow: 0.5 },
    sky: { moon: 0.8, moonDir: [-0.5, 0.35, -0.8], moonSize: 4, horizon: '#3a3450' },
    ambient: { color: '#c09880', intensity: 0.42, ground: '#6a4830', hdriMix: 0.8 }, fog: { color: '#2a2434', density: 0.004, sun: 0.1 },
    rim: { color: '#ffb870', intensity: 0.9 }, fill: { color: '#ffd8b8', intensity: 0.28 }, bounce: { color: '#ffb070', intensity: 0.3 }, vol: 0.4, rays: 0, wind: 0.4 }),

  party: night({ hdri: 'magic', sun: { az: 20, el: 50, color: '#e0b0ff', intensity: 2.0, glow: 0.4 },
    sky: { moon: 0.6, moonDir: [0.6, 0.4, -0.7], top: '#140c34', mid: '#2c1c58', horizon: '#5a3a80' },
    ambient: { color: '#a080d8', intensity: 0.5, ground: '#604070', hdriMix: 0.7 }, fog: { color: '#3a2a58', density: 0.006, sun: 0.1 },
    rim: { color: '#ff70d0', intensity: 1.3 }, fill: { color: '#f0d8ff', intensity: 0.28 }, cycle: 1, vol: 0.8, rays: 0, haze: 1.8, wind: 0.4, grade: { bloom: 0.12 } }),

  tv: out({ hdri: 'city', sun: { az: 30, el: 55, color: '#fff8f0', intensity: 3.6, soft: 1 },
    sky: { top: '#6a90b8', mid: '#a0b8cc', horizon: '#d8dcd8', clouds: 0.3 }, ambient: { color: '#c8ccd0', intensity: 0.6 },
    grade: { contrast: 1.15, vignette: 0.35, grain: 0.03, bloom: 0.05 }, tv: 0.5, vol: 0.2, rays: 0 }),

  // ---- beyond core/ids.js
  evening: inn({ hdri: 'room', outside: 'night', sun: { az: 40, el: 45, color: '#ffc088', intensity: 2.0 },
    ambient: { color: '#b0a0a8', intensity: 0.36, ground: '#644438' }, fog: { color: '#3a2420', density: 0.008 },
    rim: { color: '#ffa868', intensity: 0.8 }, fill: { color: '#ffd0b0', intensity: 0.28 }, vol: 0.6, glow: 1.2 }),
  tv_night: night({ sun: { intensity: 1.6, color: '#d0d8e8', soft: 1 }, fill: { color: '#f0f0ff', intensity: 0.7 }, grade: { saturation: 0.8, contrast: 1.15, grain: 0.04, target: 75 }, tv: 0.5 }),
  blizzard: out({ hdri: 'snow', sun: { az: 60, el: 40, color: '#a8c0ff', intensity: 1.2, shadow: 0.5, soft: 4, disc: 0, glow: 0.2 },
    sky: { top: '#2a4a90', mid: '#3a60a8', horizon: '#6a88c0', glow: '#a0c0ff', clouds: 0.9, cloudColor: '#7a98d0', cloudShade: '#2a4480', ground: '#5070b0', cirrus: 0 },
    ambient: { color: '#7090e0', intensity: 0.7, ground: '#6080c0' }, fog: { color: '#5070b0', density: 0.03, falloff: 0.008, start: 2, sun: 0 },
    rim: { color: '#a0c0ff', intensity: 0.8 }, snow: 1, wind: 3.5, vol: 0, rays: 0, lamps: 1, shape: 0, grade: { saturation: 1, contrast: 1.05, target: 100 } }),
  sunrise: out({ hdri: 'golden', sun: { az: 100, el: 9, color: '#ffb888', intensity: 2.8, glow: 1.3, size: 3 },
    sky: { top: '#4a70b8', mid: '#b0a8d0', horizon: '#ffc8a0', glow: '#ffc080', glowSize: 1.6, clouds: 0.35, cloudColor: '#ffc8b0', cloudShade: '#8078a8', cirrus: 0.2 },
    ambient: { color: '#b0b0d8', intensity: 0.55 }, fog: { color: '#e8c0b0', density: 0.006, falloff: 0.06, start: 4, sun: 1.2 },
    rim: { color: '#ffc090', intensity: 0.8 }, vol: 1.2, rays: 0.7, grade: { target: 105 } }),
};
export { merge as mergeLook };
