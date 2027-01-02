// Tuning of the baked light runtime.
export const LIGHT = {
  // shaping of the light on characters, relative to the mean level of the place
  faceFloorRel: 0.45,      // below this share of the mean, light is lifted
  faceLiftMax: 2.2,        // at most this much gain from the lift
  faceCeilRel: 2.6,        // above this, light is eased down
  faceCeilSlope: 0.35,
  faceDesat: 0.12,         // share of colour taken out of light on characters
  faceDesatStrong: 0.5,    // extra share for strongly coloured light
  faceKeyMaxElev: 0.82,    // keys from straight overhead are lowered to this (y of the unit vector)
  faceKeyRatio: 5,         // strongest key against the ambient mean
  faceGain: 1.0,
  faceRim: 0.35,           // rim as a share of the ambient light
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
