// Tunable values for characters. Angles in radians, distances in metres, times in seconds.
export const T = {
  // face
  shapeMax: 1.2, jawKnee: 0.8, jawMax: 1.05, sealJaw: 0.85,
  gazeYawMaxRad: 0.61, gazePitchMaxRad: 0.44, gazeVergenceRad: 0.02, lidFollowRad: 0.35,
  morphEpsilon: 0.002,
  // LOD: switch when the figure's height on screen falls below these fractions of the viewport
  lodScreen: [0.9, 0.4, 0.16], lodHysteresis: 0.12,
  // seconds between updates per LOD
  updateIntervalS: [0, 0, 1 / 30, 1 / 15],
  faceMaxLod: 2,
  lightIntervalS: 0.1, lightBlendPerS: 6,
  // skin
  scatter: 1.0, scatterWidth: 1.2, transmission: 1.2, transmissionColor: [1.0, 0.26, 0.12],
  specular: 1.0, specSecondary: 0.15, specSecondaryRough: 0.65,
  faceShadow: 0.9, faceShadowSoft: 1.0,
  normalStrength: 1.0, detail: 1.0, detailScale: 22, microStrength: 0.45, fuzz: 0.5, wrinkle: 1.0, cavity: 1.0,
  // eyes and mouth
  irisDepth: 1.0, catchlight: 0.6, eyeOcclusion: 1.0, pupilRest: 0.34, mouthLight: 0.6, mouthDirect: 0.4,
  // face lighting: one gain per face toward meterTarget (exposed irradiance), a soft fill and a capped rim
  meterTarget: 1.6, meterMinGain: 0.8, meterMaxGain: 1.5, meterStrength: 0.35, meterEven: 0.15, meterHost: 0,
  fill: 0.12, rim: 0.6, rimCap: 0.5,
  // states
  flashDecayS: 0.18, flashMinGapS: 0.34,
  clothFolds: 1.0,
};

// Per tier: lowest LOD allowed, texture cap, and features.
export const TIERS = {
  min: { lod: 2, tex: 256, skin: 0, lashes: false, shadow: 'none', morphNormals: false, maxFull: 2 },
  low: { lod: 1, tex: 512, skin: 1, lashes: false, shadow: 'proxy', morphNormals: false, maxFull: 3 },
  medium: { lod: 0, tex: 1024, skin: 2, lashes: true, shadow: 'proxy', morphNormals: true, maxFull: 4 },
  high: { lod: 0, tex: 2048, skin: 3, lashes: true, shadow: 'mesh', morphNormals: true, maxFull: 8 },
  ultra: { lod: 0, tex: 2048, skin: 4, lashes: true, shadow: 'mesh', morphNormals: true, maxFull: 12 },
};
