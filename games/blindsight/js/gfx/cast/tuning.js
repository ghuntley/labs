// Tunable numbers of the cast. Units are in the names; bare names are ratios.
export const TUNING = {
  // light on people
  fillGain: 0.55,          // share of the scene's character fill
  rimGain: 0.6,            // share of the scene's rim light
  skinRim: 0.5,
  scatter: 1.0,            // pre-integrated scattering in skin
  through: 1.4,            // light through ears and nostrils
  poreStrength: 0.35,
  wrinkleStrength: 0.8,
  skinSpec: 1.0,
  clothSheen: 0.5,
  weaveStrength: 0.5,
  weaveTileM: 0.05,
  hairSpec: 1.0,
  hairThrough: 0.5,
  eyeSpec: 1.0,
  eyeGlint: 0.5,           // a faint catchlight that keeps eyes alive in flat light
  irisDepth: 0.35,
  shineGain: 6.0,          // retroreflective eyeshine
  shineFloor: 0.35,
  mouthLight: 0.8,
  glowGain: 3.0,
  helmetLight: 0.5,        // lamp inside a helmet
  // eyes and face
  gazeYawMaxRad: 0.6,
  gazePitchMaxRad: 0.42,
  lidFollowRad: 0.35,
  twistShare: 0.6,
  untwistShare: 0.8,
  // fallback acting, used only when no animator drives the face
  blinkEveryS: 3.6,
  blinkS: 0.16,
  saccadeRad: 0.03,
  saccadeEveryS: 1.4,
  fallbackJaw: 0.6,
  // hair motion
  hairStiffness: 90,       // 1/s^2
  hairDamping: 9,          // 1/s
  hairMaxM: 0.025,
  hairGain: 1.0,
  // level of detail, metres at a 55 degree lens
  lod1M: 5,
  lod2M: 12,
  lodHysteresis: 0.15,
};
