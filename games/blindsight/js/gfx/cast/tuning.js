// Tunable numbers of the cast. Units are in the names; bare names are ratios.
export const TUNING = {
  // light on people
  fillGain: 0.55,          // share of the scene's character fill
  rimGain: 0.6,            // share of the scene's rim light
  skinRim: 0.5,
  scatter: 1.0,            // pre-integrated scattering in skin
  through: 1.4,            // light through ears and nostrils
  poreStrength: 0.6,
  wrinkleStrength: 0.8,
  skinSpec: 0.85,
  skinEnvSpec: 0.7,        // share of environment reflection on skin
  skinRough: 1.0,         // scale on the roughness of skin
  skinForm: 0.5,           // how much the form of the face shades ambient light
  skinSat: 1.12,           // saturation and gain of skin albedo under scene light
  skinGain: 0.9,
  skinRolloff: 0.12,       // easing of strong keys on skin
  lightContrast: 1.1,     // gain on the directional part of baked ambient light
  lightCool: 0.5,          // the same for blue-green light, which turns skin grey
  lightWarmth: 0.15,       // share of a cool cast taken out of the light on people
  keySpec: 0.5,            // soft highlight from the dominant baked light
  clothSheen: 0.5,
  weaveStrength: 0.5,
  weaveTileM: 0.05,
  hairSpec: 1.0,
  hairThrough: 0.5,
  hairShadowCut: 0.6,      // coverage above which hair casts shadow
  eyeSpec: 1.0,
  irisSize: 0.44,          // radius of the iris over that of the eyeball
  irisGain: 1.0,
  eyeLift: 1.05,            // gain on light reaching the eyes
  scleraGain: 0.85,
  eyeGlint: 0.6,           // a faint catchlight that keeps eyes alive in flat light
  irisDepth: 0.35,
  shineGain: 1.0,          // retroreflective eyeshine
  shineFloor: 0.8,
  mouthLight: 0.7,
  glowGain: 2.2,
  markGain: 0.8,           // glow of a chromatophore mark
  markFlutterHz: 5,
  helmetLight: 0.5,        // lamp inside a helmet
  // eyes and face
  gazeYawMaxRad: 0.45,
  gazePitchMaxRad: 0.35,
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
  phoneLod: 0.6,           // scale on those distances on phones, which start at the middle level
};
