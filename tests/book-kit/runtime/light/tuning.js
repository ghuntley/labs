// Tunables for the light module.
export const TUNING = {
  // Shaping of samples handed to characters. Levels are mean irradiance (c0) times exposure.
  // Kept light, so that characters stay in the same light as the room around them.
  shape: { floorE: 0.12, ceilE: 5, ceilSlope: 0.5, desaturate: 0.04, maxSaturation: 0.8, maxContrast: 1.2, keyMaxE: 14, minKeyE: 0.02, wrap: 0.3, spec: 0.6 },
  // The engine look's help for characters inside an exposed bake. `dark` eases it in variants authored darker than normal.
  character: { rim: 0.25, fill: 0.1, limit: 0.7, dark: 0.6 },
  // Soft occlusion laid under moving figures on baked floors.
  ground: { strength: 1, foot: 0.5, body: 0.32, cast: 0.4, maxReachM: 1.1, liftM: 0.015, refreshS: 0.2 },
  attachSmoothPerS: 6,
  attachMoveM: 0.05,
  attachHeightM: 1.0,
  snapDistanceM: 4,
  maxKeys: 3,
  lodScreenFrac: [0.25, 0.1, 0.04],
  cullSmallM: 40,
  streamRadiusM: 80,
  exposureRangeEV: [-0.7, 0.25],   // how far the engine's metering may move from the baked exposure
  fadeStepS: 1 / 30,      // how often baked texels are rewritten during a fade
  fadeWorkPerFrame: 100000, // texels rewritten per frame; bigger bakes spread over several frames
  fadeEnvStepS: 0.3,      // how often sky and reflection probes follow a fade
  fadeSkyPx: 512,         // width of the sky handed over mid-fade where the backend reconverts it each time
  groupGridPx: 128,       // resolution at which live light groups modulate a lightmap
  flickerDepth: 0.8,      // how much of a flickering light's swing reaches its baked bounce
  watchEveryS: 0.5,       // how often a volume relight looks for new host meshes
  texShare: 0.5,          // share of the tier's texture budget one set may use
};
export const TIERS = {
  min: { lightmapPx: 512, dir: false, spec: false, liveLights: 0, lodBias: 2, lodMin: 2, volTaps: 1, probes: false },
  low: { lightmapPx: 1024, dir: true, spec: false, liveLights: 2, lodBias: 1, lodMin: 1, volTaps: 1, probes: true },
  medium: { lightmapPx: 1024, dir: true, spec: true, liveLights: 4, lodBias: 1, lodMin: 0, volTaps: 8, probes: true },
  high: { lightmapPx: 2048, dir: true, spec: true, liveLights: 8, lodBias: 0, lodMin: 0, volTaps: 8, probes: true },
  ultra: { lightmapPx: 4096, dir: true, spec: true, liveLights: 16, lodBias: 0, lodMin: 0, volTaps: 8, probes: true },
};
