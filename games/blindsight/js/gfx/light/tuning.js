// Tuning of the baked light runtime.
export const LIGHT = {
  // shaping of the light on characters, relative to the mean level of the place
  faceFloorRel: 0.7,      // below this share of the mean, light is lifted
  faceLiftMax: 2.6,        // at most this much gain from the lift
  faceCeilRel: 2.6,        // above this, light is eased down
  faceCeilSlope: 0.35,
  faceDesat: 0.2,         // share of colour taken out of light on characters
  faceDesatStrong: 0.5,    // extra share for strongly coloured light
  faceKeyMaxElev: 0.7,    // keys from straight overhead are lowered to this (y of the unit vector)
  faceKeyRatio: 5,         // strongest key against the ambient mean
  faceGain: 1.5,
  faceFrontRel: 2.2,       // light wanted on the side a figure faces, against the mean
  faceFrontMax: 2.0,       // most that may be added to reach it
  faceFrontYaw: 0.7,       // radians off the facing axis
  faceFrontElev: 0.4,
  faceRim: 0.6,           // rim as a share of the ambient light
  keyBlendPerS: 8,
  keyMinRel: 0.03,
  // shadows of characters under the dominant key indoors
  charShadow: 0.55,
  charSelfShadow: 0.7,
  charShadowRadiusM: 7,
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
