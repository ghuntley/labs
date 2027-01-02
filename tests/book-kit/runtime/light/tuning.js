// Tunables for the light module.
export const TUNING = {
  // Shaping of samples handed to characters. Levels are mean irradiance (c0) times exposure.
  shape: { floorE: 0.16, ceilE: 1.5, ceilSlope: 0.25, desaturate: 0.2, maxSaturation: 0.6, maxContrast: 1.3, keyMaxE: 5, minKeyE: 0.02 },
  attachSmoothPerS: 6,
  attachMoveM: 0.05,
  attachHeightM: 1.0,
  snapDistanceM: 4,
  maxKeys: 3,
  lodScreenFrac: [0.25, 0.1, 0.04],
  cullSmallM: 40,
  streamRadiusM: 80,
  exposureRangeEV: [-0.7, 0.25],   // how far the engine's metering may move from the baked exposure
  texShare: 0.5,          // share of the tier's texture budget one set may use
};
export const TIERS = {
  min: { lightmapPx: 512, dir: false, spec: false, liveLights: 0, lodBias: 2, volTaps: 1, probes: false },
  low: { lightmapPx: 1024, dir: true, spec: false, liveLights: 2, lodBias: 1, volTaps: 1, probes: true },
  medium: { lightmapPx: 1024, dir: true, spec: true, liveLights: 4, lodBias: 1, volTaps: 8, probes: true },
  high: { lightmapPx: 2048, dir: true, spec: true, liveLights: 8, lodBias: 0, volTaps: 8, probes: true },
  ultra: { lightmapPx: 4096, dir: true, spec: true, liveLights: 16, lodBias: 0, volTaps: 8, probes: true },
};
