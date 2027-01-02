// Tunables for the fx module. Units are in the names.
export const TUNE = {
  stepS: 1 / 60,            // fixed simulation step used when seeking
  maxStepS: 1 / 20,
  maxFlashesPerS: 3,
  flashMinGapS: 0.34,
  fadeOutS: 0.6,
  weatherFadeS: 2,
  lightGain: 1,             // multiplies every intensity sent to engine.flash
  emissionGain: 1,
  exposureFollow: 0.7,      // 0 = fixed radiance, 1 = constant on screen whatever the exposure
  cullDistanceM: 160,
  markLifeS: 60,
  prewarmMaxS: 8,
};

// Per-tier budgets.
export const TIER = {
  min:    { particles: 600,  debris: 24,  marks: 24,  ribbonVerts: 1500,  weather: 600,   lights: 0, texPx: 512,  soft: false, flow: false, distort: false, screen: false, density: 0.3 },
  low:    { particles: 1500, debris: 60,  marks: 48,  ribbonVerts: 3000,  weather: 1500,  lights: 2, texPx: 1024, soft: false, flow: false, distort: false, screen: true,  density: 0.5 },
  medium: { particles: 3000, debris: 120, marks: 96,  ribbonVerts: 6000,  weather: 3000,  lights: 4, texPx: 1536, soft: true,  flow: true,  distort: false, screen: true,  density: 0.75 },
  high:   { particles: 6000, debris: 240, marks: 192, ribbonVerts: 12000, weather: 6000,  lights: 6, texPx: 2048, soft: true,  flow: true,  distort: true,  screen: true,  density: 1 },
  ultra:  { particles: 10000, debris: 400, marks: 256, ribbonVerts: 20000, weather: 10000, lights: 8, texPx: 2048, soft: true,  flow: true,  distort: true,  screen: true,  density: 1.3 },
};
