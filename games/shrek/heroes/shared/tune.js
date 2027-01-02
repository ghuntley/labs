// Feel values for faces, secondary motion and body effects. Units are in the names.
export const TUNE = {
  // face
  faceRate: 14,            // 1/s smoothing when the caller does not smooth
  mouthOpenRate: 32, mouthCloseRate: 22, visemeRate: 24,
  talkDuck: 0.55,          // share of an expression's mouth kept while speaking
  blinkEverySec: [2.2, 5.5], blinkSec: 0.16, doubleBlinkChance: 0.15,
  dartEverySec: [0.6, 2.8], dartRad: 0.07, dartHeldRad: 0.025,
  eyeRate: 28, eyeYawMaxRad: 0.5, eyePitchMaxRad: 0.32, lidFollow: 1,
  // secondary motion
  springStepSec: 1 / 60, springMaxSteps: 4, gravityMps2: 9.8,
  jiggleHz: 3.2, jiggleDamp: 0.28, jiggleGain: 1,
  earRate: 10, earTwitchEverySec: [3, 9],
  windGain: 0.6, visorRate: 9,
  // effects
  fxRate: 6, flashDecayRate: 14, flashMax: 0.8,
  // level of detail, in multiples of the figure's height
  lod1Heights: 7, lod2Heights: 18, faceMaxHeights: 14, springMaxHeights: 16,
};
export const SWITCH = { darts: true, autoBlink: true, springs: true, jiggle: true, helpers: true, lod: true, earTwitch: true };
