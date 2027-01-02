// Feel of the cast. Units are in the names.
export const TUNE = {
  // blending between poses
  poseFadeSec: 0.35, sitFadeSec: 0.6, lieFadeSec: 0.8, sleepFadeSec: 1.4, wakeFadeSec: 0.5,
  actInSec: 0.12, actOutSec: 0.25, overlayFadeSec: 0.25,
  // locomotion
  moveStartMps: 0.08, moveBlendPerSec: 10, speedDampPerSec: 12, minStrideMps: 0.35, maxCadence: 1.8, jogFromMps: 2.5,
  leanPerMps2: 0.012, leanMaxRad: 0.12, turnLeanPerRad: 0.05, turnLeanMaxRad: 0.14,
  // gaze
  lookPerSec: 6, lookBlendPerSec: 5, lookMaxYawRad: 1.25, lookMaxPitchRad: 0.55, lookGiveUpRad: 2.2, chestShare: 0.18,
  gazePerSec: 28, gazeMaxRad: 0.42, glanceRad: 0.05, glanceEverySec: 1.6,
  // face
  faceGain: 0.85, facePerSec: 7, blinkEverySec: 3.6, blinkSec: 0.16, lidRest: 0.16,
  jawGain: 0.85, lipRound: 0.9, lipWide: 0.8, lipPerSec: 32, nodRad: 0.05, browLift: 0.35,
  // life
  breathHz: 0.26, breathRad: 0.012, trembleRad: 0.02, trembleHz: 11,
  // cloth
  clothStiff: 70, clothDamp: 9, clothDragPerMps: 0.07, clothMaxRad: 0.55, clothWind: 0.35, hairStiff: 90, hairDamp: 8, hairMaxRad: 0.3,
  // light
  rim: 0.22, fill: 0.05, tuneGlow: 0.45, eyeGlint: 1.2, sunShadowLiftM: 0.25,
  // fitting into places
  embraceGapM: 0.37, embraceReachM: 0.9, embraceStepM: 0.2, seatDrape: 1, lapSettleM: 0.07,
  captorReachM: 0.9, captorGapM: 0.3, captorSideM: 0.16, captorStepM: 0.35, captorPerSec: 6,
  // distance
  lodM: 14, faceM: 16, farM: 45, shadowM: 30,
  // per tier (min low medium high ultra): how far full detail reaches, how many besides the hero may have it, and the reach within which anyone does
  lodScale: [0.5, 0.55, 0.85, 1, 1.3], lodBudget: [99, 3, 99, 99, 99], lodKeepM: 2.2,
};
