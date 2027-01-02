// Tuning of the baked light runtime.
export const LIGHT = {
  // shaping of the light on characters, relative to the mean level of the place
  faceFloorRel: 0.6,      // below this share of the mean, light is lifted
  faceLiftMax: 1.8,        // at most this much gain from the lift
  faceCeilRel: 2.6,        // above this, light is eased down
  faceCeilSlope: 0.35,
  faceDesat: 0.2,         // share of colour taken out of light on characters
  faceDesatStrong: 0.5,    // extra share for strongly coloured light
  faceKeyRatio: 5,         // strongest key against the ambient mean, outdoors
  faceGain: 1.15,
  faceShape: 1,         // how far light on people is steered toward a portrait arrangement
  faceKeyShare: 0.72,
  faceKeyGain: 1.35,
  faceKeyMax: 4.5,         // irradiance above which the key is rolled off
  faceShort: 0.9,         // radians between lens and key; 0 leaves the side to the scene      // share of all light on a person carried by the key
  faceKeyYawMin: 0.6,      // radians off the facing axis
  faceKeyYawMax: 1.25,
  faceKeyElevMin: 0.38,    // y of the unit vector toward the key
  faceKeyElevMax: 0.55,
  faceFillTop: 0.45,
  faceKick: 0.45,          // kicker against the key
  faceRim: 0.15,           // rim as a share of the key light
  keyBlendPerS: 8,
  keyMinRel: 0.03,
  // shadows of characters under the dominant key indoors
  charShadow: 0.4,
  charSelfShadow: 0.85,
  charShadowRadiusM: 5,
  charShadowNearM: 2.2,
  charShadowTurnPerS: 3,
  bakedSpec: 0.8,
  volOffsetCells: 0.5,
  flickerHz: 9,
  pulseLow: 0.25,
  groupRefreshS: 0.2,
  liveMax: 400,
};

// Tuning of the frame.
export const FRAME = {
  taaSamples: 8,
  taaBlend: 0.1,
  settleFrames: 8,
  cutJumpM: 3,
  velocityMaxMeshes: 160,
  blurShutter: 0.35,       // share of a 60 Hz frame the shutter stays open
  blurMaxPx: 14,           // at 1080p
  sharpen: 0.45,
  hazeDensity: 0.008,      // scattering per metre at vol = 1, lit by the baked volume
  hazeReachM: 40,
  hazeStartM: 1.5,
  torchShadowPx: 1024,
  torchOffsetM: [0.32, -0.28, 0.15],
  torchBeam: 0.0006,
  vignetteK: 0.6,
  aoRadiusM: 0.7,
  aoStrength: 0.9,
  dofMaxFrac: 0.016,       // widest blur as a share of frame height
  meterTarget: 0.085,       // mean scene luminance after the look's exposure
  meterStrength: 0.45,
  meterMin: 0.75,
  meterMax: 1.5,
  meterDownPerS: 3,
  meterUpPerS: 1.5,
};
