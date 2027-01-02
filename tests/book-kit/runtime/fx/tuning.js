// Tunables for the fx module. Units are in the names.
export const TUNE = {
  // simulation
  stepS: 1 / 60,              // fixed step under engine.fixedStep and when seeking
  maxStepS: 1 / 20,
  seekStepS: 1 / 30,          // coarser step used to replay long seeks
  gravityMps2: 9.81,
  prewarmMaxS: 10,
  fadeOutS: 0.6,
  cullDistanceM: 220,         // loops beyond this (times their size) stop emitting
  maxEventsPerStep: 200,

  // light
  lightGain: 1,               // multiplies every intensity requested from the engine
  emissionGain: 1,
  fireGain: 1.0,
  exposureFollow: 0.85,       // 0 = fixed radiance, 1 = constant on screen whatever the exposure
  fireExposureFollow: 0.92,
  lightExposureFollow: 0.6,   // the same for lights effects cast; authored around exposure 1
  smokeGain: 1.6,             // multiple scattering makes lit smoke brighter than a Lambert card
  smokeAmbient: 1.15,
  smokeSkyTint: 0.6,          // how much of the sky's hue smoke takes on
  smokeForward: 0.6,          // extra glow when looking toward the key light through smoke
  smokeLocalMax: 1.5,         // ceiling, in exposed units, on light from nearby fires inside smoke
  lightRefreshS: 0.4,
  maxFlashesPerS: 3,          // for strong flashes and screen flashes
  strongFlash: 60,            // intensity above which a light flash counts toward that limit
  weakFlashGapS: 0.04,

  // sprites
  minSpritePx: 1.2,
  nearFadeM: 0.25,
  softScale: 0.35,            // depth fade distance as a share of sprite radius
  fogGlow: 0.75,              // share of fog that dims emissive light

  // debris and marks
  debrisSleepMps: 0.25,
  debrisFadeS: 1.0,
  markLifeS: 90,
  markFadeS: 4,
  markOffsetM: 0.012,
  markCoolS: 2.5,

  // weather and screen
  weatherFadeS: 2.5,
  weatherBoxM: 28,
  screenFlashMax: 0.6,
  distortGain: 1,
};

// Per-tier budgets. `atlas` is the width in texels of the shared flipbook atlas (`atlasH` its height limit), `texScale` the
// share of each flipbook's resolution kept.
export const TIER = {
  min:    { particles: 500,   debris: 16,  marks: 16,  ribbonVerts: 1200,  weather: 500,   lights: 1, distort: 0,  atlas: 1024, texScale: 0.35, soft: false, blend: 0, density: 0.3,  screen: false, sort: false, detail: 0 },
  low:    { particles: 1400,  debris: 48,  marks: 40,  ribbonVerts: 3000,  weather: 1400,  lights: 2, distort: 0,  atlas: 2048, texScale: 0.6,  soft: false, blend: 1, density: 0.5,  screen: true,  sort: true,  detail: 1 },
  medium: { particles: 2800,  debris: 100, marks: 80,  ribbonVerts: 6000,  weather: 2800,  lights: 4, distort: 16, atlas: 2048, atlasH: 4096, texScale: 0.8,  soft: true,  blend: 2, density: 0.75, screen: true,  sort: true,  detail: 2 },
  high:   { particles: 5000,  debris: 200, marks: 160, ribbonVerts: 12000, weather: 5000,  lights: 6, distort: 48, atlas: 4096, texScale: 1,    soft: true,  blend: 2, density: 1,    screen: true,  sort: true,  detail: 3 },
  ultra:  { particles: 8000,  debris: 320, marks: 240, ribbonVerts: 20000, weather: 9000,  lights: 8, distort: 96, atlas: 4096, texScale: 1,    soft: true,  blend: 2, density: 1.3,  screen: true,  sort: true,  detail: 4 },
};
